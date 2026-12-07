import type { FastifyInstance } from 'fastify';
import { Prisma } from '../../generated/prisma/client.js';

/**
 * Analytics sem cookies.
 * - Eventos brutos (AnalyticsEvent) ficam `retentionDays` dias.
 * - Cada dia completo vira linhas agregadas em AnalyticsDaily (date, metric, dimension, count),
 *   guardadas para sempre: os gráficos de longo prazo leem daqui; o dia de hoje sai dos brutos.
 * Dias contados no fuso do site.
 */
export const ANALYTICS_TZ = 'America/Sao_Paulo';

/** Métricas agregadas por dia. `visitors` = visitantes únicos do dia (o hash muda todo dia). */
export const METRICS = ['pageviews', 'visitors', 'sections', 'clicks', 'referrers', 'paths', 'devices', 'browsers', 'os', 'countries', 'locales', 'hours'] as const;
export type Metric = (typeof METRICS)[number];
const ROLLED = '_rolled';

export interface Row {
  date: string; // AAAA-MM-DD
  metric: string;
  dimension: string;
  count: number;
}

/** Hoje (AAAA-MM-DD) no fuso do site. */
export function localToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ANALYTICS_TZ }).format(now);
}

/** Meia-noite local do dia, em UTC (Brasília é UTC−3, sem horário de verão desde 2019). */
const localMidnight = (day: string) => new Date(`${day}T03:00:00Z`);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Agrega os eventos brutos dos dias locais [fromDay, toDay) em linhas (date, metric, dimension, count). */
async function aggregateRaw(app: FastifyInstance, fromDay: string, toDay: string): Promise<Row[]> {
  // limites em UTC com folga de 1 dia; o filtro exato é feito pelo dia local
  const from = new Date(`${addDays(fromDay, -1)}T00:00:00Z`);
  const to = new Date(`${addDays(toDay, 1)}T00:00:00Z`);
  const rows = await app.prisma.$queryRaw<{ date: Date; metric: string; dimension: string; count: bigint }[]>(Prisma.sql`
    WITH e AS (
      SELECT type, target, "referrerHost", path, device, browser, os, country, locale, "visitorHash",
             ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ANALYTICS_TZ})::date AS d,
             extract(hour FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ANALYTICS_TZ}))::int AS h
      FROM "AnalyticsEvent"
      WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    ), f AS (SELECT * FROM e WHERE d >= ${fromDay}::date AND d < ${toDay}::date),
    pv AS (SELECT * FROM f WHERE type = 'PAGEVIEW')
    SELECT d AS date, 'pageviews' AS metric, '' AS dimension, count(*) AS count FROM pv GROUP BY d
    UNION ALL SELECT d, 'visitors', '', count(DISTINCT "visitorHash") FROM f GROUP BY d
    UNION ALL SELECT d, 'sections', coalesce(target, ''), count(DISTINCT "visitorHash") FROM f WHERE type = 'SECTION_VIEW' GROUP BY d, target
    UNION ALL SELECT d, 'clicks', coalesce(target, ''), count(*) FROM f WHERE type = 'CLICK' GROUP BY d, target
    UNION ALL SELECT d, 'referrers', coalesce("referrerHost", ''), count(*) FROM pv GROUP BY d, "referrerHost"
    UNION ALL SELECT d, 'paths', path, count(*) FROM pv GROUP BY d, path
    UNION ALL SELECT d, 'devices', coalesce(device, ''), count(DISTINCT "visitorHash") FROM pv GROUP BY d, device
    UNION ALL SELECT d, 'browsers', coalesce(browser, ''), count(DISTINCT "visitorHash") FROM pv GROUP BY d, browser
    UNION ALL SELECT d, 'os', coalesce(os, ''), count(DISTINCT "visitorHash") FROM pv GROUP BY d, os
    UNION ALL SELECT d, 'countries', coalesce(country, ''), count(DISTINCT "visitorHash") FROM pv GROUP BY d, country
    UNION ALL SELECT d, 'locales', coalesce(locale, ''), count(DISTINCT "visitorHash") FROM pv GROUP BY d, locale
    UNION ALL SELECT d, 'hours', h::text, count(*) FROM pv GROUP BY d, h
  `);
  return rows.map((r) => ({ date: r.date.toISOString().slice(0, 10), metric: r.metric, dimension: r.dimension, count: Number(r.count) }));
}

/** Agrega todo dia completo (antes de hoje) que ainda tem eventos brutos e não foi agregado. */
export async function rollupPending(app: FastifyInstance): Promise<number> {
  const today = localToday();
  const days = await app.prisma.$queryRaw<{ d: Date }[]>(Prisma.sql`
    SELECT DISTINCT ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ANALYTICS_TZ})::date AS d
    FROM "AnalyticsEvent"
    WHERE ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${ANALYTICS_TZ})::date < ${today}::date
  `);
  const done = await app.prisma.analyticsDaily.findMany({ where: { metric: ROLLED }, select: { date: true } });
  const rolled = new Set(done.map((r) => r.date.toISOString().slice(0, 10)));
  let count = 0;
  for (const { d } of days) {
    const day = d.toISOString().slice(0, 10);
    if (rolled.has(day)) continue;
    const rows = await aggregateRaw(app, day, addDays(day, 1));
    const date = new Date(`${day}T00:00:00Z`);
    await app.prisma.$transaction([
      app.prisma.analyticsDaily.deleteMany({ where: { date } }),
      app.prisma.analyticsDaily.createMany({
        data: [...rows.map((r) => ({ date, metric: r.metric, dimension: r.dimension, count: r.count })), { date, metric: ROLLED, dimension: '', count: 1 }],
      }),
    ]);
    count++;
  }
  return count;
}

/** Apaga eventos brutos além da retenção (os dias já agregados continuam nos totais). */
export async function purgeRaw(app: FastifyInstance, retentionDays: number): Promise<number> {
  await rollupPending(app);
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
  const { count } = await app.prisma.analyticsEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return count;
}

/** Linhas dos dias [fromDay, toDay] (inclusivo): agregados + hoje ao vivo. */
async function rowsFor(app: FastifyInstance, fromDay: string, toDay: string): Promise<Row[]> {
  await rollupPending(app);
  const today = localToday();
  const daily = await app.prisma.analyticsDaily.findMany({
    where: { date: { gte: new Date(`${fromDay}T00:00:00Z`), lte: new Date(`${toDay}T00:00:00Z`) }, metric: { not: ROLLED } },
  });
  const rows: Row[] = daily.map((r) => ({ date: r.date.toISOString().slice(0, 10), metric: r.metric, dimension: r.dimension, count: r.count }));
  if (toDay >= today && fromDay <= today) rows.push(...(await aggregateRaw(app, today, addDays(today, 1))));
  return rows;
}

const sum = (rows: Row[], metric: Metric) => rows.filter((r) => r.metric === metric).reduce((a, r) => a + r.count, 0);

function top(rows: Row[], metric: Metric, limit = 10) {
  const map = new Map<string, number>();
  for (const r of rows) if (r.metric === metric) map.set(r.dimension, (map.get(r.dimension) ?? 0) + r.count);
  return [...map.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Relatório do período: totais (com o período anterior), série diária, quebras e tempo real. */
export async function analyticsReport(app: FastifyInstance, days: number) {
  const today = localToday();
  const fromDay = addDays(today, -(days - 1));
  const prevFrom = addDays(fromDay, -days);
  const prevTo = addDays(fromDay, -1);
  const [rows, prev] = await Promise.all([rowsFor(app, fromDay, today), rowsFor(app, prevFrom, prevTo)]);

  const totals = (r: Row[]) => {
    const pageviews = sum(r, 'pageviews');
    const visitors = sum(r, 'visitors');
    return { pageviews, visitors, pagesPerVisit: visitors ? +(pageviews / visitors).toFixed(2) : 0, clicks: sum(r, 'clicks'), sectionViews: sum(r, 'sections') };
  };

  const series: { date: string; pageviews: number; visitors: number; clicks: number }[] = [];
  for (let d = fromDay; d <= today; d = addDays(d, 1)) {
    const day = rows.filter((r) => r.date === d);
    series.push({ date: d, pageviews: sum(day, 'pageviews'), visitors: sum(day, 'visitors'), clicks: sum(day, 'clicks') });
  }

  const hours = Array.from({ length: 24 }, (_, h) => sum(rows.filter((r) => r.dimension === String(h)), 'hours'));

  const [messages, prevMessages, live] = await Promise.all([
    app.prisma.contactMessage.count({ where: { createdAt: { gte: localMidnight(fromDay) }, status: { not: 'SPAM' } } }),
    app.prisma.contactMessage.count({ where: { createdAt: { gte: localMidnight(prevFrom), lt: localMidnight(fromDay) }, status: { not: 'SPAM' } } }),
    liveNow(app),
  ]);

  return {
    range: { from: fromDay, to: today, days },
    totals: { ...totals(rows), messages },
    previous: { ...totals(prev), messages: prevMessages },
    series,
    hours,
    sections: top(rows, 'sections', 12),
    clicks: top(rows, 'clicks', 15),
    referrers: top(rows, 'referrers', 10),
    paths: top(rows, 'paths', 10),
    devices: top(rows, 'devices'),
    browsers: top(rows, 'browsers'),
    os: top(rows, 'os'),
    countries: top(rows, 'countries', 10),
    locales: top(rows, 'locales'),
    live,
    settings: app.settings.get('analytics'),
  };
}

/** Visitantes nos últimos 5 minutos e visualizações nos últimos 30. */
async function liveNow(app: FastifyInstance) {
  const now = Date.now();
  const [visitors, pageviews] = await Promise.all([
    app.prisma.analyticsEvent.findMany({ where: { createdAt: { gte: new Date(now - 5 * 60_000) } }, distinct: ['visitorHash'], select: { visitorHash: true } }),
    app.prisma.analyticsEvent.count({ where: { type: 'PAGEVIEW', createdAt: { gte: new Date(now - 30 * 60_000) } } }),
  ]);
  return { visitors: visitors.length, pageviews30m: pageviews };
}
