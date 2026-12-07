import fp from 'fastify-plugin';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

export interface PrismaPluginOptions {
  /** Permite injetar um client (ex.: scripts) em vez de criar um novo. */
  client?: PrismaClient;
}

export default fp<PrismaPluginOptions>(
  async (app, opts) => {
    const prisma = opts.client ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

    app.decorate('prisma', prisma);
    app.addHook('onClose', async () => {
      await prisma.$disconnect();
    });
  },
  { name: 'prisma' },
);
