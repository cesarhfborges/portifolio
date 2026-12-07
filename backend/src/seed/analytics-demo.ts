/**
 * Dados FICTÍCIOS de analytics para ver os gráficos em desenvolvimento.
 *   npm run analytics:demo            → gera ~90 dias de acessos
 *   npm run analytics:demo -- --clear → apaga TODO o analytics (brutos e agregados)
 * Recusa rodar com NODE_ENV=production.
 */
import { createHash } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';
import { env, isProduction } from '../config/env.js';

if (isProduction) {
  console.error('analytics:demo não roda em produção.');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
const clear = process.argv.includes('--clear');

const pick = <T>(items: [T, number][]): T => {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [v, w] of items) if ((r -= w) <= 0) return v;
  return items[0]![0];
};

const DEVICES: [{ device: string; os: string; browser: string }, number][] = [
  [{ device: 'desktop', os: 'Windows', browser: 'Chrome' }, 30],
  [{ device: 'desktop', os: 'macOS', browser: 'Chrome' }, 8],
  [{ device: 'desktop', os: 'macOS', browser: 'Safari' }, 6],
  [{ device: 'desktop', os: 'Linux', browser: 'Firefox' }, 5],
  [{ device: 'desktop', os: 'Windows', browser: 'Edge' }, 7],
  [{ device: 'mobile', os: 'Android', browser: 'Chrome' }, 22],
  [{ device: 'mobile', os: 'iOS', browser: 'Safari' }, 14],
  [{ device: 'mobile', os: 'Android', browser: 'Samsung Internet' }, 3],
  [{ device: 'tablet', os: 'iOS', browser: 'Safari' }, 3],
];
const REFERRERS: [string | null, number][] = [[null, 45], ['google.com', 20], ['linkedin', 14], ['linkedin.com', 8], ['github.com', 7], ['bing.com', 2], ['t.co', 2], ['whatsapp', 2]];
const COUNTRIES: [string, number][] = [['BR', 80], ['PT', 5], ['US', 6], ['DE', 2], ['AR', 2], ['CA', 2], ['GB', 2], ['JP', 1]];
const SECTIONS: [string, number][] = [['about', 90], ['experience', 70], ['skills', 60], ['education', 45], ['projects', 50], ['contact', 35]];
const CLICKS: [string, number][] = [
  ['hero:resume', 25], ['hero:github', 14], ['hero:linkedin', 16], ['contact:copy-email', 8], ['contact:email', 6], ['contact:whatsapp', 9],
  ['navbar:nav-projects', 10], ['navbar:nav-experience', 8], ['projects:github', 7], ['statusbar:palette', 5], ['palette:resume', 3], ['statusbar:lang', 6], ['contact:form-send', 3],
];

try {
  if (clear) {
    const [a, b] = await Promise.all([prisma.analyticsEvent.deleteMany({}), prisma.analyticsDaily.deleteMany({})]);
    console.log(`Analytics apagado: ${a.count} eventos, ${b.count} linhas agregadas.`);
  } else {
    const events: Prisma.AnalyticsEventCreateManyInput[] = [];
    const now = Date.now();
    for (let day = 89; day >= 0; day--) {
      const weekday = new Date(now - day * 86_400_000).getUTCDay();
      const trend = 1 + (89 - day) / 90; // crescimento ao longo do período
      const visitors = Math.round((weekday === 0 || weekday === 6 ? 8 : 18) * trend * (0.6 + Math.random() * 0.8));
      for (let v = 0; v < visitors; v++) {
        const hour = pick([[9, 6], [10, 8], [11, 8], [14, 9], [15, 8], [16, 7], [19, 6], [20, 7], [21, 6], [22, 4], [8, 3], [13, 5], [23, 2], [1, 1], [7, 2], [17, 6], [18, 5], [12, 4]]);
        const start = now - day * 86_400_000 - ((new Date(now).getUTCHours() - (hour + 3) + 24) % 24) * 3_600_000 - Math.random() * 3_600_000;
        if (start > now) continue;
        const ua = pick(DEVICES);
        const base = {
          path: '/',
          locale: Math.random() < 0.85 ? 'pt-BR' : 'en',
          country: pick(COUNTRIES),
          ...ua,
          visitorHash: createHash('sha256').update(`demo-${day}-${v}-${Math.random()}`).digest('hex'),
        };
        let t = start;
        const pages = Math.random() < 0.25 ? 2 : 1;
        for (let p = 0; p < pages; p++) events.push({ ...base, type: 'PAGEVIEW', referrerHost: p === 0 ? pick(REFERRERS) : null, createdAt: new Date((t += 5_000)) });
        for (const [section, weight] of SECTIONS) if (Math.random() * 100 < weight) events.push({ ...base, type: 'SECTION_VIEW', target: section, createdAt: new Date((t += 15_000)) });
        const clicks = Math.random() < 0.55 ? 1 + Math.floor(Math.random() * 3) : 0;
        for (let c = 0; c < clicks; c++) events.push({ ...base, type: 'CLICK', target: pick(CLICKS), createdAt: new Date((t += 20_000)) });
      }
    }
    await prisma.analyticsDaily.deleteMany({}); // reagrega na próxima consulta
    const { count } = await prisma.analyticsEvent.createMany({ data: events });
    console.log(`${count} eventos fictícios criados (90 dias). Apague com: npm run analytics:demo -- --clear`);
  }
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
