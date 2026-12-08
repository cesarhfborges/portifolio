import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { LOCALES, pick, type LocaleCode } from '../../lib/localized.js';
import { resumeSettings } from '../settings/settings.schemas.js';
import { contentDisposition, getResumePdf } from './resume.service.js';

const params = z.object({ locale: z.enum(LOCALES) });

/** Configuração salva mais a data em que foi salva (entra na data do rodapé). */
async function savedSettings(app: Parameters<FastifyPluginAsyncZod>[0]) {
  const row = await app.prisma.siteSetting.findUnique({ where: { key: 'resume' }, select: { updatedAt: true } });
  return { settings: app.settings.get('resume'), updatedAt: row?.updatedAt ?? null };
}

/** GET /api/public/resume/:locale — currículo gerado a partir do conteúdo atual. */
export const resumePublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/resume/:locale',
    {
      config: { rateLimit: 'resume' },
      schema: {
        tags: ['public'],
        summary: 'Currículo em PDF (gerado na hora a partir do conteúdo)',
        description:
          'Com `mode = external` (painel → Currículo) responde 302 para o link cadastrado no perfil. ' +
          '`?inline=1` abre no navegador em vez de baixar. ETag forte: sem mudança no conteúdo responde 304.',
        params,
        querystring: z.object({ inline: z.enum(['0', '1']).optional() }),
        produces: ['application/pdf'],
      },
    },
    async (req, reply) => {
      const locale: LocaleCode = req.params.locale;

      // mesmo comportamento do site: em manutenção só quem tem sessão no painel
      if (app.settings.get('features').maintenanceMode && !(await app.sessions.current(req))) {
        return reply.code(503).header('Retry-After', '3600').header('Cache-Control', 'no-store').send({
          statusCode: 503, error: 'Service Unavailable', message: 'Site em manutenção',
        });
      }

      const { settings, updatedAt } = await savedSettings(app);
      if (settings.mode === 'external') {
        const profile = await app.prisma.profile.findUnique({ where: { id: 1 }, select: { resumeUrl: true } });
        const url = pick(profile?.resumeUrl as Record<LocaleCode, string> | null, locale);
        if (url) return reply.header('Cache-Control', 'no-cache').redirect(url, 302);
      }

      const pdf = await getResumePdf(app.prisma, locale, settings, { settingsUpdatedAt: updatedAt });
      if (!pdf) return reply.serviceUnavailable('Conteúdo ainda não configurado');

      reply
        .header('ETag', pdf.etag)
        .header('Cache-Control', 'no-cache')
        .header('Vary', 'Cookie')
        .header('Content-Disposition', contentDisposition(pdf.fileName, req.query.inline === '1'))
        // o PDF pode ser aberto direto no navegador (o padrão da API é bloquear tudo)
        .header('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'")
        .header('Cross-Origin-Resource-Policy', 'same-site');
      if (req.headers['if-none-match'] === pdf.etag) return reply.code(304).send();
      return reply.type('application/pdf').send(pdf.buffer);
    },
  );
};

/** POST /api/admin/resume/preview — pré-visualização no painel com configurações ainda não salvas. */
export const resumeAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/resume/preview',
    {
      schema: {
        tags: ['admin'],
        summary: 'Pré-visualiza o currículo (PDF) com a configuração enviada, sem salvar',
        body: z.object({ locale: z.enum(LOCALES), settings: resumeSettings.optional() }),
        produces: ['application/pdf'],
      },
    },
    async (req, reply) => {
      const saved = await savedSettings(app);
      const pdf = await getResumePdf(app.prisma, req.body.locale, req.body.settings ?? saved.settings, {
        settingsUpdatedAt: saved.updatedAt,
        useCache: false,
      });
      if (!pdf) return reply.serviceUnavailable('Conteúdo ainda não configurado');
      return reply
        .header('Cache-Control', 'no-store')
        .header('Content-Disposition', contentDisposition(pdf.fileName, true))
        .header('X-File-Name', encodeURIComponent(`${pdf.fileName}.pdf`))
        .type('application/pdf')
        .send(pdf.buffer);
    },
  );
};
