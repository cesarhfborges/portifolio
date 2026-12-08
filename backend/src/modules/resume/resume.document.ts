import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { pick } from '../../lib/localized.js';
import type { ResumeSection } from '../settings/settings.schemas.js';
import type { ResumeData, ResumeEducation } from './resume.data.js';

/**
 * Layout do currículo (modelo: docs/curriculo/modelo-curriculo.pdf).
 * Função pura: dados resolvidos → definição do pdfmake.
 */

const TEXT = '#000000';
const MUTED = '#333333';
const SUB_INDENT = 10;

const heading = (text: string): Content => ({ text: `${text}:`, style: 'heading' });

/** "- texto" com recuo deslocado: a linha quebrada alinha com o texto, não com o traço. */
const dashItem = (text: string, top = 0, color?: string): Content => ({
  columns: [
    { width: 7, text: '-' },
    { width: '*', text },
  ],
  columnGap: 0,
  margin: [SUB_INDENT, top, 0, 0],
  ...(color ? { color } : {}),
});

/** "Curso X - Instituição" + "- tópico" por linha (lista com marcador, como no modelo). */
function educationList(items: ResumeEducation[], withTopics: boolean): Content {
  return {
    ul: items.map((e) => {
      const title = [e.title, e.institution].filter(Boolean).join(' - ');
      const topics = withTopics ? e.topics : [];
      return topics.length
        ? { stack: [title, ...topics.map((t) => dashItem(t, 0, MUTED))] }
        : title;
    }),
    margin: [0, 0, 0, 14],
  };
}

function personalBlock(d: ResumeData, photo: string | null): Content {
  const s = d.settings.show;
  const line = (label: string, value: string | null) => (value ? { text: [`${label}: `, value] } : null);
  const lines = [
    line(d.strings.name, d.fullName),
    s.gender ? line(d.strings.gender, d.gender) : null,
    s.birthDate ? line(d.strings.birthDate, d.birthDate) : null,
    s.phone ? line(d.strings.phone, d.phone) : null,
    s.email ? line(d.strings.email, d.email) : null,
    ...(s.socials ? d.socials.map((l) => ({ text: [`${l.label}: `, { text: l.text, link: l.url }] })) : []),
  ].filter((x): x is { text: string[] } => !!x);

  return {
    columns: [
      { width: '*', stack: [heading(d.strings.personal), ...lines] },
      ...(photo ? [{ width: 82, image: photo, fit: [82, 104] as [number, number], margin: [0, 16, 0, 0] as [number, number, number, number] }] : []),
    ],
    columnGap: 16,
    margin: [0, 0, 0, 28],
  };
}

function experienceBlock(d: ResumeData): Content[] {
  if (!d.experiences.length) return [];
  return [
    heading(d.strings.experience),
    ...d.experiences.map(
      (e): Content => ({
        unbreakable: true,
        stack: [
          `${d.strings.company.toUpperCase()}: ${e.company}`,
          `${d.strings.role.toUpperCase()}: ${e.title}`,
          `${d.strings.period.toUpperCase()}: ${e.start} - ${e.end ?? d.strings.present}`,
          ...e.highlights.map((h) => dashItem(h, 2)),
        ],
        margin: [SUB_INDENT, 0, 0, 10],
      }),
    ),
  ];
}

function section(d: ResumeData, key: ResumeSection): Content[] {
  switch (key) {
    case 'summary':
      return d.summary ? [{ text: d.summary, margin: [0, 0, 0, 28] }] : [];
    case 'academic':
      return d.academic.length ? [heading(d.strings.academic), educationList(d.academic, false)] : [];
    case 'courses':
      return d.courses.length ? [heading(d.strings.courses), educationList(d.courses, d.settings.courseTopics)] : [];
    case 'certifications':
      return d.certifications.length ? [heading(d.strings.certifications), educationList(d.certifications, false)] : [];
    case 'other':
      return d.other.length ? [heading(d.strings.other), educationList(d.other, false)] : [];
    case 'extra':
      return d.extra ? [{ text: [`${d.strings.extra}: `, d.extra], margin: [0, 0, 0, 28] }] : [];
    case 'experience':
      return experienceBlock(d);
  }
}

function footer(d: ResumeData): Content[] {
  const location = pick(d.settings.footerLocation, d.locale)?.trim() || d.location;
  const out: Content[] = [];
  if (d.settings.footerDate) out.push({ text: [d.updatedAt, location].filter(Boolean).join(' - '), style: 'footer', margin: [0, 24, 0, 2] });
  if (d.settings.downloadLink) out.push({ text: d.strings.download, link: d.downloadUrl, style: 'footer' });
  return out;
}

export function buildResumeDocument(d: ResumeData, photo: string | null): TDocumentDefinitions {
  return {
    pageSize: 'A4',
    pageMargins: [50, 40, 50, 40],
    info: { title: `${d.strings.title} - ${d.fullName}`, author: d.fullName, subject: d.strings.title, creator: 'portfolio' },
    language: d.locale,
    content: [
      { text: d.strings.title, style: 'title' },
      personalBlock(d, d.settings.show.photo ? photo : null),
      ...d.settings.sections.flatMap((key) => section(d, key)),
      ...footer(d),
    ],
    defaultStyle: { font: 'Roboto', fontSize: 10.5, lineHeight: 1.15, color: TEXT },
    styles: {
      title: { fontSize: 30, alignment: 'center', margin: [0, 0, 0, 22] },
      heading: { fontSize: 14.5, margin: [0, 0, 0, 3] },
      footer: { fontSize: 7.5, alignment: 'center', color: MUTED },
    },
  };
}
