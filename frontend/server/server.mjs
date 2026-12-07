// Servidor estático mínimo do frontend (substitui o nginx próprio do container).
//  - serve o build do Angular (dist/browser) com cache adequado por tipo de arquivo;
//  - fallback de SPA para index.html (rotas do site; o /admin é outro container);
//  - injeta as meta tags de SEO vindas da API no index.html, para que crawlers
//    (LinkedIn, WhatsApp, Google) vejam título/descrição/imagem sem executar JS.
// Sem dependências: apenas módulos nativos do Node 22.

import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const PORT = Number(process.env.PORT ?? 4000);
const ROOT = resolve(process.env.DIST_DIR ?? 'dist/browser');
const API = (process.env.API_INTERNAL_URL ?? 'http://backend:3000').replace(/\/$/, '');
const SEO_TTL_MS = 60_000;
const SEO_FAIL_TTL_MS = 10_000;
const SEO_TIMEOUT_MS = 1_500;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/** Arquivos com hash no nome (main-ABCD1234.js) nunca mudam: cache de 1 ano. */
const HASHED = /-[A-Z0-9]{8}\.(?:js|css)$/;
const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;

const indexTemplate = await readFile(join(ROOT, 'index.html'), 'utf8');
if (!SEO_BLOCK.test(indexTemplate)) {
  console.warn('[frontend] index.html sem marcadores <!-- seo:start/end -->: SEO dinâmico desativado');
}

/** @type {Map<string, {html: string, expires: number}>} */
const indexCache = new Map();

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function pickLocale(req, url) {
  const lang = url.searchParams.get('lang');
  if (lang) return lang.toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
  return (req.headers['accept-language'] ?? '').toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
}

/**
 * Contrato esperado de GET /api/public/seo?locale= (implementado na Fase 9):
 * { title, description, keywords?, image?, url?, siteName?, robots?, locale,
 *   alternates?: [{ hreflang, href }] }
 */
/** Favicon, ícones e manifest gerados pelo painel (nginx: /favicon.ico, /icons/*, /manifest.webmanifest). */
function iconTags(version, themeColor) {
  const v = version ? `?v=${encodeURIComponent(version)}` : '';
  return [
    `<link rel="icon" href="/favicon.ico${v}" sizes="48x48">`,
    `<link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png${v}">`,
    `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png${v}">`,
    `<link rel="manifest" href="/manifest.webmanifest">`,
    `<meta name="theme-color" content="${escapeHtml(themeColor || '#0d1224')}">`,
  ];
}

function buildSeoBlock(seo) {
  const tags = [];
  const meta = (attr, key, content) => {
    if (content) tags.push(`<meta ${attr}="${key}" content="${escapeHtml(content)}">`);
  };
  tags.push(`<title>${escapeHtml(seo.title ?? '')}</title>`);
  meta('name', 'description', seo.description);
  meta('name', 'keywords', Array.isArray(seo.keywords) ? seo.keywords.join(', ') : seo.keywords);
  meta('name', 'robots', seo.robots);
  meta('property', 'og:type', 'website');
  meta('property', 'og:title', seo.title);
  meta('property', 'og:description', seo.description);
  meta('property', 'og:image', seo.image);
  meta('property', 'og:url', seo.url);
  meta('property', 'og:site_name', seo.siteName);
  meta('property', 'og:locale', seo.locale?.replace('-', '_'));
  meta('name', 'twitter:card', seo.image ? 'summary_large_image' : 'summary');
  meta('name', 'twitter:title', seo.title);
  meta('name', 'twitter:description', seo.description);
  meta('name', 'twitter:image', seo.image);
  if (seo.url) tags.push(`<link rel="canonical" href="${escapeHtml(seo.url)}">`);
  for (const alt of seo.alternates ?? []) {
    tags.push(`<link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(alt.href)}">`);
  }
  tags.push(...iconTags(seo.iconsVersion, seo.themeColor));
  return `<!-- seo:start -->\n  ${tags.join('\n  ')}\n  <!-- seo:end -->`;
}

async function renderIndex(locale) {
  const cached = indexCache.get(locale);
  if (cached && cached.expires > Date.now()) return cached.html;

  let html = indexTemplate;
  let ttl = SEO_FAIL_TTL_MS;
  try {
    const res = await fetch(`${API}/api/public/seo?locale=${encodeURIComponent(locale)}`, {
      signal: AbortSignal.timeout(SEO_TIMEOUT_MS),
    });
    if (res.ok) {
      html = indexTemplate.replace(SEO_BLOCK, buildSeoBlock(await res.json()));
      html = html.replace(/<html lang="[^"]*"/, `<html lang="${locale}"`);
      ttl = SEO_TTL_MS;
    }
  } catch {
    // API fora do ar ou rota ainda inexistente: usa as meta tags estáticas do build.
  }
  indexCache.set(locale, { html, expires: Date.now() + ttl });
  return html;
}

function cacheControlFor(pathname) {
  if (HASHED.test(pathname)) return 'public, max-age=31536000, immutable';
  if (pathname.startsWith('/assets/')) return 'public, max-age=86400';
  return 'public, max-age=3600';
}

/**
 * Modo manutenção para esta requisição (a API decide: quem tem sessão no painel vê o site).
 * Em caso de falha da API, segue normalmente — o próprio app mostra a tela de erro.
 */
async function maintenanceFor(req) {
  try {
    const res = await fetch(`${API}/api/public/maintenance`, {
      headers: req.headers.cookie ? { cookie: req.headers.cookie } : {},
      signal: AbortSignal.timeout(SEO_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const m = await res.json();
    return m.active === true && m.preview !== true;
  } catch {
    return false;
  }
}

async function sendIndex(req, res, url) {
  const [html, maintenance] = await Promise.all([renderIndex(pickLocale(req, url)), maintenanceFor(req)]);
  // em manutenção: 503 + Retry-After para buscadores não descartarem as páginas;
  // o navegador recebe o mesmo app, que mostra a tela de manutenção
  res.writeHead(maintenance ? 503 : 200, {
    'Content-Type': MIME['.html'],
    'Cache-Control': maintenance ? 'no-store' : 'no-cache',
    Vary: 'Accept-Language, Cookie',
    ...(maintenance ? { 'Retry-After': '3600' } : {}),
  });
  res.end(req.method === 'HEAD' ? undefined : html);
}

/** Resolve o caminho dentro de ROOT; null se tentar sair dele (path traversal). */
function safePath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const full = normalize(join(ROOT, decoded));
  return full === ROOT || full.startsWith(ROOT + sep) ? full : null;
}

const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    const url = new URL(req.url ?? '/', 'http://localhost');
    const { pathname } = url;

    if (pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }
    // /admin pertence ao container do painel (o nginx encaminha). Se chegar aqui é configuração
    // errada de proxy: 404 explícito em vez de abrir a home (que mascarava o problema).
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Painel indisponível');
      return;
    }
    if (pathname === '/' || pathname === '/index.html') {
      await sendIndex(req, res, url);
      return;
    }

    const file = safePath(pathname);
    if (!file) {
      res.writeHead(400).end();
      return;
    }

    const info = await stat(file).catch(() => null);
    if (info?.isFile()) {
      res.writeHead(200, {
        'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': info.size,
        'Cache-Control': cacheControlFor(pathname),
        'Last-Modified': info.mtime.toUTCString(),
      });
      if (req.method === 'HEAD') res.end();
      else createReadStream(file).pipe(res);
      return;
    }

    // Arquivo inexistente com extensão → 404 real; sem extensão → rota da SPA.
    if (extname(pathname)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
      return;
    }
    await sendIndex(req, res, url);
  } catch (err) {
    console.error('[frontend] erro ao servir', req.url, err);
    if (!res.headersSent) res.writeHead(500).end();
    else res.destroy();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[frontend] servindo ${ROOT} em :${PORT} (API interna: ${API})`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
