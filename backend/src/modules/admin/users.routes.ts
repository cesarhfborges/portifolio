import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { hashPassword } from '../../lib/password.js';
import { audit } from '../../lib/audit.js';
import { describeUserAgent } from '../../lib/user-agent.js';
import { errorResponse, okResponse, uuidParams } from '../../lib/schemas.js';

const password = z
  .string()
  .min(env.PASSWORD_MIN_LENGTH, `A senha precisa ter pelo menos ${env.PASSWORD_MIN_LENGTH} caracteres`)
  .max(200);

const userSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  lastLoginAt: z.iso.datetime().nullable(),
  lockedUntil: z.iso.datetime().nullable(),
  failedLogins: z.number(),
  activeSessions: z.number(),
  isCurrentUser: z.boolean(),
  createdAt: z.iso.datetime(),
});

const sessionSchema = z.object({
  id: z.uuid(),
  device: z.string(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  /** sessão deste navegador */
  current: z.boolean(),
});

const revokeResult = z.object({
  revoked: z.number(),
  /** true quando a sessão deste navegador foi encerrada: o cliente deve ir para o login */
  loggedOut: z.boolean(),
});

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/**
 * Usuários do painel (todos com acesso total) e as sessões abertas de cada um.
 * Encerrar a sessão do próprio navegador limpa os cookies na mesma resposta.
 */
export const usersRoutes: FastifyPluginAsyncZod = async (app) => {
  const activeWhere = () => ({ revokedAt: null, expiresAt: { gt: new Date() } });

  async function toDto(user: { id: string; email: string; name: string; lastLoginAt: Date | null; lockedUntil: Date | null; failedLogins: number; createdAt: Date }, currentUserId: string) {
    const activeSessions = await app.prisma.session.count({ where: { userId: user.id, ...activeWhere() } });
    const locked = user.lockedUntil && user.lockedUntil > new Date() ? user.lockedUntil : null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      lastLoginAt: iso(user.lastLoginAt),
      lockedUntil: iso(locked),
      failedLogins: user.failedLogins,
      activeSessions,
      isCurrentUser: user.id === currentUserId,
      createdAt: user.createdAt.toISOString(),
    };
  }

  app.get(
    '',
    { schema: { tags: ['admin'], summary: 'Lista usuários', response: { 200: z.array(userSchema) } } },
    async (req) => {
      const users = await app.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
      return Promise.all(users.map((u) => toDto(u, req.auth!.user.id)));
    },
  );

  app.get(
    '/:id',
    { schema: { tags: ['admin'], summary: 'Detalhe do usuário', params: uuidParams, response: { 200: userSchema } } },
    async (req) => toDto(await app.prisma.user.findUniqueOrThrow({ where: { id: req.params.id } }), req.auth!.user.id),
  );

  app.post(
    '',
    {
      schema: {
        tags: ['admin'],
        summary: 'Cria usuário',
        body: z.object({ name: z.string().trim().min(1).max(100), email: z.email().max(200), password }),
        response: { 201: userSchema, 409: errorResponse },
      },
    },
    async (req, reply) => {
      const user = await app.prisma.user.create({
        data: { name: req.body.name, email: req.body.email.trim().toLowerCase(), passwordHash: await hashPassword(req.body.password) },
      });
      await audit(req, { action: 'CREATE', entity: 'User', entityId: user.id, diff: { after: { name: user.name, email: user.email } } });
      return reply.code(201).send(await toDto(user, req.auth!.user.id));
    },
  );

  app.patch(
    '/:id',
    {
      schema: {
        tags: ['admin'],
        summary: 'Edita usuário (nova senha opcional; unlock=true desbloqueia o login)',
        params: uuidParams,
        body: z.object({
          name: z.string().trim().min(1).max(100).optional(),
          email: z.email().max(200).optional(),
          password: password.optional(),
          unlock: z.boolean().optional(),
        }),
        response: { 200: userSchema, 409: errorResponse },
      },
    },
    async (req) => {
      const { name, email, password: newPassword, unlock } = req.body;
      const before = await app.prisma.user.findUniqueOrThrow({ where: { id: req.params.id } });
      const user = await app.prisma.user.update({
        where: { id: before.id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(email !== undefined ? { email: email.trim().toLowerCase() } : {}),
          ...(newPassword ? { passwordHash: await hashPassword(newPassword) } : {}),
          ...(unlock ? { lockedUntil: null, failedLogins: 0 } : {}),
        },
      });
      // senha trocada por outra pessoa: derruba as sessões do usuário (menos a deste navegador)
      if (newPassword) {
        await app.prisma.session.updateMany({
          where: { userId: user.id, revokedAt: null, id: { not: req.auth!.sessionId } },
          data: { revokedAt: new Date() },
        });
        await audit(req, { action: 'PASSWORD_CHANGE', entity: 'User', entityId: user.id });
      }
      await audit(req, {
        action: 'UPDATE',
        entity: 'User',
        entityId: user.id,
        diff: { before: { name: before.name, email: before.email }, after: { name: user.name, email: user.email }, unlock: !!unlock },
      });
      return toDto(user, req.auth!.user.id);
    },
  );

  app.delete(
    '/:id',
    { schema: { tags: ['admin'], summary: 'Exclui usuário', params: uuidParams, response: { 200: okResponse, 400: errorResponse } } },
    async (req, reply) => {
      if (req.params.id === req.auth!.user.id) {
        return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: 'Você não pode excluir a própria conta' });
      }
      if ((await app.prisma.user.count()) <= 1) {
        return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: 'É preciso manter ao menos um usuário' });
      }
      const user = await app.prisma.user.delete({ where: { id: req.params.id } });
      await audit(req, { action: 'DELETE', entity: 'User', entityId: user.id, diff: { before: { name: user.name, email: user.email } } });
      return { ok: true as const };
    },
  );

  // ---- sessões -----------------------------------------------------------
  app.get(
    '/:id/sessions',
    { schema: { tags: ['admin'], summary: 'Sessões ativas do usuário', params: uuidParams, response: { 200: z.array(sessionSchema) } } },
    async (req) => {
      const rows = await app.prisma.session.findMany({
        where: { userId: req.params.id, ...activeWhere() },
        orderBy: { lastSeenAt: 'desc' },
      });
      return rows
        .map((s) => ({
          id: s.id,
          device: describeUserAgent(s.userAgent),
          userAgent: s.userAgent,
          ip: s.ip,
          createdAt: s.createdAt.toISOString(),
          lastSeenAt: s.lastSeenAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          current: s.id === req.auth!.sessionId,
        }))
        .sort((a, b) => Number(b.current) - Number(a.current));
    },
  );

  app.delete(
    '/:id/sessions/:sessionId',
    {
      schema: {
        tags: ['admin'],
        summary: 'Encerra uma sessão (se for a deste navegador, desloga na hora)',
        params: z.object({ id: z.uuid(), sessionId: z.uuid() }),
        response: { 200: revokeResult },
      },
    },
    async (req, reply) => {
      const { count } = await app.prisma.session.updateMany({
        where: { id: req.params.sessionId, userId: req.params.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await audit(req, { action: 'SESSION_REVOKE', entity: 'Session', entityId: req.params.sessionId, diff: { userId: req.params.id } });
      const loggedOut = req.params.sessionId === req.auth!.sessionId;
      if (loggedOut) await app.sessions.destroyCurrent(req, reply);
      return { revoked: count, loggedOut };
    },
  );

  app.delete(
    '/:id/sessions',
    {
      schema: {
        tags: ['admin'],
        summary: 'Encerra todas as sessões do usuário (?keepCurrent=true preserva a deste navegador)',
        params: uuidParams,
        querystring: z.object({ keepCurrent: z.stringbool().default(false) }),
        response: { 200: revokeResult },
      },
    },
    async (req, reply) => {
      const keep = req.query.keepCurrent ? { id: { not: req.auth!.sessionId } } : {};
      const { count } = await app.prisma.session.updateMany({
        where: { userId: req.params.id, revokedAt: null, ...keep },
        data: { revokedAt: new Date() },
      });
      await audit(req, { action: 'SESSION_REVOKE', entity: 'Session', diff: { userId: req.params.id, all: true, keepCurrent: req.query.keepCurrent, count } });
      const loggedOut = req.params.id === req.auth!.user.id && !req.query.keepCurrent;
      if (loggedOut) await app.sessions.destroyCurrent(req, reply);
      return { revoked: count, loggedOut };
    },
  );
};
