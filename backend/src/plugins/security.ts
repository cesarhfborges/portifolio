import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { env } from '../config/env.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const allowedOrigins = new Set(env.CORS_ORIGINS.map((o) => new URL(o).origin));

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Camadas que fazem a API responder apenas ao próprio frontend:
 *  - CORS com allowlist exata (sem curingas) e credentials;
 *  - checagem de Origin/Referer em todo método de escrita (bloqueia formulários
 *    e scripts de outros sites mesmo quando o navegador não faz preflight);
 *  - headers de segurança (helmet) e rate limit global.
 * CSRF e sessão por cookie entram na Fase 6, sobre esta base.
 */
export default fp(
  async (app) => {
    await app.register(helmet, {
      // A API só responde JSON: nada pode ser carregado/executado a partir dela.
      contentSecurityPolicy: { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      hsts: false, // HSTS é definido no nginx/proxy do Coolify
    });

    await app.register(cors, {
      origin: (origin, cb) => {
        // Requisições same-origin e navegação direta não enviam Origin em GET.
        if (!origin) return cb(null, true);
        cb(null, allowedOrigins.has(origin));
      },
      credentials: true,
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-XSRF-TOKEN'],
      maxAge: 600,
    });

    await app.register(cookie, { secret: env.SESSION_SECRET });

    await app.register(rateLimit, {
      global: true,
      max: 300,
      timeWindow: '1 minute',
      allowList: (req) => req.url === '/api/health',
    });

    app.addHook('onRequest', async (req, reply) => {
      if (!UNSAFE_METHODS.has(req.method)) return;
      const origin = originOf(req.headers.origin) ?? originOf(req.headers.referer);
      if (!origin || !allowedOrigins.has(origin)) {
        req.log.warn({ origin: req.headers.origin, referer: req.headers.referer }, 'origem bloqueada');
        return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Origem não permitida' });
      }
    });
  },
  { name: 'security' },
);
