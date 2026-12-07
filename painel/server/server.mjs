// Servidor estático mínimo do painel (sem nginx próprio; o nginx de entrada faz o proxy).
//  - o painel vive em /admin: o prefixo é removido para achar os arquivos do build;
//  - arquivos com hash ganham cache longo; index.html nunca fica em cache;
//  - qualquer rota sem extensão volta para index.html (SPA). O Angular decide:
//    sem sessão → /admin/login; logado → início do painel.
// Sem dependências: só módulos nativos do Node 22.

import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

const PORT = Number(process.env.PORT ?? 4100);
const ROOT = resolve(process.env.DIST_DIR ?? 'dist/painel/browser');
const BASE = '/admin';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.eot': 'application/vnd.ms-fontobject',
    '.txt': 'text/plain; charset=utf-8'
};

const HASHED = /-[A-Z0-9]{8}\.(?:js|css)$/;
const index = await readFile(join(ROOT, 'index.html'));

const headers = (type, extra = {}) => ({
    'Content-Type': type,
    'X-Robots-Tag': 'noindex, nofollow',
    ...extra
});

function sendIndex(req, res) {
    res.writeHead(200, headers(MIME['.html'], { 'Cache-Control': 'no-store', 'Content-Length': index.length }));
    res.end(req.method === 'HEAD' ? undefined : index);
}

/** Caminho dentro de ROOT; null se tentar sair dele (path traversal). */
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

        const { pathname } = new URL(req.url ?? '/', 'http://localhost');

        if (pathname === '/healthz') {
            res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');

            return;
        }

        if (pathname === BASE) {
            res.writeHead(301, { Location: `${BASE}/` }).end();

            return;
        }

        if (!pathname.startsWith(`${BASE}/`)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');

            return;
        }

        const inner = pathname.slice(BASE.length) || '/';

        if (inner === '/' || inner === '/index.html') {
            sendIndex(req, res);

            return;
        }

        const file = safePath(inner);

        if (!file) {
            res.writeHead(400).end();

            return;
        }

        const info = await stat(file).catch(() => null);

        if (info?.isFile()) {
            res.writeHead(
                200,
                headers(MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', {
                    'Content-Length': info.size,
                    'Cache-Control': HASHED.test(inner) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
                    'Last-Modified': info.mtime.toUTCString()
                })
            );
            if (req.method === 'HEAD') res.end();
            else createReadStream(file).pipe(res);

            return;
        }

        // arquivo inexistente com extensão → 404 real; sem extensão → rota da SPA
        if (extname(inner)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');

            return;
        }

        sendIndex(req, res);
    } catch (err) {
        console.error('[painel] erro ao servir', req.url, err);
        if (!res.headersSent) res.writeHead(500).end();
        else res.destroy();
    }
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`[painel] servindo ${ROOT} em :${PORT}${BASE}/`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => server.close(() => process.exit(0)));
}
