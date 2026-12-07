import type { FastifyRequest } from 'fastify';
import type { AuditAction, Prisma } from '../generated/prisma/client.js';

const SECRET_KEYS = /password|hash|token|secret/i;

/** Remove campos sensíveis e limita o tamanho do diff salvo. */
function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object') {
    return typeof value === 'string' && value.length > 500 ? value.slice(0, 500) + '…' : value;
  }
  if (depth > 4) return '[…]';
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitize(v, depth + 1));
  if (value instanceof Date) return value.toISOString();
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, SECRET_KEYS.test(k) ? '[omitido]' : sanitize(v, depth + 1)]),
  );
}

export interface AuditInput {
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  diff?: unknown;
  /** usuário explícito (ex.: login, antes de existir sessão) */
  userId?: string | null;
}

/** Registra uma ação no log de auditoria. Nunca derruba a requisição. */
export async function audit(req: FastifyRequest, input: AuditInput): Promise<void> {
  try {
    await req.server.prisma.auditLog.create({
      data: {
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        userId: input.userId !== undefined ? input.userId : (req.auth?.user.id ?? null),
        diff: input.diff === undefined ? undefined : (sanitize(input.diff) as Prisma.InputJsonValue),
        ip: req.ip,
      },
    });
  } catch (err) {
    req.log.error({ err }, 'falha ao gravar auditoria');
  }
}
