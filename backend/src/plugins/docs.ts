import fp from 'fastify-plugin';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform, jsonSchemaTransformObject } from 'fastify-type-provider-zod';
import { env } from '../config/env.js';

/**
 * Patch do fetch da página do Swagger: em métodos de escrita envia o X-XSRF-TOKEN
 * lido do cookie, igual ao Angular. Com isso o "Try it out" funciona nas rotas do
 * admin quando há uma sessão aberta no mesmo navegador (cookie same-origin).
 */
const XSRF_PATCH = `(() => {
  const unsafe = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  const original = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const method = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (unsafe.has(method)) {
      const token = document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='));
      if (token) {
        const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
        headers.set('X-XSRF-TOKEN', decodeURIComponent(token.split('=')[1]));
        init = { ...init, headers };
      }
    }
    return original(input, init);
  };
})();`;

/**
 * Documentação OpenAPI gerada a partir dos próprios schemas Zod das rotas.
 * Disponível em /api/docs (UI) e /api/docs/json (spec), em dev e produção;
 * desligável com API_DOCS_ENABLED=false.
 */
export default fp(
  async (app) => {
    if (!env.API_DOCS_ENABLED) return;

    await app.register(swagger, {
      openapi: {
        openapi: '3.1.0',
        info: {
          title: 'Portfolio API',
          version: '1.0.0',
          description: [
            'API do portfólio. As rotas `/api/public/*` são abertas (somente leitura).',
            '',
            'As rotas `/api/admin/*` e as de conta exigem **sessão por cookie** (httpOnly) e, em métodos de escrita,',
            'o header `X-XSRF-TOKEN` com o valor do cookie `XSRF-TOKEN`. Para testar por aqui, faça login',
            'em `/admin` neste mesmo navegador: esta página envia o token automaticamente.',
          ].join('\n'),
        },
        servers: [{ url: env.PUBLIC_URL }],
        tags: [
          { name: 'health', description: 'Saúde do serviço' },
          { name: 'public', description: 'Conteúdo público do site' },
          { name: 'auth', description: 'Login, sessão, 2FA e conta' },
          { name: 'admin', description: 'Gestão do conteúdo (requer sessão)' },
          { name: 'media', description: 'Uploads (requer sessão)' },
        ],
        components: {
          securitySchemes: {
            session: { type: 'apiKey', in: 'cookie', name: env.SESSION_COOKIE_NAME },
            csrf: { type: 'apiKey', in: 'header', name: 'X-XSRF-TOKEN' },
          },
        },
      },
      transform: jsonSchemaTransform,
      transformObject: jsonSchemaTransformObject,
    });

    await app.register(swaggerUi, {
      routePrefix: '/api/docs',
      staticCSP: true,
      // permite o tema inline que o swagger-ui injeta e mantém a página fora de frames de terceiros
      transformStaticCSP: (header) =>
        header.replace("style-src 'self' https:", "style-src 'self' 'unsafe-inline'").replace(' upgrade-insecure-requests;', ''),
      validatorUrl: false,
      uiConfig: { docExpansion: 'list', deepLinking: true, persistAuthorization: false, displayRequestDuration: true },
      theme: { title: 'Portfolio API — docs', js: [{ filename: 'xsrf.js', content: XSRF_PATCH }] },
    });

    // documentação não deve ser indexada
    app.addHook('onSend', async (req, reply) => {
      if (req.url.startsWith('/api/docs')) reply.header('x-robots-tag', 'noindex, nofollow');
    });
  },
  { name: 'docs' },
);
