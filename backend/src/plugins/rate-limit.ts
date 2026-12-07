import fp from 'fastify-plugin';
import { BlockList, isIPv6 } from 'node:net';
import type { FastifyRequest } from 'fastify';
import type { RateLimitBucket } from '../modules/settings/settings.schemas.js';

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Regra de rate limit específica da rota (além da global). */
    rateLimit?: RateLimitBucket;
  }
  interface FastifyInstance {
    rateLimiter: RateLimiter;
  }
}

interface Counter {
  count: number;
  resetAt: number;
  /** requisições recusadas nesta janela */
  rejected: number;
}

export interface RateLimitEntry {
  bucket: RateLimitBucket;
  ip: string;
  count: number;
  max: number;
  rejected: number;
  resetAt: string;
  blocked: boolean;
}

export interface RateLimiter {
  /** Contadores ativos (para o painel). */
  snapshot(): RateLimitEntry[];
  /** Zera os contadores (todos ou só de um IP). Retorna quantos foram removidos. */
  clear(ip?: string): number;
}

const MAX_KEYS = 100_000;
const SKIP_PREFIXES = ['/api/health', '/api/docs'];

/** Rotas autenticadas contam na regra "admin" mesmo sem configuração explícita. */
function bucketFor(req: FastifyRequest): RateLimitBucket | null {
  const configured = req.routeOptions.config?.rateLimit;
  if (configured) return configured;
  const url = req.url;
  if (url.startsWith('/api/admin') || url.startsWith('/api/auth')) return 'admin';
  return null;
}

/**
 * Rate limit por IP com regras editáveis no painel (configuração "security").
 * Janela fixa em memória: a API roda em uma única instância. Cada requisição conta
 * na regra global e, quando houver, na regra da rota; a mais restritiva define os
 * headers X-RateLimit-*. Acima do limite → 429 com Retry-After.
 */
export default fp(
  async (app) => {
    const counters = new Map<string, Counter>();
    let allowKey = '';
    let allow = new BlockList();

    function allowList(list: string[]): BlockList {
      const key = list.join(',');
      if (key === allowKey) return allow;
      const bl = new BlockList();
      for (const item of list) {
        const [addr, prefix] = item.split('/');
        const type = isIPv6(addr!) ? 'ipv6' : 'ipv4';
        try {
          if (prefix) bl.addSubnet(addr!, Number(prefix), type);
          else bl.addAddress(addr!, type);
        } catch {
          app.log.warn({ item }, 'item inválido na allowlist do rate limit');
        }
      }
      allowKey = key;
      allow = bl;
      return bl;
    }

    function isAllowed(ip: string, list: string[]): boolean {
      if (!list.length) return false;
      const normalized = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
      const bl = allowList(list);
      return bl.check(normalized, isIPv6(normalized) ? 'ipv6' : 'ipv4');
    }

    function sweep(now: number) {
      for (const [key, c] of counters) if (c.resetAt <= now) counters.delete(key);
    }

    function hit(bucket: RateLimitBucket, ip: string, max: number, windowMs: number, now: number) {
      const key = `${bucket}|${ip}`;
      let c = counters.get(key);
      if (!c || c.resetAt <= now) {
        if (counters.size >= MAX_KEYS) sweep(now);
        c = { count: 0, resetAt: now + windowMs, rejected: 0 };
        counters.set(key, c);
      }
      c.count++;
      const over = c.count > max;
      if (over) c.rejected++;
      return { over, remaining: Math.max(0, max - c.count), resetAt: c.resetAt, max };
    }

    const timer = setInterval(() => sweep(Date.now()), 60_000);
    timer.unref();
    app.addHook('onClose', async () => clearInterval(timer));

    app.addHook('onRequest', async (req, reply) => {
      if (!req.url.startsWith('/api/') || SKIP_PREFIXES.some((p) => req.url.startsWith(p))) return;
      const { rateLimit } = app.settings.get('security');
      if (!rateLimit.enabled || isAllowed(req.ip, rateLimit.allowList)) return;

      const now = Date.now();
      const buckets: RateLimitBucket[] = ['global'];
      const specific = bucketFor(req);
      if (specific) buckets.push(specific);

      let tightest: ReturnType<typeof hit> | null = null;
      let rejectedBy: RateLimitBucket | null = null;
      for (const bucket of buckets) {
        const rule = rateLimit.rules[bucket];
        const result = hit(bucket, req.ip, rule.max, rule.windowSeconds * 1000, now);
        if (!tightest || result.remaining <= tightest.remaining) tightest = result;
        if (result.over && !rejectedBy) {
          rejectedBy = bucket;
          tightest = result;
        }
      }

      const t = tightest!;
      const resetSeconds = Math.max(1, Math.ceil((t.resetAt - now) / 1000));
      reply.header('x-ratelimit-limit', t.max);
      reply.header('x-ratelimit-remaining', t.remaining);
      reply.header('x-ratelimit-reset', resetSeconds);

      if (rejectedBy) {
        req.log.warn({ ip: req.ip, bucket: rejectedBy, url: req.url }, 'rate limit excedido');
        reply.header('retry-after', resetSeconds);
        return reply.code(429).send({
          statusCode: 429,
          error: 'Too Many Requests',
          message: `Muitas requisições. Tente novamente em ${resetSeconds}s.`,
        });
      }
    });

    app.decorate('rateLimiter', {
      snapshot() {
        const now = Date.now();
        const { rules } = app.settings.get('security').rateLimit;
        const out: RateLimitEntry[] = [];
        for (const [key, c] of counters) {
          if (c.resetAt <= now) continue;
          const [bucket, ip] = key.split('|') as [RateLimitBucket, string];
          const max = rules[bucket].max;
          out.push({ bucket, ip, count: c.count, max, rejected: c.rejected, resetAt: new Date(c.resetAt).toISOString(), blocked: c.count > max });
        }
        return out.sort((a, b) => Number(b.blocked) - Number(a.blocked) || b.count / b.max - a.count / a.max).slice(0, 200);
      },
      clear(ip?: string) {
        if (!ip) {
          const n = counters.size;
          counters.clear();
          return n;
        }
        let n = 0;
        for (const key of counters.keys()) if (key.endsWith(`|${ip}`)) n += Number(counters.delete(key));
        return n;
      },
    } satisfies RateLimiter);
  },
  { name: 'rate-limit', dependencies: ['settings'] },
);
