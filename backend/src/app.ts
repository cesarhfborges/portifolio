import Fastify, { type FastifyServerOptions } from 'fastify';
import sensible from '@fastify/sensible';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { env, isProduction } from './config/env.js';
import prismaPlugin from './plugins/prisma.js';
import securityPlugin from './plugins/security.js';
import errorsPlugin from './plugins/errors.js';
import settingsPlugin from './plugins/settings.js';
import integrationsPlugin from './plugins/integrations.js';
import { integrationsRoutes } from './modules/integrations/integrations.routes.js';
import { brandingAdminRoutes, brandingPublicRoutes } from './modules/branding/branding.routes.js';
import { analyticsAdminRoutes, analyticsPublicRoutes } from './modules/analytics/analytics.routes.js';
import analyticsJobs from './plugins/analytics-jobs.js';
import authPlugin from './plugins/auth.js';
import rateLimitPlugin from './plugins/rate-limit.js';
import docsPlugin from './plugins/docs.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { publicRoutes } from './modules/public/public.routes.js';
import { contactRoutes } from './modules/public/contact.routes.js';
import { sitemapAdminRoutes, sitemapPublicRoutes } from './modules/seo/sitemap.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { usersRoutes } from './modules/admin/users.routes.js';
import { contentRoutes } from './modules/admin/content.routes.js';
import { siteRoutes } from './modules/admin/site.routes.js';
import { mediaRoutes } from './modules/admin/media.routes.js';
import { resumeAdminRoutes, resumePublicRoutes } from './modules/resume/resume.routes.js';

/** Redes privadas: o backend só recebe tráfego do nginx dentro da rede Docker. */
const PRIVATE_NETWORKS = ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

export async function buildApp(opts: FastifyServerOptions = {}) {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: ['req.headers.cookie', 'req.headers.authorization', 'req.headers["x-xsrf-token"]'],
      ...(isProduction ? {} : { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
    },
    trustProxy: env.TRUST_PROXY ? PRIVATE_NETWORKS : false,
    bodyLimit: 1024 * 1024, // JSON; uploads usam multipart com limite próprio (UPLOAD_MAX_FILE_SIZE_MB)
    ...opts,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(sensible);
  await app.register(errorsPlugin);
  await app.register(securityPlugin);
  await app.register(prismaPlugin);
  await app.register(settingsPlugin);
  await app.register(integrationsPlugin);
  await app.register(authPlugin);
  await app.register(rateLimitPlugin);
  await app.register(analyticsJobs);
  await app.register(docsPlugin); // antes das rotas, para documentá-las

  await app.register(
    async (api) => {
      await api.register(healthRoutes);

      await api.register(
        async (pub) => {
          await pub.register(publicRoutes);
          await pub.register(contactRoutes);
          await pub.register(sitemapPublicRoutes);
          await pub.register(brandingPublicRoutes);
          await pub.register(analyticsPublicRoutes);
          await pub.register(resumePublicRoutes);
        },
        { prefix: '/public' },
      );

      await api.register(authRoutes, { prefix: '/auth' });

      // tudo em /api/admin exige sessão + CSRF
      await api.register(
        async (admin) => {
          admin.addHook('preHandler', app.requireAuth);
          await admin.register(usersRoutes, { prefix: '/users' });
          await admin.register(contentRoutes);
          await admin.register(siteRoutes);
          await admin.register(sitemapAdminRoutes);
          await admin.register(mediaRoutes, { prefix: '/media' });
          await admin.register(integrationsRoutes, { prefix: '/integrations' });
          await admin.register(brandingAdminRoutes);
          await admin.register(analyticsAdminRoutes);
          await admin.register(resumeAdminRoutes);
        },
        { prefix: '/admin' },
      );
    },
    { prefix: '/api' },
  );

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
