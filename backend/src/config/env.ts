import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const NODE_ENV = process.env['NODE_ENV'] ?? 'development';

// Produção: só o ambiente injetado pelo Coolify (nenhum arquivo é lido nem existe na imagem).
// Desenvolvimento: lê backend/.env (cópia de .env.example), SEM override — o que o
// docker-compose.dev.yml injeta vence o arquivo.
if (NODE_ENV !== 'production') loadDotenv({ path: '.env', quiet: true });

const bool = z.stringbool();
const csv = z
  .string()
  .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));
const secret = (name: string) =>
  z.string().min(32, `${name} precisa ter pelo menos 32 caracteres`);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  TRUST_PROXY: bool.default(true),

  PUBLIC_URL: z.url(),
  CORS_ORIGINS: csv.pipe(z.array(z.url()).min(1, 'CORS_ORIGINS precisa de ao menos uma origem')),

  DATABASE_URL: z.string().startsWith('postgresql://', 'DATABASE_URL precisa ser postgresql://'),

  SESSION_SECRET: secret('SESSION_SECRET'),
  CSRF_SECRET: secret('CSRF_SECRET'),
  ANALYTICS_SALT: secret('ANALYTICS_SALT'),
  /** Criptografa segredos guardados no banco (senha do SMTP, chave secreta do Turnstile). */
  SETTINGS_ENCRYPTION_KEY: secret('SETTINGS_ENCRYPTION_KEY'),

  SESSION_COOKIE_NAME: z.string().default('__Host-sid'),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(12),
  SESSION_ABSOLUTE_TTL_HOURS: z.coerce.number().positive().default(72),
  COOKIE_SECURE: bool.default(true),

  ADMIN_USERNAME: z.string().optional(),
  ADMIN_EMAIL: z.email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  ADMIN_RESET_PASSWORD: bool.default(false),

  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCK_MINUTES: z.coerce.number().int().positive().default(15),
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(8).default(12),

  UPLOAD_DIR: z.string().default('./uploads'),
  UPLOAD_PUBLIC_PATH: z.string().default('/uploads'),
  UPLOAD_MAX_FILE_SIZE_MB: z.coerce.number().positive().default(20),
  UPLOAD_ALLOWED_MIME: csv.default(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf']),

  ANALYTICS_ENABLED: bool.default(true),
  ANALYTICS_RETENTION_DAYS: z.coerce.number().int().positive().default(90),

  CONTACT_RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(5),
  /** Saída de emergência: desliga a verificação do Turnstile (ex.: chave errada trancou o login). */
  TURNSTILE_DISABLED: bool.default(false),

  SEED_ON_EMPTY_DB: bool.default(true),

  /** Swagger em /api/docs (dev e produção). */
  API_DOCS_ENABLED: bool.default(true),
});

export type Env = z.infer<typeof schema>;

/** Variáveis vazias (ex.: `${ADMIN_EMAIL:-}` no compose) contam como ausentes. */
function withoutEmpty(source: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter((entry): entry is [string, string] => !!entry[1] && entry[1].trim() !== ''),
  );
}

function parseEnv(): Env {
  const result = schema.safeParse(withoutEmpty(process.env));
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    console.error(`\n[config] Variáveis de ambiente inválidas (NODE_ENV=${NODE_ENV}):\n${issues}\n`);
    process.exit(1);
  }
  return result.data;
}

export const env = parseEnv();
export const isProduction = env.NODE_ENV === 'production';
