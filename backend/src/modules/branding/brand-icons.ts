import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import sharp from 'sharp';
import { env } from '../../config/env.js';
import type { BrandingSettings } from '../settings/settings.schemas.js';

/**
 * Ícones do site gerados a partir de UMA imagem quadrada (≥ 512 px), gravados em
 * <UPLOAD_DIR>/brand/ e servidos pelo nginx em /icons/* e /favicon.ico:
 *   favicon.ico (16/32/48) · icon-32.png · apple-touch-icon.png (180, fundo opaco)
 *   icon-192.png · icon-512.png · icon-maskable-512.png (área segura de 80%, fundo opaco)
 */
const UPLOAD_ROOT = resolve(env.UPLOAD_DIR);
export const BRAND_DIR = join(UPLOAD_ROOT, 'brand');
const DEFAULT_ICON = resolve('assets/default-icon.png');

export const BRAND_FILES = ['favicon.ico', 'icon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'] as const;

/** /uploads/x.png → caminho no disco (sempre dentro de UPLOAD_DIR). */
function sourcePath(iconUrl: string): string {
  if (!iconUrl) return DEFAULT_ICON;
  const prefix = `${env.UPLOAD_PUBLIC_PATH.replace(/\/$/, '')}/`;
  if (!iconUrl.startsWith(prefix)) throw new Error('O ícone precisa ser um arquivo da biblioteca de mídia');
  const path = resolve(UPLOAD_ROOT, iconUrl.slice(prefix.length));
  if (!path.startsWith(UPLOAD_ROOT + sep)) throw new Error('Caminho de ícone inválido');
  return path;
}

/** ICO com as imagens em PNG (aceito por todos os navegadores atuais). */
function encodeIco(pngs: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // tipo: ícone
  header.writeUInt16LE(pngs.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2); // paleta
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

export class IconSourceError extends Error {}

/** Gera todos os ícones e devolve a versão (hash) para cache-busting. */
export async function generateBrandIcons(branding: Pick<BrandingSettings, 'iconUrl' | 'backgroundColor'>): Promise<string> {
  const src = sourcePath(branding.iconUrl);
  const meta = await sharp(src)
    .metadata()
    .catch(() => {
      throw new IconSourceError('Não foi possível ler a imagem do ícone');
    });
  if (!meta.width || !meta.height) throw new IconSourceError('Imagem do ícone inválida');
  if (meta.format !== 'svg' && Math.min(meta.width, meta.height) < 512) {
    throw new IconSourceError(`O ícone precisa ter pelo menos 512×512 px (enviado: ${meta.width}×${meta.height})`);
  }

  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
  const square = (size: number) =>
    sharp(src, { density: 384 }).resize(size, size, { fit: 'contain', background: transparent }).png({ compressionLevel: 9 }).toBuffer();
  const onBackground = async (size: number, inner: number) =>
    sharp({ create: { width: size, height: size, channels: 4, background: branding.backgroundColor } })
      .composite([{ input: await square(inner), gravity: 'center' }])
      .flatten({ background: branding.backgroundColor })
      .png({ compressionLevel: 9 })
      .toBuffer();

  const [p16, p32, p48, p192, p512, apple, maskable] = await Promise.all([
    square(16),
    square(32),
    square(48),
    square(192),
    square(512),
    onBackground(180, 160), // iOS não aceita transparência (vira preto)
    onBackground(512, 410), // maskable: conteúdo na área segura central (80%)
  ]);

  const files: Record<(typeof BRAND_FILES)[number], Buffer> = {
    'favicon.ico': encodeIco([
      { size: 16, data: p16 },
      { size: 32, data: p32 },
      { size: 48, data: p48 },
    ]),
    'icon-32.png': p32,
    'apple-touch-icon.png': apple,
    'icon-192.png': p192,
    'icon-512.png': p512,
    'icon-maskable-512.png': maskable,
  };

  // grava numa pasta temporária e troca de uma vez (nunca serve um conjunto pela metade)
  const tmp = `${BRAND_DIR}.tmp-${process.pid}`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  for (const [name, data] of Object.entries(files)) await writeFile(join(tmp, name), data);
  await mkdir(BRAND_DIR, { recursive: true });
  for (const name of BRAND_FILES) await rename(join(tmp, name), join(BRAND_DIR, name));
  await rm(tmp, { recursive: true, force: true });

  const hash = createHash('sha1');
  for (const name of BRAND_FILES) hash.update(files[name]);
  return hash.digest('hex').slice(0, 12);
}

export async function brandIconsExist(): Promise<boolean> {
  try {
    await Promise.all(BRAND_FILES.map((f) => stat(join(BRAND_DIR, f))));
    return true;
  } catch {
    return false;
  }
}
