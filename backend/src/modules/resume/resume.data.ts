import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import sharp from 'sharp';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import { pick, type LocaleCode, type LocalizedList, type LocalizedText } from '../../lib/localized.js';
import type { ResumeSettings } from '../settings/settings.schemas.js';

/** Textos fixos do currículo (UiString "resume.*", editáveis em Textos e traduções). */
export const RESUME_STRING_KEYS = [
  'title', 'personal', 'name', 'gender', 'birthDate', 'phone', 'email',
  'academic', 'courses', 'certifications', 'other', 'extra', 'experience',
  'company', 'role', 'period', 'present', 'download',
] as const;
export type ResumeStrings = Record<(typeof RESUME_STRING_KEYS)[number], string>;

/** Usado quando a chave ainda não existe no banco. */
const FALLBACK_STRINGS: Record<LocaleCode, ResumeStrings> = {
  'pt-BR': {
    title: 'Currículo', personal: 'Informações pessoais', name: 'Nome', gender: 'Sexo', birthDate: 'Data de nascimento',
    phone: 'Telefones', email: 'E-mail', academic: 'Formação acadêmica', courses: 'Cursos complementares',
    certifications: 'Certificações', other: 'Outras capacitações', extra: 'Outros conhecimentos e informações',
    experience: 'Experiência profissional', company: 'Empresa', role: 'Função', period: 'Período', present: 'atual',
    download: 'Baixar versão atualizada',
  },
  en: {
    title: 'Résumé', personal: 'Personal information', name: 'Name', gender: 'Gender', birthDate: 'Date of birth',
    phone: 'Phone', email: 'E-mail', academic: 'Education', courses: 'Complementary courses',
    certifications: 'Certifications', other: 'Other training', extra: 'Other skills and information',
    experience: 'Professional experience', company: 'Company', role: 'Role', period: 'Period', present: 'present',
    download: 'Download the latest version',
  },
};

export interface ResumeEducation {
  title: string;
  institution: string;
  period: string;
  topics: string[];
}

export interface ResumeExperience {
  company: string;
  title: string;
  /** "01/2021" */
  start: string;
  /** null = emprego atual */
  end: string | null;
  highlights: string[];
}

/** Tudo o que o PDF precisa, já resolvido no idioma pedido (entrada pura do layout). */
export interface ResumeData {
  locale: LocaleCode;
  strings: ResumeStrings;
  settings: ResumeSettings;
  fullName: string;
  gender: string | null;
  birthDate: string | null;
  phone: string | null;
  email: string;
  location: string;
  socials: { label: string; text: string; url: string }[];
  /** URL pública da foto (identifica a imagem no hash do cache) */
  photoUrl: string | null;
  summary: string | null;
  extra: string | null;
  academic: ResumeEducation[];
  courses: ResumeEducation[];
  certifications: ResumeEducation[];
  other: ResumeEducation[];
  experiences: ResumeExperience[];
  /** cargo da experiência atual (nome do arquivo) */
  currentTitle: string | null;
  /** data da última alteração do conteúdo, por extenso ("21 de maio de 2024") */
  updatedAt: string;
  /** link "Baixar versão atualizada" */
  downloadUrl: string;
}

const NETWORK_LABELS: Record<string, string> = {
  GITHUB: 'GitHub', LINKEDIN: 'LinkedIn', STACKOVERFLOW: 'Stack Overflow', TELEGRAM: 'Telegram',
  WHATSAPP: 'WhatsApp', EMAIL: 'E-mail', TWITTER: 'X (Twitter)', INSTAGRAM: 'Instagram',
  YOUTUBE: 'YouTube', WEBSITE: 'Site', OTHER: 'Link',
};

const monthYear = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
const dayMonthYear = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;

/** "+5561991508973" → "(61) 99150-8973"; outros formatos ficam como estão. */
export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const m = /^(?:55)?(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  if (!m || (raw.trim().startsWith('+') && !digits.startsWith('55'))) return raw;
  return `(${m[1]}) ${m[2]}-${m[3]}`;
}

/** "https://www.linkedin.com/in/x/" → "www.linkedin.com/in/x" */
const displayUrl = (url: string) => url.replace(/^[a-z]+:(\/\/)?/i, '').replace(/\/$/, '');

const text = (v: unknown, locale: LocaleCode) => pick(v as LocalizedText | null, locale)?.trim() || null;
const list = (v: unknown, locale: LocaleCode) => (pick(v as LocalizedList | null, locale) ?? []).map((s) => s.trim()).filter(Boolean);

/** Textos "resume.*" do idioma, com fallback para pt-BR e para os padrões do código. */
async function loadStrings(prisma: PrismaClient, locale: LocaleCode): Promise<{ strings: ResumeStrings; updatedAt: Date | null }> {
  const rows = await prisma.uiString.findMany({
    where: { key: { startsWith: 'resume.' }, localeCode: locale },
    select: { key: true, localeCode: true, value: true, updatedAt: true },
  });
  const strings = { ...FALLBACK_STRINGS[locale] };
  let updatedAt: Date | null = null;
  // só o idioma pedido: o padrão do código já está nesse idioma (melhor que cair no pt-BR)
  for (const r of rows.filter((x) => x.localeCode === locale)) {
    const key = r.key.slice('resume.'.length) as keyof ResumeStrings;
    if (r.value && key in strings) strings[key] = r.value;
    if (!updatedAt || r.updatedAt > updatedAt) updatedAt = r.updatedAt;
  }
  return { strings, updatedAt };
}

export async function loadResumeData(
  prisma: PrismaClient,
  locale: LocaleCode,
  settings: ResumeSettings,
  settingsUpdatedAt: Date | null,
): Promise<ResumeData | null> {
  const inResume = { where: { showInResume: true }, orderBy: [{ order: 'asc' as const }, { createdAt: 'asc' as const }] };
  const [profile, socials, experiences, educations, { strings, updatedAt: stringsUpdatedAt }] = await Promise.all([
    prisma.profile.findUnique({ where: { id: 1 } }),
    prisma.socialLink.findMany(inResume),
    prisma.experience.findMany(inResume),
    prisma.education.findMany(inResume),
    loadStrings(prisma, locale),
  ]);
  if (!profile) return null;

  const edu = (kind: string): ResumeEducation[] =>
    educations
      .filter((e) => e.kind === kind)
      .map((e) => ({ title: text(e.title, locale) ?? '', institution: e.institution, period: e.period, topics: list(e.topics, locale) }));

  const exps: ResumeExperience[] = experiences.map((e) => ({
    company: e.company,
    title: text(e.title, locale) ?? '',
    start: monthYear(e.startDate),
    end: e.endDate ? monthYear(e.endDate) : null,
    highlights: list(e.highlights, locale),
  }));

  const dates = [profile.updatedAt, settingsUpdatedAt, stringsUpdatedAt, ...socials, ...experiences, ...educations]
    .map((x) => (x instanceof Date ? x : x && 'updatedAt' in x ? x.updatedAt : null))
    .filter((d): d is Date => !!d);
  const lastChange = new Date(Math.max(...dates.map((d) => d.getTime())));

  const isUpload = (url: string | null | undefined): url is string =>
    !!url && url.startsWith(`${env.UPLOAD_PUBLIC_PATH.replace(/\/$/, '')}/`);
  const photo = profile.resumePhotoUrl || profile.avatarUrl;

  return {
    locale,
    strings,
    settings,
    fullName: profile.fullName?.trim() || profile.name,
    gender: text(profile.gender, locale),
    birthDate: profile.birthDate ? dayMonthYear(profile.birthDate) : null,
    phone: profile.phone ? formatPhone(profile.phone) : null,
    email: profile.email,
    location: text(profile.location, locale) ?? '',
    socials: socials.map((s) => ({ label: s.label || NETWORK_LABELS[s.network] || s.network, text: displayUrl(s.url), url: s.url })),
    photoUrl: isUpload(photo) ? photo : null,
    summary: text(profile.resumeSummary, locale),
    extra: text(profile.resumeExtra, locale),
    academic: edu('ACADEMIC'),
    courses: edu('COURSE'),
    certifications: edu('CERTIFICATION'),
    other: edu('OTHER'),
    experiences: exps,
    currentTitle: exps.find((e) => !e.end)?.title ?? exps[0]?.title ?? null,
    updatedAt: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(lastChange),
    downloadUrl: `${env.PUBLIC_URL.replace(/\/$/, '')}/api/public/resume/${locale}`,
  };
}

/**
 * Foto pronta para o PDF (data URL JPEG, ~300 px): só arquivos da biblioteca de mídia,
 * lidos do disco (nada de URL externa). Falhou → currículo sem foto.
 */
export async function loadPhoto(photoUrl: string | null): Promise<string | null> {
  if (!photoUrl) return null;
  const root = resolve(env.UPLOAD_DIR);
  const prefix = `${env.UPLOAD_PUBLIC_PATH.replace(/\/$/, '')}/`;
  const path = resolve(root, photoUrl.slice(prefix.length));
  if (!path.startsWith(root + sep)) return null;
  try {
    const jpeg = await sharp(await readFile(path))
      .rotate()
      .resize({ width: 320, height: 400, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toBuffer();
    return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  } catch {
    return null;
  }
}

/** Nome do arquivo para download (sem extensão). */
export function resumeFileName(data: ResumeData): string {
  const custom = pick(data.settings.fileName, data.locale)?.trim();
  if (custom) return custom;
  return [data.fullName, data.currentTitle].filter(Boolean).join(' - ');
}
