import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { audit } from '../../lib/audit.js';
import { localizedText, LOCALES } from '../../lib/localized.js';
import { fromDay, isoDay, okResponse, orderBody, toDay } from '../../lib/schemas.js';
import { GENERIC_SETTING_KEYS, SETTINGS_SCHEMAS, type SettingKey } from '../settings/settings.schemas.js';

const tags = ['admin'];

// ---------------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------------
const codeCard = z.object({
  groups: z
    .array(
      z.object({
        key: z.string().trim().regex(/^[A-Za-z_$][\w$]*$/, 'Use um identificador válido (ex.: frameworks)'),
        lines: z.array(z.array(z.string().trim().min(1).max(60)).max(20)).min(1).max(10),
      }),
    )
    .max(12),
  traits: z.array(z.string().trim().regex(/^[A-Za-z_$][\w$]*$/)).max(12),
});

const profileInput = z.object({
  name: z.string().trim().min(1).max(100),
  avatarUrl: z.string().trim().max(500).nullable(),
  birthDate: isoDay.nullable(),
  email: z.email(),
  phone: z.string().trim().max(40).nullable(),
  location: localizedText,
  resumeUrl: localizedText.nullable(),
  hireable: z.boolean(),
  codeCard,
  /** currículo em PDF */
  fullName: z.string().trim().max(150).nullable(),
  /** foto do currículo (vazio = foto do perfil) */
  resumePhotoUrl: z.string().trim().max(500).nullable(),
  gender: localizedText.nullable(),
  resumeSummary: localizedText.nullable(),
  resumeExtra: localizedText.nullable(),
});
const profileOutput = profileInput.extend({ updatedAt: z.iso.datetime() });

function profileDto(p: Prisma.ProfileGetPayload<object>) {
  return {
    name: p.name,
    avatarUrl: p.avatarUrl,
    birthDate: p.birthDate ? toDay(p.birthDate) : null,
    email: p.email,
    phone: p.phone,
    location: p.location as z.infer<typeof localizedText>,
    resumeUrl: (p.resumeUrl ?? null) as z.infer<typeof localizedText> | null,
    hireable: p.hireable,
    codeCard: p.codeCard as z.infer<typeof codeCard>,
    fullName: p.fullName,
    resumePhotoUrl: p.resumePhotoUrl,
    gender: (p.gender ?? null) as z.infer<typeof localizedText> | null,
    resumeSummary: (p.resumeSummary ?? null) as z.infer<typeof localizedText> | null,
    resumeExtra: (p.resumeExtra ?? null) as z.infer<typeof localizedText> | null,
    updatedAt: p.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Seções
// ---------------------------------------------------------------------------
const sectionOutput = z.object({
  key: z.string(),
  fileKey: z.string(),
  labelKey: z.string(),
  badge: z.string(),
  color: z.string(),
  language: z.string(),
  order: z.number(),
  visible: z.boolean(),
});
const sectionInput = z
  .object({
    fileKey: z.string().trim().min(1).max(100),
    labelKey: z.string().trim().min(1).max(100),
    badge: z.string().trim().min(1).max(4),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    language: z.string().trim().min(1).max(40),
    visible: z.boolean(),
  })
  .partial();

// ---------------------------------------------------------------------------
// Textos da interface
// ---------------------------------------------------------------------------
const uiKey = z.string().trim().min(1).max(150).regex(/^[\w-]+(\.[\w-]+)*$/, 'Use chaves no formato app.secao.item');
const uiStringOutput = z.object({ key: z.string(), values: z.record(z.string(), z.string()), updatedAt: z.iso.datetime() });

// ---------------------------------------------------------------------------
// Mensagens / auditoria
// ---------------------------------------------------------------------------
const messageStatus = z.enum(['NEW', 'READ', 'ARCHIVED', 'SPAM']);
const messageOutput = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  subject: z.string().nullable(),
  message: z.string(),
  locale: z.string().nullable(),
  status: messageStatus,
  createdAt: z.iso.datetime(),
  readAt: z.iso.datetime().nullable(),
});
const page = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });

const auditOutput = z.object({
  id: z.uuid(),
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  diff: z.unknown(),
  ip: z.string().nullable(),
  user: z.object({ id: z.uuid(), name: z.string(), email: z.string() }).nullable(),
  createdAt: z.iso.datetime(),
});

const rateLimitEntry = z.object({
  bucket: z.string(),
  ip: z.string(),
  count: z.number(),
  max: z.number(),
  rejected: z.number(),
  resetAt: z.iso.datetime(),
  blocked: z.boolean(),
});

export const siteRoutes: FastifyPluginAsyncZod = async (app) => {
  // ---- perfil --------------------------------------------------------------
  app.get('/profile', { schema: { tags, summary: 'Perfil', response: { 200: profileOutput } } }, async () =>
    profileDto(await app.prisma.profile.findUniqueOrThrow({ where: { id: 1 } })),
  );

  app.put('/profile', { schema: { tags, summary: 'Atualiza o perfil', body: profileInput, response: { 200: profileOutput } } }, async (req) => {
    const b = req.body;
    const data = {
      name: b.name,
      avatarUrl: b.avatarUrl || null,
      birthDate: b.birthDate ? fromDay(b.birthDate) : null,
      email: b.email,
      phone: b.phone || null,
      location: b.location,
      resumeUrl: b.resumeUrl ?? Prisma.DbNull,
      hireable: b.hireable,
      codeCard: b.codeCard,
      fullName: b.fullName || null,
      resumePhotoUrl: b.resumePhotoUrl || null,
      gender: b.gender?.['pt-BR'] ? b.gender : Prisma.DbNull,
      resumeSummary: b.resumeSummary?.['pt-BR'] ? b.resumeSummary : Prisma.DbNull,
      resumeExtra: b.resumeExtra?.['pt-BR'] ? b.resumeExtra : Prisma.DbNull,
    };
    const before = await app.prisma.profile.findUnique({ where: { id: 1 } });
    const row = await app.prisma.profile.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    await audit(req, { action: 'UPDATE', entity: 'Profile', entityId: '1', diff: { before: before ? profileDto(before) : null, after: b } });
    return profileDto(row);
  });

  // ---- seções --------------------------------------------------------------
  app.get('/sections', { schema: { tags, summary: 'Seções do site (abas/ordem/visibilidade)', response: { 200: z.array(sectionOutput) } } }, async () =>
    app.prisma.section.findMany({ orderBy: { order: 'asc' } }),
  );

  app.put('/sections/order', { schema: { tags, summary: 'Reordena as seções', body: orderBody, response: { 200: okResponse } } }, async (req) => {
    await app.prisma.$transaction(req.body.ids.map((key, order) => app.prisma.section.update({ where: { key }, data: { order } })));
    await audit(req, { action: 'REORDER', entity: 'Section', diff: { ids: req.body.ids } });
    return { ok: true as const };
  });

  app.put(
    '/sections/:key',
    { schema: { tags, summary: 'Edita uma seção', params: z.object({ key: z.string() }), body: sectionInput, response: { 200: sectionOutput } } },
    async (req) => {
      const before = await app.prisma.section.findUniqueOrThrow({ where: { key: req.params.key } });
      const row = await app.prisma.section.update({ where: { key: req.params.key }, data: req.body });
      await audit(req, { action: 'UPDATE', entity: 'Section', entityId: row.key, diff: { before, after: req.body } });
      return row;
    },
  );

  // ---- textos da interface ---------------------------------------------------
  app.get(
    '/ui-strings',
    { schema: { tags, summary: 'Textos da interface (uma linha por chave, valores por idioma)', response: { 200: z.array(uiStringOutput) } } },
    async () => {
      const rows = await app.prisma.uiString.findMany({ orderBy: [{ key: 'asc' }, { localeCode: 'asc' }] });
      const byKey = new Map<string, { key: string; values: Record<string, string>; updatedAt: Date }>();
      for (const r of rows) {
        const cur = byKey.get(r.key) ?? { key: r.key, values: {}, updatedAt: r.updatedAt };
        cur.values[r.localeCode] = r.value;
        if (r.updatedAt > cur.updatedAt) cur.updatedAt = r.updatedAt;
        byKey.set(r.key, cur);
      }
      return [...byKey.values()].map((v) => ({ ...v, updatedAt: v.updatedAt.toISOString() }));
    },
  );

  app.put(
    '/ui-strings',
    {
      schema: {
        tags,
        summary: 'Cria/edita um texto (valor vazio remove o idioma)',
        body: z.object({ key: uiKey, values: z.object({ 'pt-BR': z.string().max(5000), en: z.string().max(5000).optional() }) }),
        response: { 200: okResponse },
      },
    },
    async (req) => {
      const { key, values } = req.body;
      const ops = LOCALES.map((code) => {
        const value = values[code];
        return value === undefined || value === ''
          ? app.prisma.uiString.deleteMany({ where: { key, localeCode: code } })
          : app.prisma.uiString.upsert({
              where: { key_localeCode: { key, localeCode: code } },
              create: { key, localeCode: code, value },
              update: { value },
            });
      });
      await app.prisma.$transaction(ops);
      await audit(req, { action: 'UPDATE', entity: 'UiString', entityId: key, diff: { after: values } });
      return { ok: true as const };
    },
  );

  app.delete(
    '/ui-strings',
    { schema: { tags, summary: 'Remove um texto (todos os idiomas)', querystring: z.object({ key: uiKey }), response: { 200: okResponse } } },
    async (req) => {
      await app.prisma.uiString.deleteMany({ where: { key: req.query.key } });
      await audit(req, { action: 'DELETE', entity: 'UiString', entityId: req.query.key });
      return { ok: true as const };
    },
  );

  // ---- configurações -----------------------------------------------------------
  app.get(
    '/settings',
    { schema: { tags, summary: 'Todas as configurações (com padrões aplicados)', response: { 200: z.object(SETTINGS_SCHEMAS) } } },
    async () => app.settings.all(),
  );

  app.put(
    '/settings/:key',
    {
      schema: {
        tags,
        summary: 'Salva uma configuração (seo, theme, features, contact, analytics, security)',
        params: z.object({ key: z.enum(GENERIC_SETTING_KEYS as [SettingKey, ...SettingKey[]]) }),
        body: z.record(z.string(), z.unknown()),
        response: { 200: z.unknown() },
      },
    },
    async (req) => {
      const key = req.params.key;
      const before = app.settings.get(key);
      const after = await app.settings.set(key, req.body);
      await audit(req, { action: 'UPDATE', entity: 'SiteSetting', entityId: key, diff: { before, after } });
      return after;
    },
  );

  // ---- rate limit (estado em memória) ------------------------------------------
  app.get(
    '/security/rate-limit',
    { schema: { tags, summary: 'Contadores ativos do rate limit (IPs bloqueados primeiro)', response: { 200: z.array(rateLimitEntry) } } },
    async () => app.rateLimiter.snapshot(),
  );

  app.delete(
    '/security/rate-limit',
    {
      schema: {
        tags,
        summary: 'Zera contadores (todos ou de um IP) — desbloqueia na hora',
        querystring: z.object({ ip: z.string().max(60).optional() }),
        response: { 200: z.object({ cleared: z.number() }) },
      },
    },
    async (req) => {
      const cleared = app.rateLimiter.clear(req.query.ip);
      await audit(req, { action: 'UPDATE', entity: 'RateLimit', entityId: req.query.ip ?? null, diff: { cleared } });
      return { cleared };
    },
  );

  // ---- mensagens -------------------------------------------------------------
  app.get(
    '/messages',
    {
      schema: {
        tags,
        summary: 'Caixa de entrada do formulário de contato',
        querystring: page.extend({ status: messageStatus.optional() }),
        response: { 200: z.object({ items: z.array(messageOutput), total: z.number(), unread: z.number() }) },
      },
    },
    async (req) => {
      const where = req.query.status ? { status: req.query.status } : { status: { not: 'SPAM' as const } };
      const [items, total, unread] = await Promise.all([
        app.prisma.contactMessage.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (req.query.page - 1) * req.query.pageSize,
          take: req.query.pageSize,
        }),
        app.prisma.contactMessage.count({ where }),
        app.prisma.contactMessage.count({ where: { status: 'NEW' } }),
      ]);
      return {
        items: items.map((m) => ({ ...m, createdAt: m.createdAt.toISOString(), readAt: m.readAt?.toISOString() ?? null })),
        total,
        unread,
      };
    },
  );

  app.patch(
    '/messages/:id',
    {
      schema: { tags, summary: 'Muda o status de uma mensagem', params: z.object({ id: z.uuid() }), body: z.object({ status: messageStatus }), response: { 200: messageOutput } },
    },
    async (req) => {
      const m = await app.prisma.contactMessage.update({
        where: { id: req.params.id },
        data: { status: req.body.status, ...(req.body.status === 'READ' ? { readAt: new Date() } : {}) },
      });
      await audit(req, { action: 'UPDATE', entity: 'ContactMessage', entityId: m.id, diff: { status: m.status } });
      return { ...m, createdAt: m.createdAt.toISOString(), readAt: m.readAt?.toISOString() ?? null };
    },
  );

  app.delete(
    '/messages/:id',
    { schema: { tags, summary: 'Exclui uma mensagem', params: z.object({ id: z.uuid() }), response: { 200: okResponse } } },
    async (req) => {
      await app.prisma.contactMessage.delete({ where: { id: req.params.id } });
      await audit(req, { action: 'DELETE', entity: 'ContactMessage', entityId: req.params.id });
      return { ok: true as const };
    },
  );

  // ---- auditoria ---------------------------------------------------------------
  app.get(
    '/audit',
    {
      schema: {
        tags,
        summary: 'Log de auditoria',
        querystring: page.extend({
          entity: z.string().max(40).optional(),
          action: z.string().max(40).optional(),
          /** só o que este usuário fez */
          userId: z.uuid().optional(),
        }),
        response: { 200: z.object({ items: z.array(auditOutput), total: z.number() }) },
      },
    },
    async (req) => {
      const where: Prisma.AuditLogWhereInput = {
        ...(req.query.entity ? { entity: req.query.entity } : {}),
        ...(req.query.action ? { action: req.query.action as Prisma.AuditLogWhereInput['action'] } : {}),
        ...(req.query.userId ? { userId: req.query.userId } : {}),
      };
      const [items, total] = await Promise.all([
        app.prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (req.query.page - 1) * req.query.pageSize,
          take: req.query.pageSize,
          include: { user: { select: { id: true, name: true, email: true } } },
        }),
        app.prisma.auditLog.count({ where }),
      ]);
      return { items: items.map((a) => ({ ...a, diff: a.diff ?? null, createdAt: a.createdAt.toISOString() })), total };
    },
  );

  // ---- dashboard -------------------------------------------------------------
  app.get(
    '/dashboard',
    {
      schema: {
        tags,
        summary: 'Resumo para a tela inicial do painel',
        response: {
          200: z.object({
            counts: z.record(z.string(), z.number()),
            unreadMessages: z.number(),
            blockedIps: z.number(),
            recentActivity: z.array(auditOutput),
          }),
        },
      },
    },
    async () => {
      const p = app.prisma;
      const [experiences, educations, skills, projects, socialLinks, uiStrings, media, users, unreadMessages, recent] = await Promise.all([
        p.experience.count(),
        p.education.count(),
        p.skill.count(),
        p.project.count(),
        p.socialLink.count(),
        p.uiString.count(),
        p.media.count(),
        p.user.count(),
        p.contactMessage.count({ where: { status: 'NEW' } }),
        p.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { user: { select: { id: true, name: true, email: true } } } }),
      ]);
      return {
        counts: { experiences, educations, skills, projects, socialLinks, uiStrings, media, users },
        unreadMessages,
        blockedIps: new Set(app.rateLimiter.snapshot().filter((e) => e.blocked).map((e) => e.ip)).size,
        recentActivity: recent.map((a) => ({ ...a, diff: a.diff ?? null, createdAt: a.createdAt.toISOString() })),
      };
    },
  );
};
