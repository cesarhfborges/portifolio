import { createHash } from 'node:crypto';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { isBot, parseUserAgent } from '../../lib/user-agent.js';
import { analyticsReport, localToday } from './analytics.service.js';

const publicHost = new URL(env.PUBLIC_URL).hostname.replace(/^www\./, '');

/** "https://www.google.com/search?q=" → "google.com"; mesmo site ou inválido → null. */
function referrerHost(referrer: string | undefined, path: string): string | null {
  const utm = new URLSearchParams(path.split('?')[1] ?? '').get('utm_source');
  if (utm) return utm.toLowerCase().slice(0, 60);
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    if (!host || host === publicHost || host === 'localhost') return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

const eventBody = z.object({
  type: z.enum(['PAGEVIEW', 'SECTION_VIEW', 'CLICK']),
  path: z.string().max(500).startsWith('/'),
  target: z
    .string()
    .max(60)
    .regex(/^[\w:.-]+$/)
    .optional(),
  referrer: z.string().max(1000).optional(),
  locale: z.string().max(10).optional(),
});

/** POST /api/public/events — coleta do site (sem cookies; resposta sempre 204). */
export const analyticsPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/events',
    {
      schema: {
        tags: ['public'],
        summary: 'Registra um evento de analytics (visualização, seção vista, clique)',
        description:
          'Sem cookies. Ignorado (204 sem gravar) com analytics desligado, Do Not Track/GPC (se configurado), robôs e para quem está logado no painel.',
        body: eventBody,
        response: { 204: z.null() },
      },
    },
    async (req, reply) => {
      const settings = app.settings.get('analytics');
      const ua = req.headers['user-agent'];
      const dnt = req.headers['dnt'] === '1' || req.headers['sec-gpc'] === '1';
      if (!settings.enabled || (settings.respectDoNotTrack && dnt) || isBot(ua) || (await app.sessions.current(req))) {
        return reply.code(204).send(null);
      }
      const { browser, os, device } = parseUserAgent(ua!);
      const country = String(req.headers['cf-ipcountry'] ?? '').toUpperCase();
      const body = req.body;
      await app.prisma.analyticsEvent.create({
        data: {
          type: body.type,
          path: body.path.split('?')[0]!.slice(0, 300) || '/',
          target: body.target ?? null,
          referrerHost: body.type === 'PAGEVIEW' ? referrerHost(body.referrer, body.path) : null,
          locale: body.locale === 'en' ? 'en' : body.locale ? 'pt-BR' : null,
          device,
          browser,
          os,
          country: /^[A-Z]{2}$/.test(country) && !['XX', 'T1'].includes(country) ? country : null,
          // visitante único do dia, sem cookie: o hash muda todo dia e não é reversível
          visitorHash: createHash('sha256').update(`${env.ANALYTICS_SALT}:${localToday()}:${req.ip}:${ua}`).digest('hex'),
        },
      });
      return reply.code(204).send(null);
    },
  );
};

const count = z.object({ key: z.string(), count: z.number() });
const totals = z.object({ pageviews: z.number(), visitors: z.number(), pagesPerVisit: z.number(), clicks: z.number(), sectionViews: z.number(), messages: z.number() });

/** GET /api/admin/analytics?days= — relatório para o painel. */
export const analyticsAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/analytics',
    {
      schema: {
        tags: ['admin'],
        summary: 'Relatório de acessos do período (com comparação ao período anterior)',
        querystring: z.object({ days: z.coerce.number().int().min(1).max(730).default(30) }),
        response: {
          200: z.object({
            range: z.object({ from: z.string(), to: z.string(), days: z.number() }),
            totals,
            previous: totals,
            series: z.array(z.object({ date: z.string(), pageviews: z.number(), visitors: z.number(), clicks: z.number() })),
            hours: z.array(z.number()),
            sections: z.array(count),
            clicks: z.array(count),
            referrers: z.array(count),
            paths: z.array(count),
            devices: z.array(count),
            browsers: z.array(count),
            os: z.array(count),
            countries: z.array(count),
            locales: z.array(count),
            live: z.object({ visitors: z.number(), pageviews30m: z.number() }),
            settings: z.object({ enabled: z.boolean(), retentionDays: z.number(), respectDoNotTrack: z.boolean() }),
          }),
        },
      },
    },
    async (req) => analyticsReport(app, req.query.days),
  );
};
