import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

const healthResponse = z.object({
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  uptime: z.number(),
});

/** Liveness + readiness: usado pelo healthcheck do Docker/Coolify. */
export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health',
    {
      schema: {
        tags: ['health'],
        summary: 'Saúde da API e do banco',
        description: 'Usado pelo healthcheck do Docker/Coolify. 200 = tudo no ar; 503 = API no ar, banco indisponível.',
        response: { 200: healthResponse, 503: healthResponse },
      },
      logLevel: 'warn',
    },
    async (_req, reply) => {
      let database: 'up' | 'down' = 'up';
      try {
        await app.prisma.$queryRaw`SELECT 1`;
      } catch (err) {
        app.log.error({ err }, 'healthcheck: banco indisponível');
        database = 'down';
      }
      const body = { status: database === 'up' ? 'ok' : 'degraded', database, uptime: Math.round(process.uptime()) } as const;
      return reply.code(database === 'up' ? 200 : 503).send(body);
    },
  );
};
