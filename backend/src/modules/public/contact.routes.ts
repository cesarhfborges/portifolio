import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { env } from '../../config/env.js';
import { errorResponse, okResponse } from '../../lib/schemas.js';

/** POST /api/public/contact — formulário de contato do site (vai para a caixa de entrada do painel). */
export const contactRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/contact',
    {
      config: { rateLimit: 'contact' },
      schema: {
        tags: ['public'],
        summary: 'Envia uma mensagem pelo formulário de contato',
        body: z.object({
          name: z.string().trim().min(2).max(100),
          email: z.email().max(200),
          subject: z.string().trim().max(150).optional(),
          message: z.string().trim().min(10).max(5000),
          locale: z.enum(['pt-BR', 'en']).optional(),
          /** honeypot: campo invisível no formulário — robôs preenchem */
          website: z.string().max(200).optional(),
        }),
        response: { 200: okResponse, 403: errorResponse },
      },
    },
    async (req, reply) => {
      if (!app.settings.get('contact').formEnabled) {
        return reply.code(403).send({ statusCode: 403, error: 'Forbidden', message: 'Formulário de contato desativado' });
      }
      const { website, ...body } = req.body;
      const ipHash = createHash('sha256').update(`${env.ANALYTICS_SALT}:${req.ip}`).digest('hex');
      await app.prisma.contactMessage.create({
        data: {
          ...body,
          subject: body.subject || null,
          locale: body.locale ?? null,
          ipHash,
          userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
          // robô: guarda como spam e responde sucesso (não ensina a contornar)
          status: website ? 'SPAM' : 'NEW',
        },
      });
      return { ok: true as const };
    },
  );
};
