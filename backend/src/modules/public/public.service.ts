import type { PrismaClient } from '../../generated/prisma/client.js';
import { DEFAULT_LOCALE, pick, type LocaleCode, type LocalizedText } from '../../lib/localized.js';
import { env } from '../../config/env.js';

/** Datas de calendário viajam como "yyyy-MM-dd" (sem fuso: o front monta a data local). */
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

const visibleOrdered = { where: { visible: true }, orderBy: [{ order: 'asc' as const }, { createdAt: 'asc' as const }] };

/**
 * Todo o conteúdo público em uma chamada. Campos localizados seguem como
 * { "pt-BR", "en" }: o front troca de idioma sem nova requisição.
 */
export async function getPublicContent(prisma: PrismaClient) {
  const [profile, socialLinks, sections, experiences, educations, skills, projects, locales, settings] = await Promise.all([
    prisma.profile.findUnique({ where: { id: 1 } }),
    prisma.socialLink.findMany(visibleOrdered),
    prisma.section.findMany({ where: { visible: true }, orderBy: { order: 'asc' } }),
    prisma.experience.findMany(visibleOrdered),
    prisma.education.findMany(visibleOrdered),
    prisma.skill.findMany(visibleOrdered),
    prisma.project.findMany(visibleOrdered),
    prisma.locale.findMany({ where: { enabled: true }, orderBy: { order: 'asc' } }),
    prisma.siteSetting.findMany({ where: { key: { in: ['features', 'theme', 'contact', 'resume'] } } }),
  ]);

  const setting = (key: string) => (settings.find((s) => s.key === key)?.value ?? {}) as Record<string, unknown>;
  const contact = setting('contact');

  return {
    profile: profile && {
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      birthDate: day(profile.birthDate),
      email: profile.email,
      phone: profile.phone,
      location: profile.location,
      resumeUrl: profile.resumeUrl,
      hireable: profile.hireable,
      codeCard: profile.codeCard,
    },
    socialLinks: socialLinks.map((l) => ({
      id: l.id,
      network: l.network,
      url: l.url,
      handle: l.handle,
      label: l.label,
      showInHero: l.showInHero,
      showInContact: l.showInContact,
    })),
    sections: sections.map((s) => ({
      key: s.key,
      fileKey: s.fileKey,
      labelKey: s.labelKey,
      badge: s.badge,
      color: s.color,
      language: s.language,
    })),
    experiences: experiences.map((e) => ({
      id: e.id,
      company: e.company,
      title: e.title,
      description: e.description,
      startDate: day(e.startDate),
      endDate: day(e.endDate),
      location: e.location,
      logoUrl: e.logoUrl,
      tags: e.tags,
    })),
    educations: educations.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      institution: e.institution,
      period: e.period,
      topics: e.topics,
      certificateUrl: e.certificateUrl,
    })),
    skills: skills.map((s) => ({ id: s.id, name: s.name, slug: s.slug, category: s.category, iconUrl: s.iconUrl, featured: s.featured })),
    projects: projects.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      role: p.role,
      features: p.features,
      tools: p.tools,
      codeUrl: p.codeUrl,
      demoUrl: p.demoUrl,
      coverUrl: p.coverUrl,
      featured: p.featured,
    })),
    locales: locales.map((l) => ({ code: l.code, name: l.name, isDefault: l.isDefault })),
    settings: {
      features: setting('features'),
      theme: setting('theme'),
      contact: { formEnabled: contact['formEnabled'] ?? false },
      /** generated = botão aponta para /api/public/resume/:locale; external = Profile.resumeUrl */
      resume: { mode: setting('resume')['mode'] === 'external' ? ('external' as const) : ('generated' as const) },
    },
  };
}

export type PublicContent = Awaited<ReturnType<typeof getPublicContent>>;

/** UI strings do idioma, aninhadas no formato do ngx-translate; chaves faltantes caem no pt-BR. */
export async function getUiStrings(prisma: PrismaClient, locale: LocaleCode) {
  const rows = await prisma.uiString.findMany({
    where: { localeCode: { in: locale === DEFAULT_LOCALE ? [DEFAULT_LOCALE] : [DEFAULT_LOCALE, locale] } },
    select: { key: true, localeCode: true, value: true },
  });

  const flat = new Map<string, string>();
  for (const r of rows) if (r.localeCode === DEFAULT_LOCALE) flat.set(r.key, r.value);
  for (const r of rows) if (r.localeCode === locale && r.value !== '') flat.set(r.key, r.value);

  const tree: Record<string, unknown> = {};
  for (const [key, value] of [...flat.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const parts = key.split('.');
    let node = tree;
    parts.slice(0, -1).forEach((p) => {
      if (typeof node[p] !== 'object' || node[p] === null) node[p] = {};
      node = node[p] as Record<string, unknown>;
    });
    node[parts[parts.length - 1]!] = value;
  }
  return tree;
}

/** Meta tags para o servidor do frontend injetar no index.html (crawlers não executam JS). */
export async function getSeo(prisma: PrismaClient, locale: LocaleCode) {
  const [seoRow, locales] = await Promise.all([
    prisma.siteSetting.findUnique({ where: { key: 'seo' } }),
    prisma.locale.findMany({ where: { enabled: true }, orderBy: { order: 'asc' } }),
  ]);
  const seo = (seoRow?.value ?? {}) as {
    title?: LocalizedText;
    description?: LocalizedText;
    siteName?: LocalizedText;
    keywords?: string[];
    image?: string | null;
    canonicalUrl?: string | null;
    robots?: string;
  };
  const base = (seo.canonicalUrl || env.PUBLIC_URL).replace(/\/$/, '');
  const absolute = (url?: string | null) => (url ? new URL(url, `${env.PUBLIC_URL}/`).toString() : null);

  return {
    locale,
    title: pick(seo.title, locale) ?? '',
    description: pick(seo.description, locale) ?? '',
    siteName: pick(seo.siteName, locale) ?? null,
    keywords: seo.keywords ?? [],
    image: absolute(seo.image),
    url: locale === DEFAULT_LOCALE ? `${base}/` : `${base}/?lang=${locale}`,
    robots: seo.robots ?? 'index, follow',
    alternates: locales.map((l) => ({
      hreflang: l.code,
      href: l.code === DEFAULT_LOCALE ? `${base}/` : `${base}/?lang=${l.code}`,
    })),
  };
}
