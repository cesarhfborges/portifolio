import fp from 'fastify-plugin';
import type { FastifyError } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { isProduction } from '../config/env.js';

/** Respostas de erro padronizadas; detalhes internos nunca vazam em produção. */
export default fp(
  async (app) => {
    app.setErrorHandler<FastifyError>((error, req, reply) => {
      if (hasZodFastifySchemaValidationErrors(error)) {
        return reply.code(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'Dados inválidos',
          issues: error.validation.map((v) => ({ path: v.instancePath, message: v.message })),
        });
      }

      const statusCode = typeof error.statusCode === 'number' ? error.statusCode : 500;
      if (statusCode >= 500) req.log.error({ err: error }, 'erro interno');

      return reply.code(statusCode).send({
        statusCode,
        error: statusCode >= 500 ? 'Internal Server Error' : error.name,
        message: statusCode >= 500 && isProduction ? 'Erro interno' : error.message,
      });
    });

    app.setNotFoundHandler((req, reply) => {
      reply.code(404).send({ statusCode: 404, error: 'Not Found', message: `Rota ${req.method} ${req.url} não existe` });
    });
  },
  { name: 'errors' },
);
