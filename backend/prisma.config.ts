import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Mesmo carregamento do app: só em dev lê backend/.env (sem sobrescrever o ambiente).
// Em produção a URL vem apenas do Environment do Coolify.
if (process.env['NODE_ENV'] !== 'production') config({ path: '.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // vazio no build da imagem (prisma generate não conecta no banco)
    url: process.env['DATABASE_URL'] ?? '',
  },
});
