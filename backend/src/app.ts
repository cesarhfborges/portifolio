import Fastify, { type FastifyServerOptions } from 'fastify';
import sensible from '@fastify/sensible';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { env, isProduction } from './config/env.js';
import prismaPlugin from './plugins/prisma.js';
import securityPlugin from './plugins/security.js';
import errorsPlugin from './plugins/errors.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';

/** Redes privadas: o backend só recebe tráfego do nginx dentro da rede Docker. */
const PRIVATE_NETWORKS = ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-xsrf-token"]'],
      ...(isProduction ? {} : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
    },
    trustProxy: env.TRUST_PROXY ? PRIVATE_NETWORKS : false,
    bodyLimit: 1024 * 1024, // JSON; uploads usam multipart com limite próprio (Fase 7)
    ...opts,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(sensible);
  await app.register(errorsPlugin);
  await app.register(securityPlugin);
  await app.register(prismaPlugin);

  await app.register(
    async (api) => {
      await api.register(healthRoutes);
      await api.register(publicRoutes, { prefix: '/public' });
    },
    { prefix: '/api' },
  );

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
