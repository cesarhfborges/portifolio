# Plano — Currículo gerado pelo sistema (PDF dinâmico)

> Objetivo: trocar o link fixo do Google Drive (`Profile.resumeUrl`) por um PDF
> **gerado na hora a partir do banco**, no layout do modelo
> [`docs/curriculo/modelo-curriculo.pdf`](docs/curriculo/modelo-curriculo.pdf). Qualquer alteração feita no painel
> (perfil, experiências, formações, contatos) aparece no próximo download.


> **Status (2026-12-08): implementado.** Decisões tomadas na implementação:
> - Formação acadêmica virou **seção própria no site** (`academic`, arquivo `formacao.toml`) e no painel
>   (menu "Formação acadêmica"); a seção antiga passou a ser **"Cursos complementares"** (cursos,
>   certificações e outras capacitações — `Education.kind`).
> - Foto do currículo é campo do **perfil** (`Profile.resumePhotoUrl`, recorte 3:4 no painel), não da configuração.
> - Os dados do modelo entram por migration (bancos existentes) e pelo seed (bancos novos).
> - Cliques no botão seguem medidos pelo analytics do site (sem registro extra no servidor, para não contar em dobro).
> - Painel → **Currículo (PDF)**: modo, campos exibidos, blocos/ordem, rodapé, nome do arquivo e prévia ao vivo.

---

## 1. Decisão: gerar na API (não no front)

| Opção | Prós | Contras |
|---|---|---|
| **API + pdfmake (recomendada)** | Um só gerador, usado pelo site **e** pelo painel; JS puro (roda no `node:22-alpine` sem Chromium); texto selecionável (ATS lê); cache por ETag; independe do template do site | Layout descrito em JSON (não em HTML/CSS) |
| API + Puppeteer/Chromium | Layout em HTML/CSS | +300 MB na imagem, Chromium no Alpine, mais RAM/CPU por PDF |
| Front (jsPDF/pdfmake no navegador) | Nada no backend | Lógica presa ao template do site — contraria a decisão de poder trocar o frontend só remapeando endpoints; painel teria de duplicar o gerador; bundle maior |

**Escolha:** endpoint no backend com **pdfmake** (fonte Roboto embutida — a mesma
família visual do modelo). O site e o painel só apontam para a URL.

---

## 2. Mapeamento modelo → dados (lacunas)

| Bloco do PDF | Fonte hoje | Lacuna / mudança |
|---|---|---|
| Título "Currículo" e títulos das seções | — | Chaves `resume.*` em `UiString` (pt-BR/en), como o resto dos textos de UI |
| Nome completo | `Profile.name` = "César Borges" | **Novo** `Profile.fullName` ("César Henrique Ferreira Borges") |
| Sexo | — | **Novo** `Profile.gender` (LocalizedText, opcional) |
| Data de nascimento, telefone, e-mail | `Profile.birthDate/phone/email` | Formatar `22/07/1990` e `(61) 99150-8973` |
| GitHub / LinkedIn | `SocialLink` (GITHUB, LINKEDIN) | Exibir URL sem `https://`; nova flag `showInResume` |
| Foto | `Profile.avatarUrl` = `assets/cesar-borges.png` (**arquivo do build do front**, o backend não enxerga) | Gerador só aceita `/uploads/...` (lê do `UPLOAD_DIR`); seed passa a copiar a foto para uploads; sem foto válida → bloco sem foto |
| Parágrafo de resumo | — (o "Sobre" do site é outro texto, com HTML) | **Novo** `Profile.resumeSummary` (LocalizedText, texto puro) |
| Formação acadêmica | `Education` (só cursos) | **Novo** enum `Education.kind`: `ACADEMIC`, `COURSE`, `CERTIFICATION`, `OTHER` |
| Formação técnica (curso + tópicos) | `Education` + `topics` | `kind = COURSE`; tópicos viram as linhas "- ..." |
| Certificações / Outras capacitações | — | `kind = CERTIFICATION` / `OTHER` |
| Outros conhecimentos | — | **Novo** `Profile.resumeExtra` (LocalizedText) |
| Experiência: empresa, função, período | `Experience.company/title/startDate/endDate` | Período `MM/AAAA - atual` |
| Experiência: bullets "Linguagens:", "DB:"… | `description` (texto único) | **Novo** `Experience.highlights` `{ "pt-BR": string[], "en": string[] }` |
| Rodapé "21 de maio de 2024 - Brasília, DF, Brasil" + "Baixar versão atualizada" | `Profile.location`, `seo.canonicalUrl` | Data = **última alteração do conteúdo** (não "agora", para o PDF/ETag ficarem estáveis); link aponta para a URL pública do PDF |

Itens que aparecem no site mas talvez não devam ir para o currículo (ou o
contrário): flag **`showInResume`** em `Experience`, `Education` e `SocialLink`
(padrão `true`), independente de `visible`.

---

## 3. Fases

### Fase 1 — Banco (Prisma)
1. Migration `resume_fields`:
   - `Profile`: `fullName String?`, `gender Json?`, `resumeSummary Json?`, `resumeExtra Json?`.
   - `enum EducationKind { ACADEMIC COURSE CERTIFICATION OTHER }`; `Education.kind` (default `COURSE`), `Education.showInResume`.
   - `Experience.highlights Json?`, `Experience.showInResume`.
   - `SocialLink.showInResume`.
   - `Profile.resumeUrl` **permanece** (modo "link externo", ver Fase 2).
2. Nova chave de `SiteSetting` **`resume`** (Zod em `settings.schemas.ts`):
   ```ts
   {
     mode: 'generated' | 'external',      // external = usa Profile.resumeUrl (comportamento atual)
     show: { photo, gender, birthDate, phone, email, socials, summary, extra: boolean },
     sections: Array<'academic'|'courses'|'certifications'|'other'|'extra'|'experience'>, // ordem e quais entram
     coursesShowTopics: boolean,
     footerLocation: LocalizedText,       // vazio = Profile.location
     footerDownloadLink: boolean,
     fileName: LocalizedText,             // ex.: "Curriculo - Cesar Henrique Ferreira Borges"
   }
   ```
   Data de nascimento, sexo e telefone ficam **configuráveis** porque o PDF é público.
3. Seed: preencher com o conteúdo do modelo (resumo, formações acadêmicas,
   certificações, outras capacitações, "outros conhecimentos", highlights das 6
   experiências), corrigindo de passagem:
   - cursos **duplicados** no modelo (Web Designer e Algoritmos aparecem 2×) — entram uma vez;
   - erros de digitação do PDF ("profssional", "Certifed", "Cerfcação", "Interface Gráfca", "Sevices", "frebase", "Técnologias");
   - nomes já diferentes no banco ("CooperSystem (Banco do brasil)", "PlatoFlex Embreagens") — manter o do banco.
4. Seed adiciona as `UiString` `resume.*` em pt-BR e en.

### Fase 2 — Backend: gerador e rotas
Novo módulo `backend/src/modules/resume/`:
- `resume.data.ts` — `loadResumeData(prisma, locale)`: busca perfil/experiências/formações/links com `showInResume`, aplica `pick()` do idioma (fallback pt-BR), formata datas/telefone, calcula `lastModified` = maior `updatedAt` envolvido.
- `resume.document.ts` — função pura `buildDocDefinition(data, strings, settings)` → definição do pdfmake replicando o modelo: título centralizado grande; "Informações pessoais" com foto à direita; parágrafo; listas com bullet e sub-itens "- tópico"; blocos de experiência; rodapé pequeno centralizado com link.
- `resume.service.ts` — gera o `Buffer`; **cache em memória** por `hash(dados + settings + strings + idioma)` (poucos KB, invalidação natural: mudou o conteúdo, mudou o hash).
- Rotas:
  - `GET /api/public/resume/:locale` → `application/pdf`, `Content-Disposition: attachment; filename*=UTF-8''...`, ETag forte + `Cache-Control: no-cache` (reuso de `lib/http-cache.ts`, adaptando para `Buffer`). Com `mode = external` responde **302** para `Profile.resumeUrl` — o front não precisa saber o modo.
  - `?inline=1` → `Content-Disposition: inline` (visualizar no navegador).
  - `GET /api/admin/resume/preview/:locale` (autenticado) → mesmo PDF ignorando o cache, para a pré-visualização do painel.
- Rate limit: novo bucket **`resume`** em `RATE_LIMIT_BUCKETS` (geração custa CPU), editável no painel como os demais.
- Métrica: registrar `CLICK` com `target = "resume"` no servidor (conta downloads mesmo vindos de link direto/LinkedIn), respeitando as mesmas regras de DNT/hash de visitante.
- Swagger: resposta `application/pdf` (binário) documentada; painel regenera tipos com `npm run api:generate`.
- Dependências: `pdfmake` (+ tipos). Fontes Roboto (Regular/Medium/Italic) em `backend/assets/fonts/` — o Dockerfile já copia `assets/`, sem mudança na imagem.
- `nginx`: nada novo (já repassa `/api`); conferir `gzip_types` (PDF não precisa de gzip).

### Fase 3 — Painel
1. **Perfil**: campos `fullName`, `gender`, `resumeSummary`, `resumeExtra` (pt-BR/en). Campo "URL do currículo" só aparece no modo externo.
2. **Experiências**: editor de lista `highlights` por idioma (chips/linhas, reordenáveis) + toggle "Exibir no currículo".
3. **Formações**: select `kind` (Acadêmica / Curso / Certificação / Outra), filtro por tipo na listagem, toggle "Exibir no currículo".
4. **Links sociais**: toggle "Exibir no currículo".
5. **Nova página "Currículo"** (menu lateral):
   - formulário da setting `resume` (modo, o que mostrar, ordem das seções com drag-and-drop, rodapé, nome do arquivo);
   - pré-visualização em `<iframe>` do `/api/admin/resume/preview/:locale` com troca de idioma e botão "Atualizar";
   - botão "Baixar PDF".
6. Textos `resume.*` editáveis na tela de UI strings já existente.

### Fase 4 — Site (frontend)
- `portfolio.store.ts`: `resume` passa a ser `/api/public/resume/${idiomaAtual}` (sempre; o backend decide entre gerar ou redirecionar).
- `hero-section.component.html`: manter o botão, com `download` e sem `target="_blank"` quando for o PDF gerado; métrica de clique continua.
- `command-palette.component.ts`: ação "Currículo" usa a mesma URL.
- Trocar de idioma no site troca o idioma do PDF.

### Fase 5 — Validação (sem testes unitários, conforme combinado)
- `typecheck` + `lint` + `build` em backend, painel e frontend.
- `curl -I /api/public/resume/pt-BR` → 200, `application/pdf`, ETag; repetir com `If-None-Match` → 304.
- `pdftotext` no PDF gerado e conferir todas as seções/ordem contra o modelo; abrir o PDF e comparar visualmente (fonte, foto, quebras de página — evitar bloco de experiência partido entre páginas com `unbreakable`).
- Editar uma experiência no painel → novo download já reflete (ETag muda).
- `mode = external` → 302 para o link antigo.
- Tour headless no site e no painel com console limpo.
- Build Docker de produção do backend (fontes presentes, sem dependência nativa nova).

---

## 4. Arquivos impactados

- `backend/prisma/schema.prisma` + nova migration
- `backend/prisma/seed-data/{profile,experiences,educations,social-links,settings,ui-strings}.json`, `backend/src/seed/seed-data.ts`
- `backend/src/modules/settings/settings.schemas.ts` (setting `resume`, bucket `resume`)
- `backend/src/modules/resume/*` (novo), registro em `backend/src/app.ts`
- `backend/src/modules/admin/site.routes.ts` e `content.routes.ts` (novos campos)
- `backend/src/modules/public/public.service.ts` (expor URL/modo se necessário)
- `backend/assets/fonts/*`, `backend/package.json`
- `painel/src/app/pages/{profile,content,settings}` + nova página `resume`
- `frontend/src/app/core/state/portfolio.store.ts`, `hero-section.component.html`, `command-palette.component.ts`

---

## 5. Pontos em aberto (decisão do usuário)

1. **Privacidade**: data de nascimento, sexo e telefone no PDF **público** — exibir por padrão ou só deixar a opção no painel? (O plano deixa configurável; sugestão: telefone sim, sexo/data de nascimento desligados por padrão.)
2. **Versão em inglês**: hoje os textos "en" das experiências/formações são cópias do pt-BR. Traduzir no seed ou deixar para o painel?
3. **Modo externo**: manter a opção de link do Google Drive como alternativa ou remover `resumeUrl` de vez?
4. **Título do arquivo/cargo**: o modelo se chama "Programador Sênior" no nome do arquivo — usar o `title` da experiência atual automaticamente ou um campo fixo?
