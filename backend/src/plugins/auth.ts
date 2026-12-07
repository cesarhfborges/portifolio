import fp from 'fastify-plugin';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../config/env.js';

export const XSRF_COOKIE = 'XSRF-TOKEN';
export const XSRF_HEADER = 'x-xsrf-token';
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const IDLE_MS = env.SESSION_TTL_HOURS * 3_600_000;
const ABSOLUTE_MS = env.SESSION_ABSOLUTE_TTL_HOURS * 3_600_000;
/** lastSeenAt é atualizado no máximo uma vez por minuto por sessão */
const TOUCH_INTERVAL_MS = 60_000;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthContext {
  user: AuthUser;
  sessionId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
  interface FastifyInstance {
    /** preHandler: exige sessão válida e, em métodos de escrita, o token CSRF. */
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    sessions: SessionService;
  }
}

export interface SessionService {
  create(req: FastifyRequest, reply: FastifyReply, userId: string): Promise<string>;
  /** Revoga a sessão do cookie atual (se houver) e limpa os cookies. */
  destroyCurrent(req: FastifyRequest, reply: FastifyReply): Promise<void>;
  /** Sessão do cookie, se válida (não exige CSRF nem responde 401). */
  current(req: FastifyRequest): Promise<AuthContext | null>;
  /** Reenvia o cookie XSRF da sessão atual. */
  refreshCsrf(reply: FastifyReply, sessionId: string): void;
}

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const csrfFor = (sessionId: string) => createHmac('sha256', env.CSRF_SECRET).update(sessionId).digest('base64url');

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const baseCookie = {
  path: '/',
  secure: env.COOKIE_SECURE,
  sameSite: 'strict' as const,
};

/**
 * Sessão por cookie (httpOnly, SameSite=Strict, Secure em produção, prefixo __Host-)
 * com token opaco — no banco fica só o SHA-256. CSRF por double-submit assinado:
 * cookie XSRF-TOKEN (legível pelo JS) = HMAC(CSRF_SECRET, id da sessão), que o
 * Angular devolve no header X-XSRF-TOKEN; o servidor recalcula e compara.
 * Expiração por inatividade (SESSION_TTL_HOURS) e absoluta (SESSION_ABSOLUTE_TTL_HOURS).
 */
export default fp(
  async (app) => {
    app.decorateRequest('auth', null);

    function setCsrfCookie(reply: FastifyReply, sessionId: string) {
      reply.setCookie(XSRF_COOKIE, csrfFor(sessionId), { ...baseCookie, httpOnly: false, maxAge: ABSOLUTE_MS / 1000 });
    }

    function clearCookies(reply: FastifyReply) {
      reply.clearCookie(env.SESSION_COOKIE_NAME, { ...baseCookie, httpOnly: true });
      reply.clearCookie(XSRF_COOKIE, { ...baseCookie, httpOnly: false });
    }

    /** Carrega a sessão do cookie, se válida (não lança). */
    async function loadSession(req: FastifyRequest): Promise<AuthContext | null> {
      const token = req.cookies[env.SESSION_COOKIE_NAME];
      if (!token || token.length > 200) return null;
      const session = await app.prisma.session.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: { select: { id: true, email: true, name: true } } },
      });
      const now = Date.now();
      if (!session || session.revokedAt || session.expiresAt.getTime() <= now) return null;

      if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
        const expiresAt = new Date(Math.min(now + IDLE_MS, session.createdAt.getTime() + ABSOLUTE_MS));
        await app.prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now), expiresAt } });
      }
      return { user: session.user, sessionId: session.id };
    }

    app.decorate('requireAuth', async (req: FastifyRequest, reply: FastifyReply) => {
      const auth = await loadSession(req);
      if (!auth) {
        clearCookies(reply);
        return reply.code(401).send({ statusCode: 401, error: 'Unauthorized', message: 'Sessão inválida ou expirada' });
      }
      if (UNSAFE_METHODS.has(req.method)) {
        const header = req.headers[XSRF_HEADER];
        if (typeof header !== 'string' || !safeEqual(header, csrfFor(auth.sessionId))) {
          req.log.warn({ url: req.url }, 'token CSRF ausente ou inválido');
          return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Token CSRF inválido' });
        }
      }
      req.auth = auth;
    });

    app.decorate('sessions', {
      async create(req, reply, userId) {
        const token = randomBytes(32).toString('base64url');
        const now = Date.now();
        const session = await app.prisma.session.create({
          data: {
            userId,
            tokenHash: sha256(token),
            ip: req.ip,
            userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
            expiresAt: new Date(now + Math.min(IDLE_MS, ABSOLUTE_MS)),
          },
        });
        reply.setCookie(env.SESSION_COOKIE_NAME, token, { ...baseCookie, httpOnly: true, maxAge: ABSOLUTE_MS / 1000 });
        setCsrfCookie(reply, session.id);
        return session.id;
      },
      async destroyCurrent(req, reply) {
        const token = req.cookies[env.SESSION_COOKIE_NAME];
        if (token) {
          await app.prisma.session.updateMany({
            where: { tokenHash: sha256(token), revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
        clearCookies(reply);
      },
      current: loadSession,
      refreshCsrf: setCsrfCookie,
    } satisfies SessionService);

    // limpeza de sessões expiradas/revogadas há mais de 7 dias
    const cleanup = async () => {
      const cutoff = new Date(Date.now() - 7 * 86_400_000);
      try {
        await app.prisma.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } });
      } catch (err) {
        app.log.error({ err }, 'falha na limpeza de sessões');
      }
    };
    const timer = setInterval(cleanup, 3_600_000);
    timer.unref();
    app.addHook('onClose', async () => clearInterval(timer));
  },
  { name: 'auth', dependencies: ['prisma'] },
);
