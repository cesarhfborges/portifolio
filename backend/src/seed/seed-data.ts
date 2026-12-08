import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { localizedList, localizedText } from '../lib/localized.js';

/**
 * Lê e valida backend/prisma/seed-data/*.json (fonte do conteúdo inicial; gerados uma vez a
 * partir do front estático na migração). O diretório é relativo ao cwd:
 * /app no container, backend/ na máquina.
 */
const SEED_DIR = resolve(process.cwd(), 'prisma/seed-data');

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const network = z.enum([
  'GITHUB', 'LINKEDIN', 'STACKOVERFLOW', 'TELEGRAM', 'WHATSAPP', 'EMAIL',
  'TWITTER', 'INSTAGRAM', 'YOUTUBE', 'WEBSITE', 'OTHER',
]);

const schemas = {
  locales: z.array(z.object({
    code: z.string(), name: z.string(), enabled: z.boolean(), isDefault: z.boolean(), order: z.number().int(),
  })),
  'ui-strings': z.record(z.string(), z.record(z.string(), z.string())),
  profile: z.object({
    name: z.string(),
    avatarUrl: z.string().nullable(),
    birthDate: isoDate.nullable(),
    email: z.string(),
    phone: z.string().nullable(),
    location: localizedText,
    resumeUrl: localizedText.nullable(),
    hireable: z.boolean(),
    fullName: z.string().nullable().default(null),
    resumePhotoUrl: z.string().nullable().default(null),
    gender: localizedText.nullable().default(null),
    resumeSummary: localizedText.nullable().default(null),
    resumeExtra: localizedText.nullable().default(null),
    codeCard: z.object({
      groups: z.array(z.object({ key: z.string(), lines: z.array(z.array(z.string())).min(1) })),
      traits: z.array(z.string()),
    }),
  }),
  'social-links': z.array(z.object({
    network, url: z.string(), handle: z.string().nullable(), label: z.string().nullable(),
    showInHero: z.boolean(), showInContact: z.boolean(), showInResume: z.boolean().default(false),
    order: z.number().int(), visible: z.boolean(),
  })),
  sections: z.array(z.object({
    key: z.string(), fileKey: z.string(), labelKey: z.string(), badge: z.string(),
    color: z.string(), language: z.string(), order: z.number().int(), visible: z.boolean(),
  })),
  experiences: z.array(z.object({
    company: z.string(), title: localizedText, description: localizedText.nullable(),
    startDate: isoDate, endDate: isoDate.nullable(), location: z.string().nullable(),
    logoUrl: z.string().nullable(), tags: z.array(z.string()), highlights: localizedList.nullable().default(null),
    showInResume: z.boolean().default(true), order: z.number().int(), visible: z.boolean(),
  })),
  educations: z.array(z.object({
    title: localizedText, institution: z.string(), period: z.string(), topics: localizedList,
    certificateUrl: z.string().nullable(), kind: z.enum(['ACADEMIC', 'COURSE', 'CERTIFICATION', 'OTHER']).default('COURSE'),
    showInResume: z.boolean().default(true), order: z.number().int(), visible: z.boolean(),
  })),
  skills: z.array(z.object({
    name: z.string(), slug: z.string(), category: z.string().nullable(), iconUrl: z.string().nullable(),
    featured: z.boolean(), order: z.number().int(), visible: z.boolean(),
  })),
  projects: z.array(z.object({
    slug: z.string(), name: localizedText, description: localizedText, role: localizedText,
    features: localizedList.nullable(), tools: z.array(z.string()), codeUrl: z.string().nullable(),
    demoUrl: z.string().nullable(), coverUrl: z.string().nullable(), featured: z.boolean(),
    order: z.number().int(), visible: z.boolean(),
  })),
  settings: z.record(z.string(), z.record(z.string(), z.unknown())),
} as const;

type Schemas = typeof schemas;
export type SeedData = { [K in keyof Schemas]: z.infer<Schemas[K]> };

export function loadSeedData(dir = SEED_DIR): SeedData {
  const entries = Object.entries(schemas).map(([name, schema]) => {
    const file = join(dir, `${name}.json`);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
      throw new Error(`seed: não foi possível ler ${file}: ${(err as Error).message}`, { cause: err });
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`seed: ${name}.json inválido: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    }
    return [name, parsed.data];
  });
  return Object.fromEntries(entries) as SeedData;
}
