# Portfólio — César Borges

Site pessoal em [chfb.com.br](https://chfb.com.br) com painel de administração próprio.
Todo o conteúdo (perfil, experiências, formação, skills, projetos, textos em pt-BR/en, SEO,
identidade visual) é editado pelo painel em `/admin` e servido por uma API.

<p align="center">
  <img src="docs/screenshots/site-home.webp" alt="Página inicial do portfólio" width="900"/>
</p>

## Arquitetura

Cinco containers, orquestrados pelo [Coolify](https://coolify.io) em produção:

| Pasta | Container | O que é |
|---|---|---|
| `nginx/` | `nginx` | Entrada única: roteia `/`, `/admin`, `/api`, `/uploads`, ícones e manifest |
| `frontend/` | `frontend` | Site público (Angular), servido por um servidor Node próprio que injeta o SEO |
| `painel/` | `painel` | Painel `/admin` (Angular 21 + PrimeNG 21, template Sakai) |
| `backend/` | `backend` | API Fastify + Prisma, documentada em Swagger (`/api/docs`) |
| — | `database` | PostgreSQL |

O painel consome a API por tipos gerados do Swagger (`npm run api:generate` em `painel/`),
então trocar o template do site é questão de remapear os endpoints.

Detalhes e decisões em [`PLANO_IMPLEMENTACAO.md`](PLANO_IMPLEMENTACAO.md).

## Desenvolvimento local (Docker)

Dev é um espelho da produção, com hot reload nos três apps.

```bash
cp backend/.env.example backend/.env          # uma vez; o .env não vai para o git
docker compose -f docker-compose.dev.yml up --build
```

| O quê | Endereço |
|---|---|
| Site | http://localhost:8080 |
| Painel | http://localhost:8080/admin |
| API (Swagger) | http://localhost:8080/api/docs |
| Postgres | `localhost:5433` (usuário/senha/banco `portfolio`) |

**Login do painel em dev** (criado pelo `backend/.env.example`; só vale localmente):

- E-mail: `admin@teste.local`
- Senha: `admin123456`

> Em produção o admin inicial vem do Coolify (`SERVICE_USER_ADMIN` / `SERVICE_PASSWORD_ADMIN`), nunca destes valores.

## Painel `/admin`

<p align="center">
  <img src="docs/screenshots/painel-dashboard.webp" alt="Início do painel" width="900"/>
</p>

- **Conteúdo:** perfil, seções da home, experiências, formação, skills, projetos (com ordenação
  por arrastar), links sociais, textos da interface em pt-BR/en e biblioteca de mídia com recorte
  (PNG mantém a transparência).
- **Contato:** caixa de entrada das mensagens do formulário do site; aviso por e-mail opcional (SMTP).
- **Site:** SEO e sitemap/robots, modo manutenção, cores, recursos (paleta de comandos, dicas).
- **Identidade:** nome, logo e ícone do site — favicon, ícones de iPhone/Android e
  `manifest.webmanifest` são gerados automaticamente; fundo e textos do login do painel.
- **Segurança:** usuários e sessões por dispositivo, rate limit configurável, bloqueio de login,
  Cloudflare Turnstile no login e no contato, auditoria de todas as alterações.

<p align="center">
  <img src="docs/screenshots/painel-projetos.webp" alt="Lista de projetos no painel" width="440"/>
  <img src="docs/screenshots/painel-configuracoes.webp" alt="Configurações do painel" width="440"/>
</p>

<p align="center">
  <img src="docs/screenshots/painel-login.webp" alt="Login do painel" width="600"/>
</p>

## Configuração e segurança

- **Ambiente:** nenhum arquivo `.env` é versionado nem entra nas imagens. Em dev, use
  `backend/.env` (cópia do `.env.example`); em produção, só as variáveis do Coolify
  (lista comentada em [`docker-compose.yml`](docker-compose.yml)).
- **Segredos no banco:** senha do SMTP e chave secreta do Turnstile são configuradas no painel,
  só de escrita, e guardadas cifradas (AES-256-GCM com `SETTINGS_ENCRYPTION_KEY`).
- **Login:** sessão em cookie `httpOnly` + proteção CSRF; nenhum token fica acessível ao JavaScript.
- **Emergência:** `TURNSTILE_DISABLED=true` no Coolify desliga a verificação do Turnstile caso uma
  chave errada bloqueie o login.

## Produção (Coolify)

O Coolify faz o build de cada imagem a partir do `docker-compose.yml` e gera as senhas pelas
variáveis mágicas `SERVICE_PASSWORD_*` / `SERVICE_PASSWORD_64_*`. Migrações do banco rodam
sozinhas na subida da API, e o conteúdo inicial é importado quando o banco está vazio.

## Stack

Angular · PrimeNG (Sakai) · Tailwind CSS · Fastify · Prisma · PostgreSQL · Zod · sharp ·
Nodemailer · nginx · Docker · Coolify · Cloudflare Turnstile
