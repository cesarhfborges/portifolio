import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { DEFAULT_LOCALE, LOCALES } from '../../lib/localized.js';
import { sendCached } from '../../lib/http-cache.js';
import { getPublicContent, getSeo, getUiStrings } from './public.service.js';

const localeParam = z.enum(LOCALES);

/** Rotas públicas (somente leitura) consumidas pelo site. */
export const publicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/bootstrap', { schema: { tags: ['public'], summary: 'Todo o conteúdo visível do site' } }, async (req, reply) => {
    const content = await getPublicContent(app.prisma);
    if (!content.profile) return reply.serviceUnavailable('Conteúdo ainda não configurado');
    return sendCached(req, reply, content);
  });

  app.get('/i18n/:locale', { schema: { tags: ['public'], summary: 'Textos da interface por idioma', params: z.object({ locale: localeParam }) } }, async (req, reply) => {
    return sendCached(req, reply, await getUiStrings(app.prisma, req.params.locale));
  });

  app.get(
    '/seo',
    { schema: { querystring: z.object({ locale: localeParam.catch(DEFAULT_LOCALE).default(DEFAULT_LOCALE) }) } },
    async (req, reply) => sendCached(req, reply, await getSeo(app.prisma, req.query.locale)),
  );
};
