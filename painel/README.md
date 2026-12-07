# Painel do portfólio (`/admin`)

Angular 21 + PrimeNG 21, a partir do template [Sakai](https://github.com/primefaces/sakai-ng) (MIT, ver `LICENSE.md`).
Projeto independente do site: só conversa com a API (`/api`), cujo contrato está no Swagger (`/api/docs`).

## Rodando

- **Com a stack de dev** (recomendado): `docker compose -f docker-compose.dev.yml up` na raiz → http://localhost:8080/admin
- **Só o painel, fora do Docker**: com a stack de dev no ar, `npm start` → http://localhost:4300/admin/ (o `proxy.conf.json` manda `/api` e `/uploads` para `localhost:8080`).

## Tipos da API

`npm run api:generate` regenera `src/app/core/api/schema.d.ts` a partir de `http://localhost:8080/api/docs/json`
(outra origem: `API_DOCS_URL=... npm run api:generate`). O cliente `Api` (`src/app/core/api/api.ts`) usa esse arquivo
para tipar caminho, parâmetros, corpo e resposta de cada chamada: depois de mudar a API, regenere e rode `npm run typecheck`.

## Estrutura

- `src/assets/` — estilos do Sakai (no repositório original são um submódulo git; aqui estão copiados).
- `src/app/layout/` — layout do Sakai (topo, menu lateral, configurador de cores/tema).
- `src/app/core/` — API, sessão (guards + interceptor), avisos/confirmações, campos de formulário, recorte de imagens.
- `src/app/pages/` — telas. Experiências, formação, skills, projetos e links sociais usam uma lista e um formulário
  genéricos descritos em `pages/content/configs.ts`.
- `server/server.mjs` — servidor estático de produção (Node puro) em `/admin`.

## MCP do PrimeNG

`.mcp.json` registra o servidor MCP oficial (`@primeng/mcp@21.1.10`), que dá ao assistente acesso à documentação dos
componentes PrimeNG 21.
