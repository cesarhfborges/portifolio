import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Mesmo carregamento do app: .env.<NODE_ENV> sem sobrescrever o que já veio do ambiente (Coolify).
config({ path: `.env.${process.env['NODE_ENV'] ?? 'development'}`, quiet: true });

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
