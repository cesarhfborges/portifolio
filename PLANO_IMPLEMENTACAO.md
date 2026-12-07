# Plano de implementação — Migração do portfólio para Frontend + Backend (API) + Admin

> Branch de trabalho: `migracao` (criada a partir de `master`).
> Status: **plano aprovado para execução por fases**. Nenhum código de aplicação foi alterado ainda.

---

## 1. Objetivo

Transformar o portfólio Angular (hoje 100% estático, com conteúdo em arquivos `.ts` e `i18n/*.json`) em uma aplicação com:

1. **Separação em duas pastas**: `frontend/` (Angular atual) e `backend/` (API nova).
2. **API** em Node + TypeScript (**Fastify + Prisma + PostgreSQL**), respondendo **somente ao frontend** (CORS restrito, cookies `SameSite=Strict`, CSRF, checagem de `Origin`).
3. **Painel `/admin`** (dentro do próprio Angular, carregado sob demanda) para cadastrar/editar **todas as seções**, textos de interface, mídias, SEO, tema, mensagens de contato, métricas e segurança da conta.
4. **Front público visualmente idêntico** ao atual — só muda a origem dos dados (API em vez de arquivos estáticos).
5. **Deploy no Coolify** via `docker-compose.yml` na raiz, com **4 containers**: `nginx` (entrada única), `frontend`, `backend`, `database`.

### Decisões já tomadas

| Tema | Decisão |
|---|---|
| Framework HTTP / ORM | **Fastify 5 + Prisma** (Zod para validação, `fastify-type-provider-zod`) |
| Banco | PostgreSQL 17 |
| Idiomas | **Conteúdo e textos de UI no banco**, pt-BR e en (campos localizados em JSONB + tabela de UI strings servida no formato do `ngx-translate`) |
| Uploads | **Volume Docker local** (escrito pelo backend, servido direto pelo nginx em `/uploads`) |
| Testes unitários | **Fora do escopo por enquanto** (decisão do usuário). Validação por build, lint, typecheck e testes manuais/automatizados com `curl` e Docker |
| Desenvolvimento | `docker-compose.dev.yml` espelha a produção com **hot reload** (código local montado nos containers) |
| Login | **Sessão via cookie httpOnly** (`__Host-sid`) + CSRF double-submit; nenhum token exposto ao JavaScript |
| Extras do admin | Formulário de contato + caixa de entrada · SEO/tema/configurações · Segurança (senha, sessões, auditoria, rate limit configurável) — 2FA descartado · Métricas simples sem cookies |
| Frontend sem nginx próprio | Container `frontend` roda um **servidor Node mínimo** que serve o build estático e injeta meta tags de SEO no `index.html` (ver §5.3) |

---

## 2. Arquitetura alvo

```
                         Internet
                            │  HTTPS (TLS terminado pelo Traefik/Caddy do Coolify)
                            ▼
                    ┌───────────────┐
                    │     nginx     │  porta 80 — ÚNICO serviço com domínio (SERVICE_FQDN_NGINX_80)
                    └─┬────┬────┬──┬┘
          /           │    │    │  │  /uploads/*  (servidos direto do volume, read-only)
  ┌───────────────────┘    │    │  └────────────────────────────┐
  ▼              /admin/*  ▼    ▼ /api/*                        ▼
┌──────────┐  ┌──────────┐  ┌───────────┐   ┌────────────┐  [volume uploads]
│ frontend │  │  painel  │  │  backend  │──▶│  database  │       ▲
│ Node:4000│  │ Node:4100│  │ Fastify   │   │ Postgres 17│       │ (rw)
│  (site)  │  │ (admin)  │  │   :3000   │───┴────────────┘───────┘
└──────────┘  └──────────┘  └───────────┘
```

- **Site e painel são projetos Angular independentes** (`frontend/` e `painel/`), cada um no seu container. Trocar o template do site não mexe no painel: basta consumir a mesma API (contrato no Swagger em `/api/docs`).
- **Mesma origem** para site, admin e API (`https://dominio/`, `https://dominio/api`, `https://dominio/uploads`). Isso permite cookies `__Host-` com `SameSite=Strict` e elimina preflight CORS no uso normal. O CORS continua configurado com allowlist estrita (`CORS_ORIGINS`) como camada extra.
- `backend`, `frontend`, `painel` e `database` **não publicam portas**; só o `nginx` é exposto ao proxy do Coolify.
- Observação honesta sobre "responder só ao frontend": CORS/Origin/CSRF bloqueiam **navegadores** em outras origens e qualquer escrita sem sessão + token. Clientes não-navegador (curl) ainda conseguem **ler** endpoints públicos — o que é aceitável, pois esse conteúdo já é público no site. Toda escrita e todo `/api/admin/*` exigem sessão + CSRF.

---

## 3. Estrutura de pastas alvo

```
/
├── PLANO_IMPLEMENTACAO.md
├── docker-compose.yml            # produção (Coolify) — 5 containers
├── docker-compose.dev.yml        # desenvolvimento — mesma stack, com hot reload
├── .vscode/tasks.json            # sobe o ambiente de dev ao abrir a pasta
├── .gitignore                    # unificado
├── .nvmrc                        # Node 22 LTS
├── README.md
├── nginx/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── snippets/
│       ├── proxy.conf
│       └── security-headers.conf
├── frontend/                     # Angular atual (movido com git mv)
│   ├── Dockerfile                # build Angular + servidor Node mínimo (sem nginx)
│   ├── server/server.mjs         # serve dist/ + injeta SEO no index.html
│   ├── proxy.conf.json           # ng serve → /api e /uploads para localhost:3000
│   ├── angular.json, package.json, tsconfig*.json, ...
│   └── src/
│       ├── app/
│       │   ├── core/             # api client, store, interceptors, guards
│       │   ├── pages/            # site público (inalterado visualmente)
│       │   └── shared/
│       └── ...
├── painel/                       # painel /admin — Angular 21 + PrimeNG 21 (template Sakai)
│   ├── Dockerfile                # build + servidor Node mínimo em /admin (sem nginx)
│   ├── server/server.mjs
│   ├── .mcp.json                 # MCP do PrimeNG
│   └── src/
│       ├── assets/               # estilos do Sakai (layout, tema)
│       └── app/
│           ├── core/api/         # schema.d.ts gerado do Swagger + cliente tipado
│           ├── core/auth/        # sessão, guards, interceptor
│           ├── core/media/       # recorte e biblioteca de mídia
│           ├── layout/           # layout do Sakai (topo, menu, configurador)
│           └── pages/            # telas do painel
└── backend/
    ├── Dockerfile
    ├── .env.example              # modelo para dev (cp → .env, ignorado pelo git); produção só usa o Coolify
    ├── package.json, tsconfig.json, prisma.config.ts, eslint.config.mjs
    ├── prisma/
    │   ├── schema.prisma
    │   ├── migrations/
    │   ├── seed.ts               # importa o conteúdo atual do portfólio
    │   └── seed-data/            # JSON gerado a partir dos .ts/.json atuais do front
    └── src/
        ├── server.ts             # bootstrap (listen, graceful shutdown)
        ├── app.ts                # monta plugins e rotas
        ├── config/env.ts         # carrega .env.<NODE_ENV> + valida com Zod
        ├── plugins/              # prisma, helmet, cors, cookie, csrf, session, rate-limit, multipart, origin-check
        ├── lib/                  # password (argon2), totp, sanitize, image (sharp), audit, mailer
        ├── jobs/                 # limpeza de sessões, agregação de métricas
        └── modules/
            ├── health/
            ├── public/           # bootstrap, i18n, seo, contact, analytics
            ├── auth/             # csrf, login, 2fa, logout, me
            └── admin/            # profile, sections, experiences, educations, skills, projects,
                                  # social-links, media, ui-strings, locales, settings,
                                  # messages, analytics, audit-logs, sessions, account, backup
```

---

## 4. Backend

### 4.1 Bibliotecas

| Função | Pacote |
|---|---|
| HTTP | `fastify@5`, `@fastify/sensible` |
| Validação / tipos | `zod`, `fastify-type-provider-zod` |
| ORM | `prisma` 7, `@prisma/client`, `@prisma/adapter-pg` (driver adapter obrigatório no Prisma 7; client gerado em `src/generated/prisma`) |
| Segurança | `@fastify/helmet`, `@fastify/cors`, `@fastify/cookie`, `@fastify/csrf-protection`, `@fastify/rate-limit` |
| Senha / 2FA | `argon2` (argon2id), `otplib`, `qrcode` |
| Upload / imagens | `@fastify/multipart`, `file-type` (magic bytes), `sharp` (variantes WebP, remove EXIF), `svgo` + `isomorphic-dompurify` (sanitizar SVG) |
| HTML de conteúdo | `sanitize-html` (allowlist: `strong`, `em`, `a`, `br`, `p`, `ul`, `li`, `code`) |
| E-mail | `nodemailer` (opcional — configurado no painel; senha cifrada no banco com AES-256-GCM, só de escrita) |
| Ícones | `sharp` gera favicon.ico (16/32/48), PNGs 32/180/192/512 e maskable a partir do ícone enviado no painel; `/manifest.webmanifest` gerado pela API |
| Anti-robô | Cloudflare Turnstile (opcional — chave do site e segredo cifrado no painel; contato e login; `TURNSTILE_DISABLED=true` é a saída de emergência) |
| Jobs | `node-cron` (in-process) |
| Logs | `pino` (nativo do Fastify), `pino-pretty` em dev |
| Dev | `tsx` (watch), `typescript`, `eslint` (testes unitários adiados) |
| Docs da API | `@fastify/swagger` + `@fastify/swagger-ui` **apenas em desenvolvimento** |

### 4.2 Configuração / ambientes

- Nenhum arquivo de ambiente é versionado nem entra nas imagens. Em dev, `src/config/env.ts` lê `backend/.env` (cópia de `.env.example`) **sem override**; em produção não lê arquivo nenhum — só o `environment:` do compose, injetado pelo Coolify. Valores não informados têm padrão seguro no próprio `env.ts`.
- Tudo validado por Zod na inicialização; se faltar algo obrigatório, o processo encerra com mensagem clara.
- Em produção são **obrigatórios**: `DATABASE_URL`, `PUBLIC_URL`, `SESSION_SECRET` (≥ 32 chars), `CSRF_SECRET`, `ANALYTICS_SALT`, `ADMIN_PASSWORD` (apenas na primeira inicialização).

### 4.3 Bootstrap do admin

- Na inicialização, **se não existir nenhum usuário**, cria o admin com `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- Coolify não gera e-mails, então: `ADMIN_EMAIL` pode ser definido no painel do Coolify; se vier vazio, o backend usa `${ADMIN_USERNAME}@${host do PUBLIC_URL}` (onde `ADMIN_USERNAME = SERVICE_USER_ADMIN`, gerado pelo Coolify). O e-mail efetivo é logado no primeiro boot (a senha **nunca** é logada; ela fica visível na aba de variáveis do Coolify).
- Depois de criado, o admin **não é sobrescrito** por mudanças nas envs (troca de senha é feita no painel). Para recuperação: `ADMIN_RESET_PASSWORD=true` + restart redefine a senha a partir da env e revoga todas as sessões; o log avisa para remover a flag.

### 4.4 Modelo de dados (Prisma — resumo)

Decisões de modelagem (Fase 4):
- **Textos editoriais** (sobre, hero, contato, rodapé) permanecem como `UiString` com as mesmas chaves do `ngx-translate` (os templates já usam `translate` e marcadores como `%YEARS%`); o admin oferece uma tela própria para editar essas chaves no contexto de cada seção.
- **Imagens** são uma URL (`assets/...` do build ou `/uploads/...`) com vínculo opcional a `Media`: o seed usa os assets atuais e o upload (Fase 7) só troca a URL.

Campos localizados usam o tipo `LocalizedText` = JSONB `{ "pt-BR": string, "en": string }` (validado por Zod; o front cai para `pt-BR` se a tradução faltar).

| Modelo | Campos principais |
|---|---|
| `User` | email (único), name, passwordHash, totpSecret (criptografado), totpEnabled, recoveryCodes (hash), failedLogins, lockedUntil, lastLoginAt |
| `Session` | id, userId, tokenHash, ip, userAgent, createdAt, lastSeenAt, expiresAt, revokedAt, twoFactorPending |
| `Locale` | code (`pt-BR`, `en`), name, enabled, isDefault |
| `UiString` | key (ex.: `app.menu.about`), locale, value — substitui `assets/i18n/*.json` |
| `Profile` (singleton) | name, avatarUrl (+ avatarMedia), birthDate (idade no hero), email, phone, location (L), resumeUrl (L), hireable, codeCard (bloco `const person` do hero: grupos de tecnologias + traits) |
| `SocialLink` | network (GITHUB, LINKEDIN, TELEGRAM, WHATSAPP, EMAIL, ...), url, handle, label, showInHero, showInContact, order, visible |
| `Section` | key (hero/about/experience/education/skills/projects/contact), visible, order, fileName (L), badge, color, language — substitui `workspace.data.ts` (abas da "IDE") |
| `Experience` | company, title (L), description (L), startDate, endDate?, location, logoMediaId, tags[], order, visible |
| `Education` | title (L), institution, period, topics (L[]), certificateUrl, order, visible |
| `Skill` | name, slug, category, iconUrl (+ iconMedia), featured, order, visible |
| `Project` | slug, name (L), description (L), role (L), features (L[]), tools (lista livre), codeUrl, demoUrl, coverUrl (+ coverMedia), featured, order, visible |
| `Media` | storageKey, originalName, mime, size, width, height, sha256 (dedupe), alt (L), variants (JSON: thumb/md/lg) |
| `SiteSetting` | key (`seo`, `theme`, `features`, `contact`, `analytics`), value JSONB validado por Zod por chave |
| `ContactMessage` | name, email, subject, message, locale, ipHash, userAgent, status (NEW/READ/ARCHIVED/SPAM), createdAt, readAt |
| `AuditLog` | userId, action (create/update/delete/login/...), entity, entityId, diff JSONB, ip, createdAt |
| `AnalyticsEvent` | type (pageview/section_view/click), path, target, referrerHost, locale, device, visitorHash (hash diário IP+UA+salt — sem cookies), createdAt |
| `AnalyticsDaily` | date, metric, dimension, count — agregado por job noturno; eventos brutos expiram após `ANALYTICS_RETENTION_DAYS` |

### 4.5 Seed com o conteúdo atual

Um script (`backend/prisma/scripts/extract-frontend-data.ts`, já removido) leu os dados **efetivamente usados** pelo front hoje e gera `seed-data/*.json`. Atenção às inconsistências encontradas:

- `personal.data`, `experience.data`, `projects.data` → usados de `src/app/shared/data/`.
- `educations.data` e `skills.data` → usados de `src/utils/data/` (existem cópias diferentes em `shared/data`, que estão mortas).
- Textos do "sobre", hero, contato etc. vêm de `assets/i18n/pt-BR.json` e `en.json` → viram `UiString` e campos de `Profile`.
- `workspace.data.ts` → vira `Section`.
- Imagens de `src/assets/` referenciadas pelo conteúdo → copiadas para o volume de uploads e registradas em `Media`.

O seed é **idempotente** (upsert) e só roda automaticamente se o banco estiver vazio. Critério de aceite: o site servido pela API fica **pixel-idêntico** ao atual.

### 4.6 Rotas

**Públicas** (somente `GET` + 2 `POST` controlados; respostas com `ETag` e `Cache-Control: public, max-age=60, stale-while-revalidate=600`):

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | liveness/readiness (checa DB) |
| GET | `/api/public/bootstrap?locale=pt-BR` | todo o conteúdo da home em **uma** chamada (perfil, seções, experiências, formação, skills, projetos, links, settings públicos) |
| GET | `/api/public/i18n/:locale` | UI strings no formato aninhado do `ngx-translate` |
| GET | `/api/public/seo?locale=` | meta tags (consumido pelo servidor do frontend) |
| POST | `/api/public/contact` | formulário de contato (honeypot + tempo mínimo de preenchimento + rate limit + Turnstile opcional) |
| POST | `/api/public/analytics` | eventos via `navigator.sendBeacon` (sem cookie, rate limit) |

**Auth**: `GET /api/auth/csrf`, `POST /api/auth/login`, `POST /api/auth/2fa`, `POST /api/auth/logout`, `GET /api/auth/me`.

**Admin** (`/api/admin/*` — exige sessão válida + 2FA concluído quando ativo + CSRF em métodos de escrita):

- CRUD + `PATCH /reorder` + `PATCH /:id/visibility`: `experiences`, `educations`, `skills`, `projects`, `social-links`, `sections`.
- `GET/PUT profile`, `GET/PUT settings/:key`.
- `ui-strings` (listar por chave com pt/en lado a lado, destacar faltantes, editar em lote), `locales`.
- `media` (upload multipart, listar, editar alt, excluir com verificação de uso).
- `messages` (listar/filtrar, marcar lida/arquivada/spam, excluir, exportar CSV).
- `analytics?days=1..730` — totais vs. período anterior, série diária, horas, seções, cliques, origem, países, dispositivos, navegadores, sistemas, idiomas e "ao vivo" (5 min). Dev: `npm run analytics:demo` gera dados fictícios (`-- --clear` apaga).
- `audit-logs` (paginado, filtros).
- `account` (trocar senha, ativar/desativar 2FA com QR code, gerar recovery codes), `sessions` (listar/revogar).
- `backup/export` (JSON com todo o conteúdo + manifest de mídias) e `backup/import` (com dry-run).

### 4.7 Segurança

- **Autenticação 100% via cookie (decisão do usuário)**: nenhum token de acesso (JWT ou similar) é entregue ao JavaScript nem guardado em `localStorage`/`sessionStorage`. O login responde apenas com `Set-Cookie` da sessão (httpOnly, inacessível ao JS) e o navegador o envia automaticamente; o único cookie legível pelo JS é o `XSRF-TOKEN`, que não autentica nada sozinho. Isso neutraliza roubo de sessão via XSS e, combinado com CSRF + `SameSite=Strict` + checagem de `Origin`, bloqueia requisições forjadas.
- **Fluxo**: `GET /api/auth/csrf` (emite `XSRF-TOKEN`) → `POST /api/auth/login` com header `X-XSRF-TOKEN` → backend cria sessão, **rotaciona** o token CSRF e devolve `Set-Cookie: __Host-sid=...` → (se 2FA ativo) sessão fica em estado `twoFactorPending` até `POST /api/auth/2fa` → `GET /api/auth/me` informa o usuário logado ao Angular → `POST /api/auth/logout` revoga a sessão no banco e expira os cookies.
- **Sessão**: cookie `__Host-sid` (httpOnly, Secure, SameSite=Strict, Path=/), token opaco aleatório, só o hash fica no banco. Expiração deslizante (`SESSION_TTL_HOURS`) + absoluta. Rotação do token no login e após 2FA.
- **CSRF**: `@fastify/csrf-protection` (double-submit assinado). O backend emite o cookie `XSRF-TOKEN` (legível por JS) e exige o header `X-XSRF-TOKEN` em POST/PUT/PATCH/DELETE — padrão nativo do `HttpClient` do Angular (`withXsrfConfiguration`).
- **Origin check**: escrita só é aceita se `Origin` (ou `Referer`) ∈ `CORS_ORIGINS`.
- **CORS**: allowlist exata de `CORS_ORIGINS`, `credentials: true`, sem curingas.
- **Helmet**: headers de segurança na API; CSP do site fica no nginx.
- **Login**: argon2id, mensagem genérica de erro, rate limit por IP e por e-mail, bloqueio progressivo após N falhas, registro em auditoria.
- **2FA**: TOTP (Google Authenticator, Aegis…), 10 recovery codes de uso único, segredo TOTP criptografado (AES-256-GCM com chave derivada de `SESSION_SECRET`/`TOTP_ENCRYPTION_KEY`).
- **Uploads**: tipo validado por magic bytes (não pela extensão), allowlist (jpg, png, webp, gif, svg sanitizado, pdf), limite de tamanho, nome = UUID, EXIF removido, SVG sanitizado; nginx serve `/uploads` com `Content-Security-Policy: sandbox` e `X-Content-Type-Options: nosniff`.
- **Conteúdo HTML** (parágrafos do "sobre"): sanitizado no backend com allowlist; Angular sanitiza de novo no `[innerHTML]`.
- **Proxy**: `trustProxy` restrito à rede do Docker para obter o IP real (rate limit e auditoria).
- **Auditoria**: toda escrita no admin gera `AuditLog` com diff.

### 4.8 Jobs

- Limpeza de sessões expiradas (de hora em hora).
- Agregação diária de métricas + expurgo de eventos brutos antigos.
- Expurgo de mensagens marcadas como SPAM após 30 dias.

---

## 5. Frontend

### 5.1 Migração do site público (sem mudança visual)

1. `core/api/portfolio.api.ts` — cliente HTTP tipado (tipos compartilhados gerados a partir dos schemas Zod do backend, exportados em `backend/src/contracts` e copiados/gerados no build).
2. `core/state/portfolio.store.ts` — store com **signals**; carrega `/api/public/bootstrap` no `provideAppInitializer` (já existe `initializeAppConfig`), recarrega ao trocar idioma.
3. Componentes (`hero-section`, `about`, `experience`, `education`, `skills`, `projects`, `contact`, `footer`, `navbar`, `command-palette`, `status-bar`) trocam o `import ... from '.../data/...'` por leitura do store. Templates permanecem iguais.
4. `WorkspaceService` passa a usar as `Section`s vindas da API (ordem/visibilidade controladas pelo admin).
5. `ngx-translate` passa a carregar de `/api/public/i18n/` (com fallback para os JSONs locais empacotados, caso a API falhe).
6. Estados de carregamento (skeleton discreto) e erro; modo manutenção exibido quando `features.maintenanceMode = true`.
7. Formulário de contato novo na seção `contato.sh`, mantendo o estilo de terminal.
8. Beacon de métricas (pageview, seção visualizada, cliques em links de contato/currículo) — respeita `Do Not Track`.
9. Remoção dos arquivos `src/utils/data/*` e `src/app/shared/data/*` (exceto tipos) depois que o seed estiver validado.

### 5.2 Painel `/admin` — projeto `painel/` (Angular 21 + PrimeNG 21 + Sakai)

- Projeto separado do site, criado a partir do template **Sakai 21** (PrimeNG). Os estilos do Sakai vêm de um submódulo git no repositório original (`sakai-assets`); aqui eles foram copiados como arquivos normais em `painel/src/assets`, sem submódulo.
- Servido em `/admin/` (`<base href="/admin/">`). Sem sessão, qualquer rota leva a `/admin/login` (guardando o destino em `?next=`); logado, `/admin` abre o início e `/admin/login` volta para ele.
- **Cliente da API tipado pelo Swagger**: `npm run api:generate` gera `src/app/core/api/schema.d.ts` (openapi-typescript) a partir de `/api/docs/json`; o `Api` deriva caminho, parâmetros, corpo e resposta desse arquivo — se a API mudar, o compilador aponta o que quebrou.
- Sessão por cookie httpOnly + CSRF (XSRF padrão do Angular); a sessão é conferida a cada 30 s e ao focar a aba; qualquer 401 leva ao login.
- MCP do PrimeNG configurado em `painel/.mcp.json` (`@primeng/mcp@21.1.10`), para consulta da documentação dos componentes.
- Telas: login, início, perfil (com editor do bloco de código), seções (arrastar), conteúdos (lista arrastável + formulário gerado por configuração), textos e traduções, mídia, mensagens, SEO e sitemap, configurações, usuários e sessões, segurança e rate limit, auditoria.
- Recorte de imagens em `p-dialog` (canvas próprio): proporção/tamanho por uso, PNG/WebP preservam transparência (JPEG não é oferecido quando há alfa).
- Aparência do painel (claro/escuro, cor, menu) fica salva no navegador (`localStorage`).

### 5.3 Container do frontend (sem nginx)

- Dockerfile multi-stage: `node:22-alpine` builda o Angular → imagem final `node:22-alpine` com `server/server.mjs` (Node puro, sem framework, ~80 linhas):
  - serve arquivos de `dist/browser` com `Cache-Control: immutable` para assets com hash e `no-cache` para `index.html`;
  - fallback de SPA para `index.html`;
  - para `index.html`, busca `/api/public/seo` em `http://backend:3000` (cache em memória de 60 s) e injeta `<title>`, `description`, Open Graph e `hreflang` — garantindo preview correto em LinkedIn/WhatsApp, que não executam JavaScript.
- Alternativa futura (fora do escopo inicial): Angular SSR (`@angular/ssr`), que exigiria revisar usos de `window`/`document` e do lottie.

---

## 6. Infraestrutura

### 6.1 nginx (entrada única) — `nginx/`

- `/` → `frontend:4000` · `/admin/` → `painel:4100` (`/admin` → 301 `/admin/`) · `/api/` → `backend:3000` · `/uploads/` → volume (read-only) · `/healthz` → 200.
- `absolute_redirect off`: redirecionamentos relativos preservam host/porta/esquema de quem acessou.
- `real_ip` a partir do proxy do Coolify; `limit_req` extra em `/api/auth/login` e `/api/public/contact`.
- gzip, `client_max_body_size` alinhado ao limite de upload, `server_tokens off`, headers de segurança, CSP inicialmente em **Report-Only** (validar lottie/highlight.js antes de tornar obrigatória).

### 6.2 `docker-compose.yml` (produção/Coolify)

Já criado na raiz. Variáveis mágicas do Coolify usadas:

| Variável | Uso |
|---|---|
| `SERVICE_FQDN_NGINX_80` | Coolify gera o domínio e roteia para a porta 80 do nginx |
| `SERVICE_URL_NGINX` | URL pública completa (`https://...`) → `PUBLIC_URL` e `CORS_ORIGINS` |
| `SERVICE_USER_POSTGRES` / `SERVICE_PASSWORD_POSTGRES` | credenciais do banco |
| `SERVICE_USER_ADMIN` / `SERVICE_PASSWORD_ADMIN` | usuário e senha iniciais do admin |
| `SERVICE_PASSWORD_64_SESSION` / `_CSRF` / `_ANALYTICS` | segredos fortes gerados automaticamente |
| `SERVICE_PASSWORD_64_SETTINGS` | chave que criptografa segredos guardados no banco (senha SMTP, segredo do Turnstile) |
| `ADMIN_EMAIL` | opcional. SMTP e Turnstile são configurados no painel `/admin`, não no Coolify |

> ⚠️ A semântica de `SERVICE_FQDN_*` (só host vs. URL com esquema) mudou entre versões do Coolify v4. O plano usa `SERVICE_URL_*` onde precisa de `https://`. Validar na primeira implantação (Fase 9).

### 6.3 Desenvolvimento (hot reload)

`docker-compose.dev.yml` sobe **a mesma topologia da produção** (nginx → frontend + painel + backend → database), mas com o código local montado nos containers:

| Serviço | Em dev | Hot reload |
|---|---|---|
| `nginx` | mesma `nginx.conf` da produção (montada), porta **8080** | editar a conf → `docker compose -f docker-compose.dev.yml exec nginx nginx -s reload` |
| `frontend` | `ng serve` (estágio `dev` do Dockerfile), `./frontend` montado | salvar `frontend/src/**` → recompila e o navegador recarrega (websocket passa pelo nginx) |
| `painel` | `ng serve --serve-path /admin/` (estágio `dev`), `./painel` montado | salvar `painel/src/**` → recompila e recarrega |
| `backend` | `tsx watch` (estágio `dev`), `./backend` montado | salvar `backend/src/**` → API reinicia em < 1 s |
| `database` | Postgres 17, exposto em **localhost:5433** (`DEV_DB_PORT`) | — |

- Subir: `docker compose -f docker-compose.dev.yml up --build` ou a task **"Dev: subir ambiente (hot reload)"** do VS Code (roda automaticamente ao abrir a pasta, após permitir tarefas automáticas).
- Acesso: http://localhost:8080 (site), http://localhost:8080/admin (painel), http://localhost:8080/api/docs (Swagger). Admin de dev: **admin@teste.local / admin123456**.
- `node_modules` dos containers fica em volumes próprios (binários Linux/musl); o `node_modules` da máquina continua servindo ao VS Code (IntelliSense/lint). Após mudar `package.json`: reiniciar o serviço (`npm install` roda no start).
- Mudou `schema.prisma`: task **"Dev: prisma migrate dev"** (ou `docker compose -f docker-compose.dev.yml exec backend npx prisma migrate dev --name <nome>`).
- Containers rodam como `node` (UID 1000 = usuário da máquina), então arquivos gerados (`src/generated`, `uploads`, `.angular`) pertencem ao usuário local.
- Validado: alteração em `backend/src` reinicia a API; alteração em `frontend/src` recompila e envia reload; handshake websocket via nginx (101); detecção de arquivos nativa (sem polling) no Docker Desktop.
- Alternativa sem Docker para front/back: `docker compose -f docker-compose.dev.yml up -d database` + `cd backend && npm run dev` + `cd frontend && npm start` (`proxy.conf.json` encaminha `/api` e `/uploads` para `localhost:3000`).

---

## 7. Fases de execução

Cada fase termina com commit(s) na branch `migracao` e um critério de aceite verificável.

### Fase 0 — Preparação ✅
- [x] Branch `migracao` criada a partir de `master`.
- [x] Plano, `docker-compose.yml`, `docker-compose.dev.yml`, `nginx/`, `backend/.env.production`, `backend/.env.development`.

### Fase 1 — Separação em pastas ✅
- [x] `git mv` de todo o projeto Angular para `frontend/` (preserva histórico): `src/`, `public/`, `angular.json`, `package*.json`, `tsconfig*.json`, `eslint.config.mjs`, `karma.conf.cjs`, `test.ts`, `tailwind.config.js`, `postcss.config.js`, `.postcssrc.json`, `.prettier.json`, `sonar-project.properties`.
- [x] `.editorconfig`, `.nvmrc` (Node 22) e `README.md` permanecem na raiz (valem para os dois projetos).
- [x] Removidos `Dockerfile`, `nginx.conf` e `default.conf` antigos do front (substituídos por `frontend/Dockerfile` na Fase 2 + `nginx/`).
- [x] `.gitignore` unificado na raiz (padrões sem `/` inicial, valendo para `frontend/` e `backend/`).
- **Aceite**: `cd frontend && npm run build` ✅ · `npm test` ✅ 66/66.
- Pendências **pré-existentes** (não causadas pela migração): 2 erros de lint `max-len` em `workspace.service.ts`; cobertura de branches 56% < meta 75%; o Chrome do Puppeteer não está baixado na máquina (rodar testes com `CHROME_BIN=/usr/bin/chromium npm test` ou `npx puppeteer browsers install chrome`).

### Fase 1.1 — Atualização para Angular 22 ✅
- [x] `ng update` incremental 20 → 21 → 22.3 (CLI, core, CDK) + `angular-eslint` 22, `ngx-lottie` 22, `@fortawesome/angular-fontawesome` 5, `typescript-eslint` 8.74; TypeScript 6.0.
- [x] Migrações oficiais aplicadas: templates com control flow (`@if`/`@for`), `ChangeDetectionStrategy.Eager` explícito (o padrão do v22 é OnPush), `provideHttpClient(withXhr())`, opções de bootstrap movidas para providers.
- [x] `ngx-toastr` removido (estava registrado mas sem uso; não tem versão para Angular 22). Para o admin, toasts próprios na Fase 8.
- [x] Correções: `@HostListener('window:scroll', ['$event'])` sem parâmetro no método; `baseUrl` removido do `tsconfig.json` (descontinuado no TS 6, sem uso).
- [x] Regra `prefer-on-push-component-change-detection` como `warn` até a Fase 5.
- **Aceite**: build ✅, lint sem erros ✅, renderização conferida em headless (desktop e mobile) ✅.
- Pendências: bundle inicial 1,07 MB excede o budget de aviso (1,05 MB) em 20 KB; `@ngx-translate` 17 → 18 e Tailwind 4.1 → 4.3 ficaram para depois (não bloqueiam).
- Migrar componentes para `OnPush` (adiado para a Fase 8).

### Fase 2 — Infraestrutura ✅
- [x] `frontend/Dockerfile` (estágios `dev` e produção) + `frontend/server/server.mjs` (Node puro: estáticos com cache por tipo, fallback de SPA, injeção de SEO entre `<!-- seo:start/end -->`, proteção a path traversal, `/healthz`) + `frontend/proxy.conf.json`.
- [x] `backend/Dockerfile` (estágios `dev` e produção multi-stage, usuário `node`, `prisma migrate deploy` no entrypoint) + `.dockerignore` em cada pasta.
- [x] `index.html` com as tags de SEO agrupadas entre marcadores; `npm run build` sem `--base-href ./` (necessário para rotas profundas como `/admin/...`).
- [x] nginx com suporte a websocket; CSP liberando Google Fonts (usado no `index.html`). Umami removido do projeto — métricas ficam só no admin (Fase 9).
- [x] `docker-compose.dev.yml` reescrito com hot reload + `.vscode/tasks.json`.
- **Aceite** ✅: simulação do Coolify (compose de produção com variáveis `SERVICE_*` fictícias) → 4 containers `healthy`; `/healthz`, `/api/health` (DB up), SPA em `/admin/*`, assets, headers de segurança e 403 para origem estranha via nginx. Dev: front e API respondendo em :8080 com hot reload confirmado.

### Fase 3 — Backend base ✅
- [x] Fastify 5 + TypeScript (ESM/NodeNext) + Zod 4 (`fastify-type-provider-zod`) + ESLint; Prisma 7 com `@prisma/adapter-pg`.
- [x] `config/env.ts`: carrega `.env.<NODE_ENV>` sem override, valida com Zod e encerra com mensagem clara se faltar algo.
- [x] Plugins: `security` (helmet com CSP mínima para JSON, CORS allowlist, cookie assinado, rate limit global, checagem de Origin/Referer em escrita), `errors` (respostas padronizadas, sem vazar detalhes em produção), `prisma`.
- [x] `GET /api/health` (200 com DB up / 503 com DB down); encerramento gracioso em SIGTERM.
- [x] `npm audit` zerado (override de `effect` ≥ 3.22.6, dependência transitiva da CLI do Prisma).
- **Aceite** ✅ (validação manual com `curl`, sem testes unitários): health 200/503, CORS nega origem estranha, POST sem Origin/origem estranha → 403, headers do helmet presentes.

### Fase 4 — Modelo de dados + seed ✅
- [x] `schema.prisma` completo (usuários, sessões, auditoria, idiomas, UI strings, mídia, perfil, links, seções, experiências, formação, skills, projetos, configurações, mensagens, métricas) + migration `init`.
- [x] `prisma/scripts/extract-frontend-data.ts` (removido na Fase 5): importava os próprios `.ts` do front e gerava `prisma/seed-data/*.json` (versionados). Sem avisos: 93 chaves de tradução nos dois idiomas, 26 skills com ícone.
- [x] Seed (`src/seed/`) roda **dentro da API na inicialização** quando o banco está vazio (`SEED_ON_EMPTY_DB`); transacional; com `--force` (`npm run db:seed -- --force` / `node dist/seed/cli.js --force`) só cria o que falta, nunca sobrescreve edições do admin.
- [x] Bootstrap do admin (argon2id) + `ADMIN_RESET_PASSWORD` com revogação de sessões e auditoria.
- **Aceite** ✅: dev e simulação do Coolify populam 2 idiomas, 186 UI strings, perfil, 6 links, 7 seções, 6 experiências, 13 cursos, 26 skills, 4 projetos, 5 configurações; reinício não duplica; reset de senha verificado; admin de produção = `<SERVICE_USER_ADMIN>@<domínio>`.

### Fase 5 — API pública + front consumindo ✅
- [x] `GET /api/public/bootstrap` (todo o conteúdo visível, campos localizados crus `{pt-BR, en}`, datas `yyyy-MM-dd`), `GET /api/public/i18n/:locale` (árvore de UI strings com fallback pt-BR) e `GET /api/public/seo?locale=` — todos com ETag + `Cache-Control: no-cache` (304 quando nada mudou).
- [x] Front: `core/state/portfolio.store.ts` (signals; carregado no app initializer antes da 1ª renderização; visões localizadas recalculam ao trocar o idioma) e `core/i18n/api-translate.loader.ts` (UI strings da API, com fallback para `assets/i18n` se a API cair).
- [x] Componentes lendo o store: hero (bloco `const person` gerado do `codeCard` do perfil — cada grupo guarda as linhas, como no layout original), sobre, experiências, formação, skills, projetos, contato, rodapé, navbar, paleta. Abas, ordem das seções na home e numeração dos títulos vêm das seções do admin; paleta de comandos e dica podem ser desligadas pelas `features`.
- [x] Tela de erro estilo terminal quando a API está indisponível (botão de recarregar).
- [x] Dados estáticos do front (`shared/data`, `utils/data`, `skill-image`) e o script de extração removidos — a fonte passa a ser o banco (seed em `prisma/seed-data/*.json`).
- **Aceite** ✅: screenshots de página inteira do build anterior × atual, com a mesma API — desktop pt-BR, desktop en e mobile pt-BR **idênticos pixel a pixel**; bloco de código do hero idêntico ao original; console limpo (desktop e mobile).
- Diferença intencional: os links de WhatsApp/Telegram usam a URL cadastrada (o WhatsApp do hero perdeu o `?text=Hello`; editável no admin).
- Pendências: `education.component.spec.ts` e `experience.component.spec.ts` ainda importam os dados estáticos removidos (testes fora do escopo por ora); migração dos componentes para `OnPush` adiada para a Fase 8, junto com o admin.

### Fase 6 — Autenticação e segurança ✅
- [x] Sessão por cookie httpOnly (`__Host-sid` em produção, `sid` em dev), token opaco (só o SHA-256 no banco), expiração por inatividade e absoluta; CSRF double-submit assinado (`XSRF-TOKEN` → `X-XSRF-TOKEN`, HMAC com `CSRF_SECRET` sobre o id da sessão); origin-check mantido.
- [x] Login com bloqueio por conta (tentativas/minutos editáveis no painel), tempo constante para usuário inexistente, rehash automático, auditoria de login/logout/falhas.
- [x] **2FA descartado** a pedido (migration `remove_two_factor`).
- [x] **Rate limit próprio e configurável no painel** (regras global/login/contato/admin/upload, janela e máximo por IP, allowlist com CIDR, contadores ao vivo, liberar IP), com efeito imediato; nginx fica como barreira de borda folgada.
- [x] Swagger em `/api/docs` (dev e produção; `API_DOCS_ENABLED=false` desliga), gerado dos schemas Zod; o "Try it out" envia o token CSRF automaticamente.

### Fase 7 — API do admin ✅
- [x] Usuários (sem perfis de permissão) e **sessões ativas por usuário**: listar com dispositivo/IP/horários, encerrar uma ou todas; encerrar a do próprio navegador desloga na hora. `/auth/session` (sem 401) usado pelo painel para conferir a sessão a cada 30 s e ao focar a aba.
- [x] CRUD com reordenação: experiências, formação, skills, projetos, links sociais; perfil (inclui o bloco de código do hero), seções, textos/traduções, configurações por chave (validadas), mensagens, auditoria, dashboard.
- [x] Mídia: tipo detectado pelo conteúdo, SVG ativo recusado, dedupe por SHA-256, "em uso em", exclusão protegida.
- [x] `POST /api/public/contact` (honeypot, rate limit "contato") — o formulário no site público entra na Fase 9.
- [x] **Sitemap e robots.txt** gerados do conteúdo (lastmod = última edição, hreflang), configuráveis no painel; nginx publica `/sitemap.xml` e `/robots.txt`.

### Fase 8 — Painel `/admin` ✅
- [x] Angular standalone + lazy (`/admin`), OnPush + signals, layout próprio (sem navbar/rodapé do site), `noindex`.
- [x] Telas: login, painel, perfil, seções, conteúdos (lista arrastável + formulário gerado por configuração), textos e traduções, mídia, mensagens, SEO e sitemap (com prévia), configurações, usuários e sessões, segurança e rate limit, auditoria.
- [x] **Recorte de imagens** antes do upload (canvas próprio): proporções por uso (foto 1:1, logo/ícone, capa 16:9, compartilhamento 1200×630), redução em etapas, PNG/WebP mantêm transparência (JPEG nem é oferecido quando a imagem tem alfa), prévia sobre xadrez e tamanho final.
- **Aceite** ✅: tour automático em todas as telas com console limpo; teste com dois navegadores (A encerra a sessão de B → B vai para o login; A encerra a própria → desloga); PNG transparente recortado e enviado continua RGBA com cantos alfa 0.

### Fase 8.1 — Painel separado (Angular 21 + PrimeNG/Sakai) ✅
- [x] Painel movido para o projeto `painel/` (5º container), com o template Sakai 21; o painel antigo (Tailwind, dentro do site) foi removido do `frontend/`.
- [x] Cliente tipado gerado do Swagger; nginx roteia `/admin/` para o painel; compose de dev e produção com o novo serviço.
- **Aceite** ✅: tour automático nas 17 telas com console limpo; sem sessão `/admin` → login; logado `/admin` e `/admin/login` → início; dois navegadores (A encerra as outras sessões → B vai para o login no foco; A encerra a própria → login); PNG transparente recortado continua com alfa 0 nos cantos; imagem de produção do painel testada (redirect, SPA, cache, `noindex`, path traversal → 400).

### Fase 9 — Contato, métricas, SEO, manutenção
- [ ] Formulário de contato + notificação SMTP opcional; beacon de métricas + dashboard; injeção de SEO no servidor do front; modo manutenção; tema.
- **Aceite**: preview correto no LinkedIn/WhatsApp (debugger de OG); métricas aparecendo no dashboard.

### Fase 10 — Hardening, testes e deploy
- [ ] CSP de Report-Only → enforce; revisão de segurança (`/security-review`); (opcional) retomar testes unitários/E2E.
- [ ] Deploy no Coolify a partir da branch, validação das variáveis mágicas, backup agendado do Postgres (backup de banco de serviço do Coolify ou tarefa agendada com `pg_dump`) e do volume `uploads`.
- [ ] README atualizado (dev, deploy, recuperação de senha do admin).
- **Aceite**: produção no ar, admin acessível com as credenciais geradas pelo Coolify, PR `migracao → master`.

---

## 8. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Diferença visual após migrar dados para a API | Fase 5 com comparação de screenshots; seed extrai exatamente os dados em uso |
| Site fora do ar se a API cair | `ngx-translate` com fallback local; nginx/front continuam servindo; healthchecks + `restart: unless-stopped` |
| Perda de uploads/banco | Volumes nomeados + backup agendado (Fase 10) + export JSON no admin |
| XSS via SVG/HTML do admin | Sanitização no backend + CSP `sandbox` em `/uploads` + sanitização do Angular |
| Variáveis mágicas do Coolify diferentes da versão instalada | Validação explícita na Fase 10; `env.ts` falha cedo com mensagem clara |
| CSP quebrar lottie/highlight.js | Começar em Report-Only e ajustar antes de aplicar |

---

## 9. Pontos ainda em aberto (não bloqueiam as Fases 1–5)

1. **SMTP** para notificação de mensagens: qual provedor (Resend, Brevo, SES, Gmail SMTP)? Sem SMTP, as mensagens ficam apenas na caixa de entrada do admin.
2. **Cloudflare Turnstile** no formulário de contato: usar ou ficar só com honeypot + rate limit?
3. **Domínio** final no Coolify (para testar Open Graph e cookies `__Host-`).
4. **Currículo**: continuar com link do Google Drive ou hospedar o PDF via upload (um por idioma)?
5. **Blog** (`blog.interface.ts` existe mas não é usado): incluir no admin agora ou deixar para depois?
