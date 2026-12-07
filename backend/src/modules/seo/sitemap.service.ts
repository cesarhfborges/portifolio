import type { FastifyInstance } from 'fastify';
import { env } from '../../config/env.js';
import { DEFAULT_LOCALE } from '../../lib/localized.js';

const xmlEscape = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** URL base pública: canonicalUrl do SEO ou PUBLIC_URL. */
export function siteBase(app: FastifyInstance): string {
  return (app.settings.get('seo').canonicalUrl || env.PUBLIC_URL).replace(/\/$/, '');
}

/** Última alteração de conteúdo visível (vira o <lastmod> da home). */
async function lastContentChange(app: FastifyInstance): Promise<Date> {
  const p = app.prisma;
  const maxOf = async (q: Promise<{ _max: { updatedAt: Date | null } }>) => (await q)._max.updatedAt;
  const dates = await Promise.all([
    p.profile.findUnique({ where: { id: 1 }, select: { updatedAt: true } }).then((r) => r?.updatedAt ?? null),
    maxOf(p.experience.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.education.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.skill.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.project.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.socialLink.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.section.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.siteSetting.aggregate({ _max: { updatedAt: true } })),
    maxOf(p.uiString.aggregate({ _max: { updatedAt: true } })),
  ]);
  const valid = dates.filter((d): d is Date => !!d).map((d) => d.getTime());
  return new Date(valid.length ? Math.max(...valid) : Date.now());
}

/** sitemap.xml gerado do conteúdo atual; null quando desligado no painel. */
export async function buildSitemap(app: FastifyInstance): Promise<{ xml: string; urls: number; lastmod: string } | null> {
  const cfg = app.settings.get('sitemap');
  if (!cfg.enabled || !cfg.robots.allowIndexing) return null;

  const base = siteBase(app);
  const lastmod = (await lastContentChange(app)).toISOString();
  const locales = cfg.includeAlternates
    ? await app.prisma.locale.findMany({ where: { enabled: true }, orderBy: { order: 'asc' } })
    : [];

  const localized = (path: string, code: string) =>
    code === DEFAULT_LOCALE ? `${base}${path}` : `${base}${path}${path.includes('?') ? '&' : '?'}lang=${code}`;

  const entries = [{ path: '/', changefreq: cfg.changefreq, priority: cfg.priority }, ...cfg.extraUrls];
  const body = entries
    .map((e) => {
      const alternates = locales.length > 1
        ? locales.map((l) => `    <xhtml:link rel="alternate" hreflang="${xmlEscape(l.code)}" href="${xmlEscape(localized(e.path, l.code))}"/>`)
            .concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(`${base}${e.path}`)}"/>`)
        : [];
      return [
        '  <url>',
        `    <loc>${xmlEscape(`${base}${e.path}`)}</loc>`,
        ...alternates,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${e.changefreq}</changefreq>`,
        `    <priority>${e.priority.toFixed(1)}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    body,
    '</urlset>',
    '',
  ].join('\n');
  return { xml, urls: entries.length, lastmod };
}

/** robots.txt conforme o painel; anuncia o sitemap quando ativo. */
export function buildRobots(app: FastifyInstance): string {
  const cfg = app.settings.get('sitemap');
  const lines = ['User-agent: *'];
  if (!cfg.robots.allowIndexing) {
    lines.push('Disallow: /');
  } else {
    for (const path of cfg.robots.disallow) lines.push(`Disallow: ${path}`);
    if (!cfg.robots.disallow.length) lines.push('Disallow:');
  }
  if (cfg.robots.extra.trim()) lines.push('', cfg.robots.extra.trim());
  if (cfg.enabled && cfg.robots.allowIndexing) lines.push('', `Sitemap: ${siteBase(app)}/sitemap.xml`);
  return lines.join('\n') + '\n';
}
