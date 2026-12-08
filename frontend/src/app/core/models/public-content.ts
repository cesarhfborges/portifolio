/** Contrato de GET /api/public/bootstrap (ver backend/src/modules/public/public.service.ts). */

export type LocaleCode = 'pt-BR' | 'en';

/** Campo localizado: pt-BR sempre presente; en pode faltar (cai no pt-BR). */
export type Localized<T = string> = { 'pt-BR': T } & Partial<Record<LocaleCode, T>>;

export type SocialNetwork =
  | 'GITHUB' | 'LINKEDIN' | 'STACKOVERFLOW' | 'TELEGRAM' | 'WHATSAPP' | 'EMAIL'
  | 'TWITTER' | 'INSTAGRAM' | 'YOUTUBE' | 'WEBSITE' | 'OTHER';

export interface CodeCard {
  /** cada grupo guarda as linhas do código; uma linha só = exibida inline */
  groups: { key: string; lines: string[][] }[];
  traits: string[];
}

export interface PublicProfile {
  name: string;
  avatarUrl: string | null;
  /** "yyyy-MM-dd" */
  birthDate: string | null;
  email: string;
  phone: string | null;
  location: Localized;
  resumeUrl: Localized | null;
  hireable: boolean;
  codeCard: CodeCard;
}

export interface PublicSocialLink {
  id: string;
  network: SocialNetwork;
  url: string;
  handle: string | null;
  label: string | null;
  showInHero: boolean;
  showInContact: boolean;
}

export interface PublicSection {
  key: string;
  fileKey: string;
  labelKey: string;
  badge: string;
  color: string;
  language: string;
}

export interface PublicExperience {
  id: string;
  company: string;
  title: Localized;
  description: Localized | null;
  startDate: string;
  endDate: string | null;
  location: string | null;
  logoUrl: string | null;
  tags: string[];
}

/** ACADEMIC = formação acadêmica (seção própria); demais = cursos complementares */
export type EducationKind = 'ACADEMIC' | 'COURSE' | 'CERTIFICATION' | 'OTHER';

export interface PublicEducation {
  id: string;
  kind: EducationKind;
  title: Localized;
  institution: string;
  period: string;
  topics: Localized<string[]>;
  certificateUrl: string | null;
}

export interface PublicSkill {
  id: string;
  name: string;
  slug: string;
  category: string | null;
  iconUrl: string | null;
  featured: boolean;
}

export interface PublicProject {
  id: string;
  slug: string;
  name: Localized;
  description: Localized;
  role: Localized;
  features: Localized<string[]> | null;
  tools: string[];
  codeUrl: string | null;
  demoUrl: string | null;
  coverUrl: string | null;
  featured: boolean;
}

export interface SiteFeatures {
  maintenanceMode?: boolean;
  maintenanceMessage?: Localized;
  commandPalette?: boolean;
  tipToast?: boolean;
}

/** Estado do modo manutenção para quem fez a requisição. */
export interface MaintenanceState {
  active: boolean;
  /** true = visitante tem sessão no painel e vê o site mesmo em manutenção */
  preview: boolean;
  message?: Localized;
}

/** Identidade do site (painel → Configurações → Identidade do site). */
export interface PublicBranding {
  siteName: string;
  shortName: string;
  logoUrl: string | null;
  iconUrl: string;
  themeColor: string;
  iconsVersion: string;
}

/** Turnstile do formulário de contato (null = desligado). */
export interface PublicTurnstile {
  siteKey: string;
  action: string;
}

export interface PublicContent {
  maintenance?: MaintenanceState;
  profile: PublicProfile;
  socialLinks: PublicSocialLink[];
  sections: PublicSection[];
  experiences: PublicExperience[];
  educations: PublicEducation[];
  skills: PublicSkill[];
  projects: PublicProject[];
  locales: { code: LocaleCode; name: string; isDefault: boolean }[];
  settings: {
    features: SiteFeatures;
    theme: Record<string, unknown>;
    contact: { formEnabled: boolean };
    resume?: { mode: 'generated' | 'external' };
    turnstile?: PublicTurnstile | null;
    branding?: PublicBranding;
  };
}
