/**
 * Extrai o conteúdo ATUAL do frontend (arquivos .ts de dados, i18n e valores fixos
 * de componentes) para backend/prisma/seed-data/*.json — a fonte do seed.
 *
 * Uso (na máquina, com node_modules do frontend instalado):
 *   cd backend && npx tsx prisma/scripts/extract-frontend-data.ts
 *
 * Roda uma vez na migração (Fase 4). Depois que o frontend passar a ler da API
 * (Fase 5) e os arquivos de dados forem removidos, os JSON gerados aqui seguem
 * como fonte do seed. Fontes usadas = exatamente o que os componentes importam hoje:
 *   - shared/data: personal, experience, projects, workspace
 *   - utils/data: educations, skills (as cópias em shared/data são código morto)
 *   - assets/i18n/{pt-BR,en}.json
 *   - hero-section.component.ts: bloco de código "person" (valores fixos)
 *   - index.html: meta tags de SEO
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { personalData } from '../../../frontend/src/app/shared/data/personal.data.ts';
import { experiences } from '../../../frontend/src/app/shared/data/experience.data.ts';
import { projects } from '../../../frontend/src/app/shared/data/projects.data.ts';
import { HERO_FILE, WORKSPACE_FILES } from '../../../frontend/src/app/shared/data/workspace.data.ts';
import { educationsData } from '../../../frontend/src/utils/data/educations.data.ts';
import { skillsData } from '../../../frontend/src/utils/data/skills.data.ts';
import { skillsImage } from '../../../frontend/src/utils/helpers/skill-image.ts';

const here = dirname(fileURLToPath(import.meta.url));
const FRONT = resolve(here, '../../../frontend/src');
const OUT = resolve(here, '../seed-data');

type Locale = 'pt-BR' | 'en';
type Localized<T = string> = Record<Locale, T>;
const both = <T>(value: T): Localized<T> => ({ 'pt-BR': value, en: value });

const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Data local → "yyyy-MM-dd" (sem conversão de fuso, igual ao que o front exibe). */
const isoDate = (d?: Date) =>
  d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;

function write(name: string, data: unknown) {
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify(data, null, 2) + '\n');
  const count = Array.isArray(data) ? `${data.length} itens` : 'objeto';
  console.log(`  ✔ ${name}.json (${count})`);
}

/** { app: { menu: { about: "Sobre" } } } → { "app.menu.about": "Sobre" } */
function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(out, flatten(v as Record<string, unknown>, key));
    else out[key] = String(v);
  }
  return out;
}

const metaContent = (html: string, attr: string, name: string) =>
  html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`))?.[1] ?? null;

mkdirSync(OUT, { recursive: true });
console.log(`Extraindo conteúdo de ${FRONT}\n→ ${OUT}\n`);

// ---------------------------------------------------------------------------
// Idiomas e textos de interface
// ---------------------------------------------------------------------------
write('locales', [
  { code: 'pt-BR', name: 'Português', enabled: true, isDefault: true, order: 0 },
  { code: 'en', name: 'English', enabled: true, isDefault: false, order: 1 },
]);

const i18n = {
  'pt-BR': flatten(JSON.parse(readFileSync(join(FRONT, 'assets/i18n/pt-BR.json'), 'utf8'))),
  en: flatten(JSON.parse(readFileSync(join(FRONT, 'assets/i18n/en.json'), 'utf8'))),
};
const missingEn = Object.keys(i18n['pt-BR']).filter((k) => !(k in i18n.en));
const missingPt = Object.keys(i18n.en).filter((k) => !(k in i18n['pt-BR']));
if (missingEn.length || missingPt.length) {
  console.warn(`  ⚠ chaves sem tradução — en: [${missingEn.join(', ')}] pt-BR: [${missingPt.join(', ')}]`);
}
write('ui-strings', i18n);

// ---------------------------------------------------------------------------
// Perfil (+ bloco de código do hero, hoje fixo em hero-section.component.ts)
// ---------------------------------------------------------------------------
write('profile', {
  name: personalData.name,
  avatarUrl: personalData.profile,
  birthDate: '1990-07-22',
  email: personalData.email,
  phone: personalData.phone,
  location: both(personalData.address),
  resumeUrl: both(personalData.resume),
  hireable: true,
  codeCard: {
    groups: [
      { key: 'coding', items: ['JavaScript', 'TypeScript', 'PHP', 'Java', 'Python'] },
      {
        key: 'frameworks',
        items: ['Angular', 'React', 'React Native', 'Vue', 'Laravel', 'Spring Boot', 'Quarkus', 'Node', 'Express', 'Next.js', 'NestJS'],
      },
      { key: 'databases', items: ['MySQL', 'MariaDB', 'MongoDB', 'PostgreSQL', 'Firebase', 'SQLServer', 'Oracle', 'SQLite'] },
      { key: 'cache', items: ['Redis', 'Memcached'] },
      {
        key: 'tools',
        items: ['Postman', 'Insomnia', 'SoapUI', 'Mockoon', 'JMeter', 'Power BI', 'DBeaver', 'Appwrite', 'Supabase', 'PocketBase', 'Socket.IO'],
      },
    ],
    traits: ['hardWorker', 'quickLearner', 'problemSolver'],
  },
});

// ---------------------------------------------------------------------------
// Links sociais (hero: github, linkedin, e-mail, whatsapp, telegram;
// chips do contato: github, linkedin, stackoverflow)
// ---------------------------------------------------------------------------
const phoneDigits = personalData.phone.replace(/\D/g, '');
write('social-links', [
  { network: 'GITHUB', url: personalData.github, handle: personalData.github.split('/').pop(), showInHero: true, showInContact: true },
  { network: 'LINKEDIN', url: personalData.linkedIn, handle: null, showInHero: true, showInContact: true },
  { network: 'EMAIL', url: `mailto:${personalData.email}`, handle: personalData.email, showInHero: true, showInContact: false },
  { network: 'WHATSAPP', url: `https://wa.me/${phoneDigits}`, handle: personalData.phone, showInHero: true, showInContact: false },
  { network: 'TELEGRAM', url: `https://t.me/${personalData.telegram}`, handle: personalData.telegram, showInHero: true, showInContact: false },
  { network: 'STACKOVERFLOW', url: personalData.stackOverflow, handle: null, showInHero: false, showInContact: true },
].map((link, order) => ({ ...link, label: null, order, visible: true })));

// ---------------------------------------------------------------------------
// Seções (abas da "IDE")
// ---------------------------------------------------------------------------
write('sections', [HERO_FILE, ...WORKSPACE_FILES].map((f, order) => ({
  key: f.id,
  fileKey: f.file,
  labelKey: f.label,
  badge: f.badge,
  color: f.color,
  language: f.language,
  order,
  visible: true,
})));

// ---------------------------------------------------------------------------
// Experiências, formação, skills, projetos
// ---------------------------------------------------------------------------
write('experiences', experiences.map((e, order) => ({
  company: e.company,
  title: both(e.title),
  description: null,
  startDate: isoDate(e.duration.from),
  endDate: isoDate(e.duration.to),
  location: null,
  logoUrl: null,
  tags: [],
  order,
  visible: true,
})));

write('educations', educationsData.map((e, order) => ({
  title: both(e.title),
  institution: e.institution,
  period: e.duration,
  topics: both(e.topics ?? []),
  certificateUrl: null,
  order,
  visible: true,
})));

const missingIcons: string[] = [];
write('skills', skillsData.map((name, order) => {
  const icon = skillsImage(name) || null;
  if (!icon || !existsSync(join(FRONT, icon))) missingIcons.push(name);
  return { name, slug: slugify(name), category: null, iconUrl: icon, featured: false, order, visible: true };
}));
if (missingIcons.length) console.warn(`  ⚠ skills sem ícone no build: ${missingIcons.join(', ')}`);

write('projects', projects.map((p, order) => ({
  slug: slugify(p.name),
  name: both(p.name),
  description: both(p.description),
  role: both(p.role),
  features: null,
  tools: p.tools,
  codeUrl: p.code || null,
  demoUrl: p.demo || null,
  coverUrl: p.image || null,
  featured: order < 4,
  order,
  visible: true,
})));

// ---------------------------------------------------------------------------
// Configurações (SEO a partir do index.html + padrões)
// ---------------------------------------------------------------------------
const indexHtml = readFileSync(join(FRONT, 'index.html'), 'utf8');
const title = indexHtml.match(/<title>([^<]*)<\/title>/)?.[1] ?? personalData.name;
write('settings', {
  seo: {
    title: both(metaContent(indexHtml, 'property', 'og:title') ?? title),
    description: both(metaContent(indexHtml, 'property', 'og:description') ?? ''),
    keywords: [],
    image: metaContent(indexHtml, 'property', 'og:image'),
    siteName: both(metaContent(indexHtml, 'property', 'og:site_name') ?? title),
    canonicalUrl: metaContent(indexHtml, 'property', 'og:url'),
    robots: 'index, follow',
  },
  theme: {
    primaryColor: '#ec4899',
    accentColor: '#16f2b3',
    defaultLocale: 'pt-BR',
  },
  features: {
    maintenanceMode: false,
    maintenanceMessage: both(''),
    commandPalette: true,
    tipToast: true,
  },
  contact: {
    formEnabled: true,
    notifyEmail: personalData.email,
  },
  analytics: {
    enabled: true,
    retentionDays: 90,
    respectDoNotTrack: true,
  },
});

console.log('\nConcluído.');
