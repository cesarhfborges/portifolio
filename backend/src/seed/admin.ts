import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.js';
import { hashPassword } from '../lib/password.js';

/**
 * E-mail do admin inicial: ADMIN_EMAIL, ou "<ADMIN_USERNAME>@<host do PUBLIC_URL>"
 * (no Coolify, ADMIN_USERNAME = SERVICE_USER_ADMIN, gerado automaticamente).
 */
export function resolveAdminEmail(env: Pick<Env, 'ADMIN_EMAIL' | 'ADMIN_USERNAME' | 'PUBLIC_URL'>): string {
  if (env.ADMIN_EMAIL) return env.ADMIN_EMAIL.toLowerCase();
  const user = (env.ADMIN_USERNAME ?? 'admin').toLowerCase();
  return `${user}@${new URL(env.PUBLIC_URL).hostname}`;
}

/**
 * Garante que exista um administrador.
 *  - Nenhum usuário: cria com ADMIN_EMAIL/ADMIN_PASSWORD (a senha nunca é logada).
 *  - ADMIN_RESET_PASSWORD=true: redefine a senha a partir da env, desbloqueia,
 *    desativa nada além disso e revoga todas as sessões (recuperação de acesso).
 *  - Caso contrário não faz nada: trocas de senha feitas no painel prevalecem.
 */
export async function ensureAdmin(prisma: PrismaClient, env: Env, log: FastifyBaseLogger): Promise<void> {
  const email = resolveAdminEmail(env);
  const users = await prisma.user.count();

  if (users === 0) {
    if (!env.ADMIN_PASSWORD) {
      log.error('Nenhum administrador cadastrado e ADMIN_PASSWORD não definido: o painel /admin ficará inacessível.');
      return;
    }
    if (env.ADMIN_PASSWORD.length < env.PASSWORD_MIN_LENGTH) {
      log.warn(`ADMIN_PASSWORD tem menos de ${env.PASSWORD_MIN_LENGTH} caracteres; troque a senha no painel após o primeiro login.`);
    }
    const user = await prisma.user.create({
      data: { email, name: 'Administrador', passwordHash: await hashPassword(env.ADMIN_PASSWORD) },
    });
    await prisma.auditLog.create({
      data: { action: 'CREATE', entity: 'User', entityId: user.id, diff: { after: { email }, source: 'bootstrap' } },
    });
    log.info({ email }, 'Administrador inicial criado (senha = ADMIN_PASSWORD)');
    return;
  }

  if (env.ADMIN_RESET_PASSWORD) {
    if (!env.ADMIN_PASSWORD) {
      log.error('ADMIN_RESET_PASSWORD=true mas ADMIN_PASSWORD está vazio: nada foi alterado.');
      return;
    }
    const user =
      (await prisma.user.findUnique({ where: { email } })) ?? (await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } }));
    if (!user) return;

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(env.ADMIN_PASSWORD), failedLogins: 0, lockedUntil: null },
      }),
      prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
      prisma.auditLog.create({
        data: { userId: user.id, action: 'PASSWORD_CHANGE', entity: 'User', entityId: user.id, diff: { source: 'ADMIN_RESET_PASSWORD' } },
      }),
    ]);
    log.warn({ email: user.email }, 'Senha do administrador redefinida via ADMIN_RESET_PASSWORD e sessões revogadas. Remova a flag e reinicie.');
  }
}
