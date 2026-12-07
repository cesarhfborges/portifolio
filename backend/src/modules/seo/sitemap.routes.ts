import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sendCached } from '../../lib/http-cache.js';
import { buildRobots, buildSitemap, siteBase } from './sitemap.service.js';

/** /api/public/sitemap.xml e /api/public/robots.txt (o nginx publica em /sitemap.xml e /robots.txt). */
export const sitemapPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/sitemap.xml',
    { schema: { tags: ['public'], summary: 'Mapa do site (XML) — também em /sitemap.xml' } },
    async (req, reply) => {
      const sitemap = await buildSitemap(app);
      if (!sitemap) return reply.notFound('Sitemap desativado');
      return sendCached(req, reply, sitemap.xml, 'application/xml; charset=utf-8');
    },
  );

  app.get(
    '/robots.txt',
    { schema: { tags: ['public'], summary: 'robots.txt — também em /robots.txt' } },
    async (req, reply) => sendCached(req, reply, buildRobots(app), 'text/plain; charset=utf-8'),
  );
};

/** Pré-visualização para o painel. */
export const sitemapAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/sitemap/preview',
    {
      schema: {
        tags: ['admin'],
        summary: 'Pré-visualiza o sitemap.xml e o robots.txt com a configuração atual',
        response: {
          200: z.object({
            enabled: z.boolean(),
            sitemapUrl: z.string(),
            robotsUrl: z.string(),
            xml: z.string().nullable(),
            urls: z.number(),
            lastmod: z.string().nullable(),
            robots: z.string(),
          }),
        },
      },
    },
    async () => {
      const base = siteBase(app);
      const sitemap = await buildSitemap(app);
      return {
        enabled: !!sitemap,
        sitemapUrl: `${base}/sitemap.xml`,
        robotsUrl: `${base}/robots.txt`,
        xml: sitemap?.xml ?? null,
        urls: sitemap?.urls ?? 0,
        lastmod: sitemap?.lastmod ?? null,
        robots: buildRobots(app),
      };
    },
  );
};
