import type { FastifyInstance } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { errorResponse } from '../../lib/schemas.js';
import { brandingSettings, type BrandingSettings } from '../settings/settings.schemas.js';
import { brandIconsExist, generateBrandIcons, IconSourceError } from './brand-icons.js';

/** Nome exibido: o da identidade, senão o do SEO, senão "Portfólio". */
export function siteNameOf(app: FastifyInstance): string {
  const b = app.settings.get('branding');
  return b.siteName || app.settings.get('seo').siteName['pt-BR'] || 'Portfólio';
}

/** Ícone versionado (cache-busting quando os ícones são regerados). */
export const iconHref = (b: BrandingSettings, file: string) => `/icons/${file}${b.iconsVersion ? `?v=${b.iconsVersion}` : ''}`;

/** Dados públicos da identidade (site e tela de login do painel). */
export function publicBranding(app: FastifyInstance) {
  const b = app.settings.get('branding');
  return {
    siteName: siteNameOf(app),
    shortName: b.shortName || siteNameOf(app),
    logoUrl: b.logoUrl || null,
    iconUrl: iconHref(b, 'icon-192.png'),
    themeColor: b.themeColor,
    iconsVersion: b.iconsVersion,
  };
}

export const publicBrandingSchema = z.object({
  siteName: z.string(),
  shortName: z.string(),
  logoUrl: z.string().nullable(),
  iconUrl: z.string(),
  themeColor: z.string(),
  iconsVersion: z.string(),
});

/** Garante os ícones no disco (primeira subida ou volume de uploads novo). */
export async function ensureBrandIcons(app: FastifyInstance): Promise<void> {
  if (await brandIconsExist()) return;
  const b = app.settings.get('branding');
  try {
    const iconsVersion = await generateBrandIcons(b);
    await app.settings.set('branding', { ...b, iconsVersion });
    app.log.info('Ícones do site gerados');
  } catch (err) {
    app.log.error({ err }, 'falha ao gerar os ícones do site');
  }
}

/** PUT /api/admin/branding — salva a identidade e regera os ícones quando a imagem/cor muda. */
export const brandingAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.put(
    '/branding',
    {
      schema: {
        tags: ['admin'],
        summary: 'Identidade do site e aparência do painel (regera favicon/ícones/manifest se o ícone mudar)',
        body: brandingSettings.omit({ iconsVersion: true }),
        response: { 200: brandingSettings, 400: errorResponse },
      },
    },
    async (req, reply) => {
      const before = app.settings.get('branding');
      let iconsVersion = before.iconsVersion;
      const iconChanged = req.body.iconUrl !== before.iconUrl || req.body.backgroundColor !== before.backgroundColor;
      if (iconChanged || !iconsVersion || !(await brandIconsExist())) {
        try {
          iconsVersion = await generateBrandIcons(req.body);
        } catch (err) {
          const message = err instanceof IconSourceError || err instanceof Error ? err.message : 'Falha ao gerar os ícones';
          return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message });
        }
      }
      const after = await app.settings.set('branding', { ...req.body, iconsVersion });
      await audit(req, { action: 'UPDATE', entity: 'SiteSetting', entityId: 'branding', diff: { before, after } });
      return after;
    },
  );
};

/** GET /api/public/manifest.webmanifest (nginx expõe em /manifest.webmanifest). */
export const brandingPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/manifest.webmanifest',
    { schema: { tags: ['public'], summary: 'Web App Manifest (ícones gerados a partir do painel)' } },
    async (_req, reply) => {
      const b = app.settings.get('branding');
      const seo = app.settings.get('seo');
      const name = siteNameOf(app);
      const manifest = {
        name,
        short_name: b.shortName || name,
        description: seo.description['pt-BR'] || undefined,
        lang: app.settings.get('theme').defaultLocale,
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: b.backgroundColor,
        theme_color: b.themeColor,
        icons: [
          { src: iconHref(b, 'icon-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: iconHref(b, 'icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: iconHref(b, 'icon-maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      };
      return reply.type('application/manifest+json; charset=utf-8').header('Cache-Control', 'public, max-age=300').send(JSON.stringify(manifest));
    },
  );
};
