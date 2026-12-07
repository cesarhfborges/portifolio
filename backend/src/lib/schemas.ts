import { z } from 'zod';

/** Formato padrão de erro (ver plugins/errors.ts). */
export const errorResponse = z.object({
  statusCode: z.number(),
  error: z.string(),
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});

export const okResponse = z.object({ ok: z.literal(true) });

export const uuidParams = z.object({ id: z.uuid() });

/** Data "yyyy-MM-dd" (colunas @db.Date). */
export const isoDay = z.iso.date();

export const toDay = (d: Date) => d.toISOString().slice(0, 10);
export const fromDay = (s: string) => new Date(`${s}T00:00:00.000Z`);

export const orderBody = z.object({ ids: z.array(z.string().min(1)).min(1).max(500) });
