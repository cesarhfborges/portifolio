import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { localizedList, localizedText } from '../../lib/localized.js';
import { fromDay, isoDay, toDay } from '../../lib/schemas.js';
import { crudRoutes } from './crud.js';
import { Prisma } from '../../generated/prisma/client.js';

const text = (max = 200) => z.string().trim().min(1).max(max);
const optText = (max = 500) => z.string().trim().max(max).nullable();
/** URL absoluta (https://...) ou caminho do próprio site (/uploads/..., assets/...) */
const urlOrPath = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^(https?:\/\/|\/|assets\/)/.test(v), 'Use uma URL http(s) ou um caminho do site (/uploads/...)')
  .nullable();
const slug = z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use letras minúsculas, números e hífens');
const tags = z.array(z.string().trim().min(1).max(60)).max(50);

export const experienceInput = z.object({
  company: text(),
  title: localizedText,
  description: localizedText.nullable(),
  startDate: isoDay,
  endDate: isoDay.nullable(),
  location: optText(120),
  logoUrl: urlOrPath,
  tags,
  /** tópicos do currículo em PDF ("Linguagens: ...", "DB: ...") */
  highlights: localizedList.nullable(),
  showInResume: z.boolean(),
  visible: z.boolean(),
});

export const EDUCATION_KINDS = ['ACADEMIC', 'COURSE', 'CERTIFICATION', 'OTHER'] as const;

export const educationInput = z.object({
  /** ACADEMIC = formação acadêmica (seção própria no site); demais = cursos/certificações */
  kind: z.enum(EDUCATION_KINDS),
  title: localizedText,
  institution: text(),
  /** ano ou período (ex.: 2023, 2015–2019); pode ficar vazio */
  period: z.string().trim().max(40),
  topics: localizedList,
  certificateUrl: urlOrPath,
  showInResume: z.boolean(),
  visible: z.boolean(),
});

export const skillInput = z.object({
  name: text(80),
  slug,
  category: optText(60),
  iconUrl: urlOrPath,
  featured: z.boolean(),
  visible: z.boolean(),
});

export const projectInput = z.object({
  slug,
  name: localizedText,
  description: localizedText,
  role: localizedText,
  features: localizedList.nullable(),
  tools: tags,
  codeUrl: urlOrPath,
  demoUrl: urlOrPath,
  coverUrl: urlOrPath,
  featured: z.boolean(),
  visible: z.boolean(),
});

export const SOCIAL_NETWORKS = [
  'GITHUB', 'LINKEDIN', 'STACKOVERFLOW', 'TELEGRAM', 'WHATSAPP', 'EMAIL',
  'TWITTER', 'INSTAGRAM', 'YOUTUBE', 'WEBSITE', 'OTHER',
] as const;

export const socialLinkInput = z.object({
  network: z.enum(SOCIAL_NETWORKS),
  url: z.string().trim().min(1).max(500).regex(/^(https?:|mailto:|tel:)/, 'Use http(s):, mailto: ou tel:'),
  handle: optText(120),
  label: optText(80),
  showInHero: z.boolean(),
  showInContact: z.boolean(),
  showInResume: z.boolean(),
  visible: z.boolean(),
});

const emptyToNull = (v: unknown) => (v === '' ? null : v);
const nullEmpty = <T extends Record<string, unknown>>(d: T) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, emptyToNull(v)]));
/** Colunas Json anuláveis precisam de Prisma.DbNull no lugar de null. */
const jsonNull = (fields: string[]) => (d: Record<string, unknown>) => {
  const out = nullEmpty(d);
  for (const f of fields) if (out[f] === null) out[f] = Prisma.DbNull;
  return out;
};

/** Rotas de conteúdo ordenável do portfólio. */
export const contentRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(
    crudRoutes({
      entity: 'Experience',
      label: 'experiências',
      delegate: (a) => a.prisma.experience,
      input: experienceInput,
      toDb: (d) => {
        const out: Record<string, unknown> = jsonNull(['description', 'highlights'])(d);
        if (d.startDate !== undefined) out['startDate'] = fromDay(d.startDate);
        if (d.endDate !== undefined) out['endDate'] = d.endDate ? fromDay(d.endDate) : null;
        return out;
      },
      fromDb: (r) => ({
        ...r,
        startDate: toDay(r['startDate'] as Date),
        endDate: r['endDate'] ? toDay(r['endDate'] as Date) : null,
      }),
    }),
    { prefix: '/experiences' },
  );

  await app.register(
    crudRoutes({
      entity: 'Education',
      label: 'formação',
      delegate: (a) => a.prisma.education,
      input: educationInput,
      // período vazio é válido (formação acadêmica sem ano): não vira null
      toDb: (d) => ({ ...nullEmpty(d), ...(d.period !== undefined ? { period: d.period } : {}) }),
    }),
    { prefix: '/educations' },
  );
  await app.register(
    crudRoutes({ entity: 'Skill', label: 'skills', delegate: (a) => a.prisma.skill, input: skillInput, toDb: nullEmpty }),
    { prefix: '/skills' },
  );
  await app.register(
    crudRoutes({ entity: 'Project', label: 'projetos', delegate: (a) => a.prisma.project, input: projectInput, toDb: jsonNull(['features']) }),
    { prefix: '/projects' },
  );
  await app.register(
    crudRoutes({ entity: 'SocialLink', label: 'links sociais', delegate: (a) => a.prisma.socialLink, input: socialLinkInput, toDb: nullEmpty }),
    { prefix: '/social-links' },
  );
};
