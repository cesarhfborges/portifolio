import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Envia JSON com ETag forte e `Cache-Control: no-cache`: o navegador/proxy sempre
 * revalida (edições do admin aparecem na hora), mas recebe 304 sem corpo quando
 * nada mudou.
 */
export function sendCached(
  req: FastifyRequest,
  reply: FastifyReply,
  payload: unknown,
  /** para texto puro (ex.: XML): o payload já é a string final */
  contentType = 'application/json; charset=utf-8',
  /** false = mantém os headers de cache/Vary já definidos pela rota */
  setCacheHeaders = true,
) {
  const body = typeof payload === 'string' && !contentType.startsWith('application/json') ? payload : JSON.stringify(payload);
  const etag = `"${createHash('sha1').update(body).digest('base64url')}"`;

  reply.header('ETag', etag);
  if (setCacheHeaders) reply.header('Cache-Control', 'no-cache').header('Vary', 'Accept-Encoding');

  if (req.headers['if-none-match'] === etag) {
    return reply.code(304).send();
  }
  return reply.type(contentType).send(body);
}
