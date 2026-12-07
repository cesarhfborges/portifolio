import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { DEFAULT_LOCALE, LOCALES } from '../../lib/localized.js';
import { sendCached } from '../../lib/http-cache.js';
import { TURNSTILE_ACTIONS } from '../integrations/integrations.schemas.js';
import { turnstilePublic } from '../integrations/integrations.routes.js';
import { publicBranding, publicBrandingSchema } from '../branding/branding.routes.js';
import { getPublicContent, getSeo, getUiStrings } from './public.service.js';

const localeParam = z.enum(LOCALES);

/** Rotas públicas (somente leitura) consumidas pelo site. */
/** Tempo sugerido aos buscadores para voltar durante a manutenção (segundos). */
const MAINTENANCE_RETRY_AFTER = 3600;

export const publicRoutes: FastifyPluginAsyncZod = async (app) => {
  /** Estado da manutenção para esta requisição: quem tem sessão no painel vê o site (prévia). */
  async function maintenanceFor(req: FastifyRequest) {
    const features = app.settings.get('features');
    if (!features.maintenanceMode) return { active: false, preview: false, message: features.maintenanceMessage };
    const session = await app.sessions.current(req);
    return { active: true, preview: !!session, message: features.maintenanceMessage };
  }

  app.get(
    '/bootstrap',
    {
      schema: {
        tags: ['public'],
        summary: 'Todo o conteúdo visível do site',
        description:
          'Com o modo manutenção ligado, responde 503 com `maintenance` (mensagem pt/en) para visitantes; quem está logado no painel recebe o conteúdo normal com `maintenance.preview = true`.',
      },
    },
    async (req, reply) => {
      const maintenance = await maintenanceFor(req);
      // a resposta depende da sessão: nada de cache compartilhado (Cloudflare/proxies)
      reply.header('Vary', 'Cookie, Accept-Encoding');
      if (maintenance.active && !maintenance.preview) {
        return reply
          .code(503)
          .header('Retry-After', String(MAINTENANCE_RETRY_AFTER))
          .header('Cache-Control', 'no-store')
          .send({ statusCode: 503, error: 'Service Unavailable', message: 'Site em manutenção', maintenance });
      }
      const content = await getPublicContent(app.prisma);
      if (!content.profile) return reply.serviceUnavailable('Conteúdo ainda não configurado');
      reply.header('Cache-Control', 'private, no-cache');
      const turnstile = app.integrations.turnstileRequired('contact')
        ? { siteKey: app.integrations.turnstile().siteKey, action: TURNSTILE_ACTIONS.contact }
        : null;
      const branding = publicBranding(app);
      return sendCached(req, reply, { ...content, settings: { ...content.settings, turnstile, branding }, maintenance }, undefined, false);
    },
  );

  app.get(
    '/site',
    {
      schema: {
        tags: ['public'],
        summary: 'Configuração pública para o painel antes do login (identidade e Turnstile do login)',
        response: {
          200: z.object({
            branding: publicBrandingSchema.extend({
              admin: z.object({
                loginBackgroundUrl: z.string().nullable(),
                loginTitle: z.string(),
                loginSubtitle: z.string(),
                footerText: z.string(),
              }),
            }),
            turnstile: z.object({ login: turnstilePublic }),
          }),
        },
      },
    },
    async (_req, reply) => {
      reply.header('Cache-Control', 'no-cache');
      const t = app.integrations.turnstile();
      const admin = app.settings.get('branding').admin;
      return {
        branding: { ...publicBranding(app), admin: { ...admin, loginBackgroundUrl: admin.loginBackgroundUrl || null } },
        turnstile: { login: app.integrations.turnstileRequired('login') ? { siteKey: t.siteKey, action: TURNSTILE_ACTIONS.login } : null },
      };
    },
  );

  app.get(
    '/maintenance',
    { schema: { tags: ['public'], summary: 'Modo manutenção está ativo para esta requisição?' } },
    async (req, reply) => {
      reply.header('Cache-Control', 'no-store').header('Vary', 'Cookie');
      return maintenanceFor(req);
    },
  );

  app.get('/i18n/:locale', { schema: { tags: ['public'], summary: 'Textos da interface por idioma', params: z.object({ locale: localeParam }) } }, async (req, reply) => {
    return sendCached(req, reply, await getUiStrings(app.prisma, req.params.locale));
  });

  app.get(
    '/seo',
    { schema: { querystring: z.object({ locale: localeParam.catch(DEFAULT_LOCALE).default(DEFAULT_LOCALE) }) } },
    async (req, reply) => {
      const b = app.settings.get('branding');
      // o servidor do site usa themeColor/iconsVersion para as tags de ícone e cor no <head>
      return sendCached(req, reply, { ...(await getSeo(app.prisma, req.query.locale)), themeColor: b.themeColor, iconsVersion: b.iconsVersion });
    },
  );
};
