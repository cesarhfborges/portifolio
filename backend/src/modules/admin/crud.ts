import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { okResponse, orderBody, uuidParams } from '../../lib/schemas.js';

/**
 * Delegate mínimo do Prisma usado pelo CRUD genérico (os tipos gerados por modelo
 * não têm um supertipo comum; a validação de entrada/saída fica nos schemas Zod).
 */
interface Delegate {
  findMany(args: object): Promise<Record<string, unknown>[]>;
  findUniqueOrThrow(args: object): Promise<Record<string, unknown>>;
  create(args: object): Promise<Record<string, unknown>>;
  update(args: object): Promise<Record<string, unknown>>;
  delete(args: object): Promise<Record<string, unknown>>;
  aggregate(args: object): Promise<{ _max: { order: number | null } }>;
}

export interface CrudOptions<I extends z.ZodObject> {
  /** nome da entidade na auditoria (ex.: "Experience") */
  entity: string;
  /** rótulo para o Swagger */
  label: string;
  delegate: (app: Parameters<FastifyPluginAsyncZod>[0]) => unknown;
  /** campos editáveis */
  input: I;
  /** converte a entrada validada para o formato do banco (ex.: datas) */
  toDb?: (data: Partial<z.infer<I>>) => Record<string, unknown>;
  /** converte a linha do banco para a resposta */
  fromDb?: (row: Record<string, unknown>) => Record<string, unknown>;
}

const meta = z.object({ id: z.uuid(), order: z.number(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() });

/** Gera listar/ler/criar/editar/excluir/reordenar para uma entidade ordenável. */
export function crudRoutes<I extends z.ZodObject>(opts: CrudOptions<I>): FastifyPluginAsyncZod {
  const item = opts.input.extend(meta.shape);
  const toDb = opts.toDb ?? ((d) => d as Record<string, unknown>);
  const fromDb = (row: Record<string, unknown>) => {
    const base = opts.fromDb ? opts.fromDb(row) : row;
    return {
      ...base,
      createdAt: (row['createdAt'] as Date).toISOString(),
      updatedAt: (row['updatedAt'] as Date).toISOString(),
    };
  };
  const tags = ['admin'];

  return async (app) => {
    const db = opts.delegate(app) as Delegate;

    app.get(
      '',
      { schema: { tags, summary: `Lista ${opts.label} (inclui ocultos)`, response: { 200: z.array(item) } } },
      async () => (await db.findMany({ orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] })).map(fromDb) as never,
    );

    app.get(
      '/:id',
      { schema: { tags, summary: `Detalhe (${opts.label})`, params: uuidParams, response: { 200: item } } },
      async (req) => fromDb(await db.findUniqueOrThrow({ where: { id: req.params.id } })) as never,
    );

    app.post(
      '',
      { schema: { tags, summary: `Cria (${opts.label}) — entra no fim da lista`, body: opts.input, response: { 201: item } } },
      async (req, reply) => {
        const { _max } = await db.aggregate({ _max: { order: true } });
        const row = await db.create({ data: { ...toDb(req.body as z.infer<I>), order: (_max.order ?? -1) + 1 } });
        await audit(req, { action: 'CREATE', entity: opts.entity, entityId: row['id'] as string, diff: { after: req.body } });
        return reply.code(201).send(fromDb(row) as never);
      },
    );

    app.put(
      '/:id',
      { schema: { tags, summary: `Edita (${opts.label})`, params: uuidParams, body: opts.input.partial(), response: { 200: item } } },
      async (req) => {
        const before = await db.findUniqueOrThrow({ where: { id: req.params.id } });
        const row = await db.update({ where: { id: req.params.id }, data: toDb(req.body as Partial<z.infer<I>>) });
        await audit(req, { action: 'UPDATE', entity: opts.entity, entityId: req.params.id, diff: { before: fromDb(before), after: req.body } });
        return fromDb(row) as never;
      },
    );

    app.delete(
      '/:id',
      { schema: { tags, summary: `Exclui (${opts.label})`, params: uuidParams, response: { 200: okResponse } } },
      async (req) => {
        const row = await db.delete({ where: { id: req.params.id } });
        await audit(req, { action: 'DELETE', entity: opts.entity, entityId: req.params.id, diff: { before: fromDb(row) } });
        return { ok: true as const };
      },
    );

    app.put(
      '/order',
      { schema: { tags, summary: `Reordena (${opts.label}) — ids na nova ordem`, body: orderBody, response: { 200: okResponse } } },
      async (req) => {
        await app.prisma.$transaction(req.body.ids.map((id, order) => db.update({ where: { id }, data: { order } }) as never));
        await audit(req, { action: 'REORDER', entity: opts.entity, diff: { ids: req.body.ids } });
        return { ok: true as const };
      },
    );
  };
}
