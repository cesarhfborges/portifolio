import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Criptografia de segredos guardados no banco (senha do SMTP, segredo do Turnstile).
 * AES-256-GCM com chave derivada de SETTINGS_ENCRYPTION_KEY (Coolify). Formato: v1.iv.tag.dados (base64url).
 * Trocar a chave invalida os segredos salvos — basta preenchê-los de novo no painel.
 */
const key = createHash('sha256').update(`settings:${env.SETTINGS_ENCRYPTION_KEY}`).digest();

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

/** null se vazio, corrompido ou cifrado com outra chave. */
export function open(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  const [version, iv, tag, data] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
