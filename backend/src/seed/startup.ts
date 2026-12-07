import type { App } from '../app.js';
import { env } from '../config/env.js';
import { ensureAdmin } from './admin.js';
import { ensureBrandIcons } from '../modules/branding/branding.routes.js';
import { ensureUiStrings, seedContent } from './seed.js';

/** Tarefas de inicialização: conteúdo inicial (banco vazio) e administrador. */
export async function runStartupTasks(app: App): Promise<void> {
  if (env.SEED_ON_EMPTY_DB) {
    const result = await seedContent(app.prisma);
    if (!result.skipped) app.log.info({ counts: result.counts }, 'Banco vazio: conteúdo inicial importado');
  }
  const added = await ensureUiStrings(app.prisma);
  if (added) app.log.info({ added }, 'Textos de interface novos adicionados');
  await ensureAdmin(app.prisma, env, app.log);
  // configurações (rate limit, sitemap, SEO...) em memória a partir do banco
  await app.settings.reload();
  await ensureBrandIcons(app);
}
