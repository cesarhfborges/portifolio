import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import pdfmake from 'pdfmake';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { LocaleCode } from '../../lib/localized.js';
import type { ResumeSettings } from '../settings/settings.schemas.js';
import { loadPhoto, loadResumeData, resumeFileName, type ResumeData } from './resume.data.js';
import { buildResumeDocument } from './resume.document.js';

// Roboto vem no próprio pacote do pdfmake (mesma família do modelo)
const FONT_DIR = join(dirname(createRequire(import.meta.url).resolve('pdfmake/package.json')), 'fonts', 'Roboto');
pdfmake.setFonts({
  Roboto: {
    normal: join(FONT_DIR, 'Roboto-Regular.ttf'),
    bold: join(FONT_DIR, 'Roboto-Medium.ttf'),
    italics: join(FONT_DIR, 'Roboto-Italic.ttf'),
    bolditalics: join(FONT_DIR, 'Roboto-MediumItalic.ttf'),
  },
});
// o documento não busca nada fora: imagens chegam como data URL e só as fontes são lidas do disco
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => path.startsWith(FONT_DIR));

export interface ResumePdf {
  buffer: Buffer;
  /** hash do conteúdo (ETag) */
  etag: string;
  fileName: string;
}

/** Cache por hash do conteúdo: mudou qualquer dado, muda a chave (sem invalidação manual). */
const CACHE_MAX = 8;
const cache = new Map<string, ResumePdf>();

async function render(data: ResumeData): Promise<Buffer> {
  const photo = data.settings.show.photo ? await loadPhoto(data.photoUrl) : null;
  return pdfmake.createPdf(buildResumeDocument(data, photo)).getBuffer();
}

/**
 * Gera (ou devolve do cache) o currículo em PDF no idioma pedido.
 * `settings` permite pré-visualizar configurações ainda não salvas (painel).
 */
export async function getResumePdf(
  prisma: PrismaClient,
  locale: LocaleCode,
  settings: ResumeSettings,
  opts: { settingsUpdatedAt?: Date | null; useCache?: boolean } = {},
): Promise<ResumePdf | null> {
  const data = await loadResumeData(prisma, locale, settings, opts.settingsUpdatedAt ?? null);
  if (!data) return null;

  const key = createHash('sha1').update(JSON.stringify(data)).digest('base64url');
  const fileName = resumeFileName(data);
  if (opts.useCache !== false) {
    const hit = cache.get(key);
    if (hit) return hit;
  }

  const pdf: ResumePdf = { buffer: await render(data), etag: `"${key}"`, fileName };
  if (opts.useCache !== false) {
    cache.set(key, pdf);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  }
  return pdf;
}

/** Content-Disposition com nome UTF-8 (RFC 6266) e alternativa ASCII. */
export function contentDisposition(fileName: string, inline: boolean): string {
  const base = fileName.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim() || 'curriculo';
  const ascii = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '_');
  return `${inline ? 'inline' : 'attachment'}; filename="${ascii}.pdf"; filename*=UTF-8''${encodeURIComponent(`${base}.pdf`)}`;
}
