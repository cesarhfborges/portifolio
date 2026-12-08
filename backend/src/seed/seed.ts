import type { PrismaClient } from '../generated/prisma/client.js';
import { loadSeedData, type SeedData } from './seed-data.js';

export interface SeedResult {
  skipped: boolean;
  counts: Record<string, number>;
}

const date = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

/** O banco "tem conteúdo" quando o perfil existe — é o primeiro registro que o seed cria. */
export async function hasContent(prisma: PrismaClient): Promise<boolean> {
  return (await prisma.profile.count()) > 0;
}

/**
 * Popula o conteúdo inicial do portfólio a partir de prisma/seed-data.
 *
 * Seguro por construção:
 *  - sem `force`, não faz nada se o banco já tiver conteúdo;
 *  - com `force`, só CRIA o que falta (nunca sobrescreve nem apaga o que foi
 *    editado no admin). Listas sem chave natural (links, experiências, formação)
 *    só são preenchidas se a tabela estiver vazia.
 * Tudo numa transação: ou entra o seed inteiro, ou nada.
 */
export async function seedContent(prisma: PrismaClient, opts: { force?: boolean; data?: SeedData } = {}): Promise<SeedResult> {
  if (!opts.force && (await hasContent(prisma))) return { skipped: true, counts: {} };

  const data = opts.data ?? loadSeedData();
  const counts: Record<string, number> = {};

  await prisma.$transaction(
    async (tx) => {
      for (const l of data.locales) {
        await tx.locale.upsert({ where: { code: l.code }, create: l, update: {} });
      }
      counts['locales'] = data.locales.length;

      const strings = Object.entries(data['ui-strings']).flatMap(([localeCode, map]) =>
        Object.entries(map).map(([key, value]) => ({ key, localeCode, value })),
      );
      counts['uiStrings'] = (await tx.uiString.createMany({ data: strings, skipDuplicates: true })).count;

      const p = data.profile;
      await tx.profile.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          name: p.name,
          avatarUrl: p.avatarUrl,
          birthDate: date(p.birthDate),
          email: p.email,
          phone: p.phone,
          location: p.location,
          resumeUrl: p.resumeUrl ?? undefined,
          hireable: p.hireable,
          codeCard: p.codeCard,
          fullName: p.fullName,
          resumePhotoUrl: p.resumePhotoUrl,
          gender: p.gender ?? undefined,
          resumeSummary: p.resumeSummary ?? undefined,
          resumeExtra: p.resumeExtra ?? undefined,
        },
        update: {},
      });
      counts['profile'] = 1;

      for (const s of data.sections) {
        await tx.section.upsert({ where: { key: s.key }, create: s, update: {} });
      }
      counts['sections'] = data.sections.length;

      if ((await tx.socialLink.count()) === 0) {
        counts['socialLinks'] = (await tx.socialLink.createMany({ data: data['social-links'] })).count;
      }

      if ((await tx.experience.count()) === 0) {
        counts['experiences'] = (
          await tx.experience.createMany({
            data: data.experiences.map((e) => ({
              ...e,
              description: e.description ?? undefined,
              highlights: e.highlights ?? undefined,
              startDate: date(e.startDate)!,
              endDate: date(e.endDate),
            })),
          })
        ).count;
      }

      if ((await tx.education.count()) === 0) {
        counts['educations'] = (await tx.education.createMany({ data: data.educations })).count;
      }

      counts['skills'] = (await tx.skill.createMany({ data: data.skills, skipDuplicates: true })).count;

      counts['projects'] = (
        await tx.project.createMany({
          data: data.projects.map((pr) => ({ ...pr, features: pr.features ?? undefined })),
          skipDuplicates: true,
        })
      ).count;

      for (const [key, value] of Object.entries(data.settings)) {
        await tx.siteSetting.upsert({ where: { key }, create: { key, value: value as object }, update: {} });
      }
      counts['settings'] = Object.keys(data.settings).length;
    },
    { timeout: 30_000 },
  );

  return { skipped: false, counts };
}

/**
 * Textos de interface novos (adicionados ao código depois do primeiro deploy) entram no banco
 * a cada inicialização. Só CRIA chaves que faltam: nunca sobrescreve o que foi editado no painel.
 */
export async function ensureUiStrings(prisma: PrismaClient, data: SeedData = loadSeedData()): Promise<number> {
  const locales = await prisma.locale.findMany({ select: { code: true } });
  const known = new Set(locales.map((l) => l.code));
  const strings = Object.entries(data['ui-strings'])
    .filter(([localeCode]) => known.has(localeCode))
    .flatMap(([localeCode, map]) => Object.entries(map).map(([key, value]) => ({ key, localeCode, value })));
  return (await prisma.uiString.createMany({ data: strings, skipDuplicates: true })).count;
}
