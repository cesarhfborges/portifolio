import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import multipart from '@fastify/multipart';
import { z } from 'zod';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { imageSize } from 'image-size';
import { env } from '../../config/env.js';
import { audit } from '../../lib/audit.js';
import { errorResponse, okResponse, uuidParams } from '../../lib/schemas.js';
import { Prisma } from '../../generated/prisma/client.js';

const UPLOAD_ROOT = resolve(env.UPLOAD_DIR);
const PUBLIC_PREFIX = env.UPLOAD_PUBLIC_PATH.replace(/\/$/, '');
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
};

/** SVG com script/handlers/objetos embutidos é recusado (além do CSP sandbox do nginx em /uploads). */
const SVG_DANGEROUS = /<script|<foreignObject|<iframe|<embed|<object|\son[a-z]+\s*=|javascript:|data:text\/html/i;

const mediaOutput = z.object({
  id: z.uuid(),
  url: z.string(),
  originalName: z.string(),
  mime: z.string(),
  size: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  alt: z.string().nullable(),
  /** onde a URL está em uso (ex.: "Projeto: Meu App") */
  usedIn: z.array(z.string()),
  createdAt: z.iso.datetime(),
});

type MediaRow = Prisma.MediaGetPayload<object>;
const urlOf = (m: Pick<MediaRow, 'storageKey'>) => `${PUBLIC_PREFIX}/${m.storageKey}`;

function detectSvg(buf: Buffer): boolean {
  const head = buf.subarray(0, 2048).toString('utf8').trimStart();
  return /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head);
}

export const mediaRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, {
    limits: { fileSize: env.UPLOAD_MAX_FILE_SIZE_MB * 1024 * 1024, files: 1, fields: 5, fieldSize: 1000 },
  });

  /** Mapa URL → lugares que a usam (perfil, experiências, skills, projetos, formação, SEO). */
  async function usageMap(): Promise<Map<string, string[]>> {
    const p = app.prisma;
    const [profile, experiences, skills, projects, educations] = await Promise.all([
      p.profile.findUnique({ where: { id: 1 } }),
      p.experience.findMany({ select: { company: true, logoUrl: true } }),
      p.skill.findMany({ select: { name: true, iconUrl: true } }),
      p.project.findMany({ select: { slug: true, coverUrl: true } }),
      p.education.findMany({ select: { institution: true, period: true, certificateUrl: true } }),
    ]);
    const map = new Map<string, string[]>();
    const add = (url: string | null | undefined, label: string) => {
      if (!url) return;
      map.set(url, [...(map.get(url) ?? []), label]);
    };
    add(profile?.avatarUrl, 'Perfil: foto');
    add(profile?.resumePhotoUrl, 'Perfil: foto do currículo');
    for (const v of Object.values((profile?.resumeUrl ?? {}) as Record<string, string>)) add(v, 'Perfil: currículo');
    experiences.forEach((e) => add(e.logoUrl, `Experiência: ${e.company}`));
    skills.forEach((s) => add(s.iconUrl, `Skill: ${s.name}`));
    projects.forEach((pr) => add(pr.coverUrl, `Projeto: ${pr.slug}`));
    educations.forEach((ed) => add(ed.certificateUrl, `Formação: ${ed.institution} (${ed.period})`));
    add(app.settings.get('seo').image, 'SEO: imagem de compartilhamento');
    return map;
  }

  const toDto = (m: MediaRow, usage: Map<string, string[]>) => {
    const url = urlOf(m);
    const alt = m.alt as { 'pt-BR'?: string } | null;
    return {
      id: m.id,
      url,
      originalName: m.originalName,
      mime: m.mime,
      size: m.size,
      width: m.width,
      height: m.height,
      alt: alt?.['pt-BR'] ?? null,
      usedIn: usage.get(url) ?? [],
      createdAt: m.createdAt.toISOString(),
    };
  };

  app.get(
    '',
    { schema: { tags: ['media'], summary: 'Biblioteca de mídia', response: { 200: z.array(mediaOutput) } } },
    async () => {
      const [rows, usage] = await Promise.all([app.prisma.media.findMany({ orderBy: { createdAt: 'desc' } }), usageMap()]);
      return rows.map((m) => toDto(m, usage));
    },
  );

  app.post(
    '',
    {
      config: { rateLimit: 'upload' },
      schema: {
        tags: ['media'],
        summary: 'Envia um arquivo (multipart, campo "file"; opcional "alt")',
        consumes: ['multipart/form-data'],
        response: { 200: mediaOutput, 201: mediaOutput, 400: errorResponse, 413: errorResponse, 415: errorResponse },
      },
    },
    async (req, reply) => {
      const file = await req.file();
      if (!file) return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: 'Envie o arquivo no campo "file"' });

      let buffer: Buffer;
      try {
        buffer = await file.toBuffer();
      } catch {
        return reply.code(413).send({ statusCode: 413, error: 'Payload Too Large', message: `Arquivo maior que ${env.UPLOAD_MAX_FILE_SIZE_MB} MB` });
      }
      const altField = file.fields['alt'];
      const alt = altField && 'value' in altField && typeof altField.value === 'string' ? altField.value.slice(0, 300) : '';

      // tipo real pelo conteúdo (magic bytes), nunca pela extensão/Content-Type do cliente
      const detected = await fileTypeFromBuffer(buffer);
      const mime = detected?.mime ?? (detectSvg(buffer) ? 'image/svg+xml' : null);
      if (!mime || !env.UPLOAD_ALLOWED_MIME.includes(mime) || !EXT[mime]) {
        return reply.code(415).send({
          statusCode: 415,
          error: 'Unsupported Media Type',
          message: `Tipo de arquivo não permitido${mime ? ` (${mime})` : ''}. Aceitos: ${env.UPLOAD_ALLOWED_MIME.join(', ')}`,
        });
      }
      if (mime === 'image/svg+xml' && SVG_DANGEROUS.test(buffer.toString('utf8'))) {
        return reply.code(415).send({ statusCode: 415, error: 'Unsupported Media Type', message: 'SVG com scripts ou conteúdo ativo não é permitido' });
      }

      const sha256 = createHash('sha256').update(buffer).digest('hex');
      const existing = await app.prisma.media.findUnique({ where: { sha256 } });
      if (existing) return reply.code(200).send(toDto(existing, await usageMap()));

      let width: number | null = null;
      let height: number | null = null;
      if (mime.startsWith('image/')) {
        try {
          const dim = imageSize(buffer);
          width = dim.width ?? null;
          height = dim.height ?? null;
        } catch {
          return reply.code(415).send({ statusCode: 415, error: 'Unsupported Media Type', message: 'Imagem corrompida ou inválida' });
        }
      }

      const now = new Date();
      const storageKey = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${EXT[mime]}`;
      const target = join(UPLOAD_ROOT, storageKey);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, buffer, { mode: 0o644, flag: 'wx' });

      try {
        const media = await app.prisma.media.create({
          data: {
            storageKey,
            originalName: file.filename.slice(0, 200),
            mime,
            size: buffer.length,
            width,
            height,
            sha256,
            alt: alt ? { 'pt-BR': alt } : Prisma.DbNull,
            uploadedById: req.auth!.user.id,
          },
        });
        await audit(req, { action: 'CREATE', entity: 'Media', entityId: media.id, diff: { after: { url: urlOf(media), mime, size: media.size } } });
        return reply.code(201).send(toDto(media, new Map()));
      } catch (err) {
        await rm(target, { force: true });
        throw err;
      }
    },
  );

  app.patch(
    '/:id',
    {
      schema: { tags: ['media'], summary: 'Edita o texto alternativo', params: uuidParams, body: z.object({ alt: z.string().max(300) }), response: { 200: mediaOutput } },
    },
    async (req) => {
      const media = await app.prisma.media.update({
        where: { id: req.params.id },
        data: { alt: req.body.alt ? { 'pt-BR': req.body.alt } : Prisma.DbNull },
      });
      await audit(req, { action: 'UPDATE', entity: 'Media', entityId: media.id, diff: { alt: req.body.alt } });
      return toDto(media, await usageMap());
    },
  );

  app.delete(
    '/:id',
    {
      schema: {
        tags: ['media'],
        summary: 'Exclui o arquivo (409 se estiver em uso, a menos que force=true)',
        params: uuidParams,
        querystring: z.object({ force: z.stringbool().default(false) }),
        response: { 200: okResponse, 409: errorResponse },
      },
    },
    async (req, reply) => {
      const media = await app.prisma.media.findUniqueOrThrow({ where: { id: req.params.id } });
      const usedIn = (await usageMap()).get(urlOf(media)) ?? [];
      if (usedIn.length && !req.query.force) {
        return reply.code(409).send({ statusCode: 409, error: 'Conflict', message: `Arquivo em uso: ${usedIn.join('; ')}` });
      }
      await app.prisma.media.delete({ where: { id: media.id } });
      const target = resolve(UPLOAD_ROOT, media.storageKey);
      if (target.startsWith(UPLOAD_ROOT + '/')) await rm(target, { force: true });
      await audit(req, { action: 'DELETE', entity: 'Media', entityId: media.id, diff: { before: { url: urlOf(media), usedIn } } });
      return { ok: true as const };
    },
  );
};
