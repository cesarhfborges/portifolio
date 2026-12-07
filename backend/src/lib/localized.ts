import { z } from 'zod';

/** Idiomas suportados pelo conteúdo. */
export const LOCALES = ['pt-BR', 'en'] as const;
export type LocaleCode = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: LocaleCode = 'pt-BR';

/** { "pt-BR": "...", "en": "..." } — pt-BR obrigatório, en pode faltar (cai no pt-BR). */
export const localizedText = z.object({
  'pt-BR': z.string(),
  en: z.string().optional(),
});
export type LocalizedText = z.infer<typeof localizedText>;

/** { "pt-BR": [...], "en": [...] } */
export const localizedList = z.object({
  'pt-BR': z.array(z.string()),
  en: z.array(z.string()).optional(),
});
export type LocalizedList = z.infer<typeof localizedList>;

export function isLocale(value: unknown): value is LocaleCode {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Resolve um campo localizado para o idioma pedido, com fallback para pt-BR. */
export function pick<T>(value: Partial<Record<LocaleCode, T>> | null | undefined, locale: LocaleCode): T | undefined {
  if (!value) return undefined;
  const v = value[locale];
  const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
  return empty ? value[DEFAULT_LOCALE] : v;
}
