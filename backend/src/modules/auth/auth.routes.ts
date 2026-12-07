import type { FastifyPluginAsyncZod, ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { TURNSTILE_ACTIONS } from '../integrations/integrations.schemas.js';
import { env } from '../../config/env.js';
import { hashPassword, needsRehash, verifyPassword } from '../../lib/password.js';
import { audit } from '../../lib/audit.js';
import { errorResponse, okResponse } from '../../lib/schemas.js';

const userSchema = z.object({ id: z.uuid(), email: z.email(), name: z.string() });
const meSchema = z.object({ user: userSchema });

const GENERIC_LOGIN_ERROR = 'E-mail ou senha inválidos';

/** Hash fictício: usuário inexistente gasta o mesmo tempo que uma senha errada. */
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword('dummy-password-for-timing'));

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/login',
    {
      config: { rateLimit: 'login' },
      schema: {
        tags: ['auth'],
        summary: 'Login (abre a sessão em cookie httpOnly e envia o cookie XSRF-TOKEN)',
        body: z.object({
          email: z.email().max(200),
          password: z.string().min(1).max(200),
          /** token do Cloudflare Turnstile, quando a proteção do login está ligada */
          turnstileToken: z.string().max(4096).optional(),
        }),
        response: { 200: meSchema, 401: errorResponse, 403: errorResponse, 423: errorResponse },
      },
    },
    async (req, reply) => {
      const email = req.body.email.trim().toLowerCase();
      if (app.integrations.turnstileRequired('login')) {
        const check = await app.integrations.verifyTurnstile(req.body.turnstileToken, TURNSTILE_ACTIONS.login, req.ip);
        if (!check.ok) {
          await audit(req, { action: 'LOGIN_FAILED', entity: 'User', userId: null, diff: { email, reason: 'turnstile', detail: check.reason } });
          return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Verificação anti-robô falhou. Tente de novo.' });
        }
      }
      const { maxAttempts, lockMinutes } = app.settings.get('security').loginLockout;
      const user = await app.prisma.user.findUnique({ where: { email } });

      if (!user) {
        await verifyPassword(await getDummyHash(), req.body.password);
        await audit(req, { action: 'LOGIN_FAILED', entity: 'User', userId: null, diff: { email, reason: 'unknown_user' } });
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: GENERIC_LOGIN_ERROR });
      }

      const now = Date.now();
      if (user.lockedUntil && user.lockedUntil.getTime() > now) {
        const minutes = Math.ceil((user.lockedUntil.getTime() - now) / 60_000);
        return reply.code(423).send({
          statusCode: 423,
          error: 'Locked',
          message: `Muitas tentativas. Login bloqueado por ${minutes} min.`,
        });
      }

      if (!(await verifyPassword(user.passwordHash, req.body.password))) {
        const failed = user.failedLogins + 1;
        const lock = failed >= maxAttempts;
        await app.prisma.user.update({
          where: { id: user.id },
          data: lock ? { failedLogins: 0, lockedUntil: new Date(now + lockMinutes * 60_000) } : { failedLogins: failed },
        });
        await audit(req, { action: 'LOGIN_FAILED', entity: 'User', entityId: user.id, userId: user.id, diff: { attempt: failed, locked: lock } });
        if (lock) {
          return reply.code(423).send({ statusCode: 423, error: 'Locked', message: `Muitas tentativas. Login bloqueado por ${lockMinutes} min.` });
        }
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: GENERIC_LOGIN_ERROR });
      }

      await app.sessions.destroyCurrent(req, reply); // evita fixação de sessão
      await app.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLogins: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
          ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(req.body.password) } : {}),
        },
      });
      await app.sessions.create(req, reply, user.id);
      await audit(req, { action: 'LOGIN', entity: 'User', entityId: user.id, userId: user.id });
      return { user: { id: user.id, email: user.email, name: user.name } };
    },
  );

  app.get(
    '/session',
    {
      schema: {
        tags: ['auth'],
        summary: 'Sessão atual sem erro quando não há login (user: null) — renova o cookie XSRF-TOKEN',
        response: { 200: z.object({ user: userSchema.nullable() }) },
      },
    },
    async (req, reply) => {
      const auth = await app.sessions.current(req);
      if (!auth) return { user: null };
      app.sessions.refreshCsrf(reply, auth.sessionId);
      return { user: auth.user };
    },
  );

  // ---- rotas autenticadas -------------------------------------------------
  app.register(async (scope) => {
    const priv = scope.withTypeProvider<ZodTypeProvider>();
    priv.addHook('preHandler', app.requireAuth);

    priv.post(
      '/logout',
      { schema: { tags: ['auth'], summary: 'Encerra a sessão atual', security: [{ session: [], csrf: [] }], response: { 200: okResponse } } },
      async (req, reply) => {
        await audit(req, { action: 'LOGOUT', entity: 'Session', entityId: req.auth!.sessionId });
        await app.sessions.destroyCurrent(req, reply);
        return { ok: true as const };
      },
    );

    priv.get(
      '/me',
      { schema: { tags: ['auth'], summary: 'Usuário da sessão (renova o cookie XSRF-TOKEN)', security: [{ session: [] }], response: { 200: meSchema } } },
      async (req, reply) => {
        app.sessions.refreshCsrf(reply, req.auth!.sessionId);
        return { user: req.auth!.user };
      },
    );

    priv.patch(
      '/me',
      {
        schema: {
          tags: ['auth'],
          summary: 'Atualiza nome e e-mail da conta',
          security: [{ session: [], csrf: [] }],
          body: z.object({ name: z.string().trim().min(1).max(100), email: z.email().max(200) }),
          response: { 200: meSchema },
        },
      },
      async (req) => {
        const before = req.auth!.user;
        const user = await app.prisma.user.update({
          where: { id: before.id },
          data: { name: req.body.name, email: req.body.email.trim().toLowerCase() },
          select: { id: true, email: true, name: true },
        });
        await audit(req, { action: 'UPDATE', entity: 'User', entityId: user.id, diff: { before, after: user } });
        return { user };
      },
    );

    priv.put(
      '/password',
      {
        schema: {
          tags: ['auth'],
          summary: 'Troca a própria senha (encerra as outras sessões)',
          security: [{ session: [], csrf: [] }],
          body: z.object({
            currentPassword: z.string().min(1).max(200),
            newPassword: z.string().min(env.PASSWORD_MIN_LENGTH, `A nova senha precisa ter pelo menos ${env.PASSWORD_MIN_LENGTH} caracteres`).max(200),
          }),
          response: { 200: okResponse, 400: errorResponse },
        },
      },
      async (req, reply) => {
        const user = await app.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.user.id } });
        if (!(await verifyPassword(user.passwordHash, req.body.currentPassword))) {
          return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: 'Senha atual incorreta' });
        }
        await app.prisma.$transaction([
          app.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(req.body.newPassword) } }),
          app.prisma.session.updateMany({
            where: { userId: user.id, revokedAt: null, id: { not: req.auth!.sessionId } },
            data: { revokedAt: new Date() },
          }),
        ]);
        await audit(req, { action: 'PASSWORD_CHANGE', entity: 'User', entityId: user.id });
        return { ok: true as const };
      },
    );
  });
};
