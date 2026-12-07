/**
 * Seed manual.
 *   npm run db:seed            → só roda se o banco estiver sem conteúdo
 *   npm run db:seed -- --force → cria o que estiver faltando (nunca sobrescreve)
 * Em produção (container): node dist/seed/cli.js [--force]
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { env } from '../config/env.js';
import { seedContent } from './seed.js';

const force = process.argv.includes('--force');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

try {
  const result = await seedContent(prisma, { force });
  if (result.skipped) {
    console.log('Banco já tem conteúdo; nada a fazer (use --force para completar o que faltar).');
  } else {
    console.log('Seed concluído:', result.counts);
  }
} catch (err) {
  console.error('Falha no seed:', err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
