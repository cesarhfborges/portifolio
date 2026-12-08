import { z } from 'zod';
import { env } from '../../config/env.js';
import { localizedText } from '../../lib/localized.js';

/** Regra de rate limit: no máximo `max` requisições por IP a cada `windowSeconds`. */
export const rateLimitRule = z.object({
  max: z.number().int().min(1).max(100_000),
  windowSeconds: z.number().int().min(1).max(86_400),
});
export type RateLimitRule = z.infer<typeof rateLimitRule>;

export const RATE_LIMIT_BUCKETS = ['global', 'login', 'contact', 'admin', 'upload', 'resume'] as const;
export type RateLimitBucket = (typeof RATE_LIMIT_BUCKETS)[number];

const ipOrCidr = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F:.]+(\/\d{1,3})?$/, 'IP ou faixa CIDR inválida');

export const securitySettings = z.object({
  rateLimit: z.object({
    enabled: z.boolean(),
    rules: z.object({
      /** toda a API */
      global: rateLimitRule,
      /** POST /api/auth/login (tentativas, certas ou erradas) */
      login: rateLimitRule,
      /** POST /api/public/contact */
      contact: rateLimitRule,
      /** rotas /api/admin e /api/auth autenticadas */
      admin: rateLimitRule,
      /** uploads de mídia */
      upload: rateLimitRule,
      /** GET /api/public/resume (gerar o PDF custa CPU) */
      resume: rateLimitRule,
    }),
    /** IPs/faixas que nunca são limitados (ex.: o seu IP fixo) */
    allowList: z.array(ipOrCidr).max(50),
  }),
  loginLockout: z.object({
    /** senhas erradas seguidas até bloquear a conta */
    maxAttempts: z.number().int().min(1).max(100),
    lockMinutes: z.number().int().min(1).max(1440),
  }),
});
export type SecuritySettings = z.infer<typeof securitySettings>;

export const seoSettings = z.object({
  title: localizedText,
  description: localizedText,
  siteName: localizedText,
  keywords: z.array(z.string().trim().min(1).max(60)).max(30),
  image: z.string().trim().max(500),
  canonicalUrl: z.string().trim().max(300),
  robots: z.string().trim().max(60),
});

export const themeSettings = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  defaultLocale: z.enum(['pt-BR', 'en']),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hex (#rrggbb)');
/** Só arquivos da biblioteca de mídia (nada de URL externa: o servidor lê o arquivo). */
const uploadUrl = z.union([z.literal(''), z.string().trim().max(500).regex(/^\/uploads\/[\w./-]+$/, 'Escolha um arquivo da biblioteca de mídia')]);

/** Identidade do site (logo, ícones, manifest) e aparência do painel. Editada por PUT /admin/branding. */
export const brandingSettings = z.object({
  /** nome completo (manifest, painel). Vazio = nome do site no SEO */
  siteName: z.string().trim().max(60),
  /** nome curto (tela inicial do celular, ≤ 12 caracteres recomendado) */
  shortName: z.string().trim().max(30),
  /** logo (navbar do site, login e topo do painel). Vazio = ícone do site */
  logoUrl: uploadUrl,
  /** imagem quadrada (≥ 512 px) de onde saem favicon, ícones e manifest. Vazio = ícone padrão */
  iconUrl: uploadUrl,
  /** cor da barra do navegador no celular */
  themeColor: hexColor,
  /** fundo da tela de abertura do app e do ícone "maskable" */
  backgroundColor: hexColor,
  /** muda a cada geração dos ícones (cache-busting: ?v=) — definido pelo servidor */
  iconsVersion: z.string().max(40),
  admin: z.object({
    loginBackgroundUrl: uploadUrl,
    loginTitle: z.string().trim().max(80),
    loginSubtitle: z.string().trim().max(160),
    footerText: z.string().trim().max(160),
  }),
});
export type BrandingSettings = z.infer<typeof brandingSettings>;

export const featureSettings = z.object({
  maintenanceMode: z.boolean(),
  maintenanceMessage: localizedText,
  commandPalette: z.boolean(),
  tipToast: z.boolean(),
});

export const contactSettings = z.object({
  formEnabled: z.boolean(),
  notifyEmail: z.union([z.email(), z.literal('')]),
});

export const analyticsSettings = z.object({
  enabled: z.boolean(),
  retentionDays: z.number().int().min(1).max(3650),
  respectDoNotTrack: z.boolean(),
});

/** Blocos do currículo em PDF (a ordem do array é a ordem no documento). */
export const RESUME_SECTIONS = ['summary', 'academic', 'courses', 'certifications', 'other', 'extra', 'experience'] as const;
export type ResumeSection = (typeof RESUME_SECTIONS)[number];

/** Currículo em PDF gerado a partir do conteúdo (GET /api/public/resume/:locale). */
export const resumeSettings = z.object({
  /** generated = PDF gerado pelo sistema; external = redireciona para Profile.resumeUrl */
  mode: z.enum(['generated', 'external']),
  show: z.object({
    photo: z.boolean(),
    gender: z.boolean(),
    birthDate: z.boolean(),
    phone: z.boolean(),
    email: z.boolean(),
    /** links marcados "Exibir no currículo" */
    socials: z.boolean(),
  }),
  /** blocos e ordem */
  sections: z.array(z.enum(RESUME_SECTIONS)).max(RESUME_SECTIONS.length).refine((a) => new Set(a).size === a.length, 'Bloco repetido'),
  /** tópicos dos cursos como sub-itens */
  courseTopics: z.boolean(),
  /** rodapé: data da última alteração + local */
  footerDate: z.boolean(),
  /** local do rodapé; vazio = localização do perfil */
  footerLocation: localizedText,
  /** link "Baixar versão atualizada" no rodapé */
  downloadLink: z.boolean(),
  /** nome do arquivo (sem .pdf); vazio = "<nome completo> - <cargo atual>" */
  fileName: localizedText,
});
export type ResumeSettings = z.infer<typeof resumeSettings>;

const changefreq = z.enum(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']);
const sitePath = z.string().trim().max(300).regex(/^\/[^\s<>"]*$/, 'Use um caminho começando com / (ex.: /projetos)');

export const sitemapSettings = z.object({
  /** desligado: /sitemap.xml responde 404 e o robots.txt não o anuncia */
  enabled: z.boolean(),
  /** inclui as versões em cada idioma (hreflang) */
  includeAlternates: z.boolean(),
  changefreq,
  priority: z.number().min(0).max(1),
  /** páginas extras além da home */
  extraUrls: z.array(z.object({ path: sitePath, changefreq, priority: z.number().min(0).max(1) })).max(200),
  robots: z.object({
    /** false = "Disallow: /" para todos (site fora dos buscadores) */
    allowIndexing: z.boolean(),
    disallow: z.array(sitePath).max(50),
    /** linhas extras adicionadas ao fim do robots.txt */
    extra: z.string().max(2000),
  }),
});
export type SitemapSettings = z.infer<typeof sitemapSettings>;

export const SETTINGS_SCHEMAS = {
  seo: seoSettings,
  theme: themeSettings,
  features: featureSettings,
  contact: contactSettings,
  analytics: analyticsSettings,
  security: securitySettings,
  sitemap: sitemapSettings,
  branding: brandingSettings,
  resume: resumeSettings,
} as const;

export type SettingKey = keyof typeof SETTINGS_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS_SCHEMAS)[K]>;
export const SETTING_KEYS = Object.keys(SETTINGS_SCHEMAS) as SettingKey[];
/** Chaves salvas pelo PUT genérico /admin/settings/:key (branding tem rota própria: gera os ícones). */
export const GENERIC_SETTING_KEYS = SETTING_KEYS.filter((k) => k !== 'branding');

/** Valores usados quando a chave ainda não existe no banco (ou está incompleta). */
export const SETTINGS_DEFAULTS: { [K in SettingKey]: SettingValue<K> } = {
  seo: {
    title: { 'pt-BR': 'Portfólio', en: 'Portfolio' },
    description: { 'pt-BR': '', en: '' },
    siteName: { 'pt-BR': 'Portfólio', en: 'Portfolio' },
    keywords: [],
    image: '',
    canonicalUrl: env.PUBLIC_URL,
    robots: 'index, follow',
  },
  theme: { primaryColor: '#ec4899', accentColor: '#16f2b3', defaultLocale: 'pt-BR' },
  features: {
    maintenanceMode: false,
    maintenanceMessage: { 'pt-BR': '', en: '' },
    commandPalette: true,
    tipToast: true,
  },
  contact: { formEnabled: true, notifyEmail: '' },
  analytics: { enabled: env.ANALYTICS_ENABLED, retentionDays: env.ANALYTICS_RETENTION_DAYS, respectDoNotTrack: true },
  branding: {
    siteName: '',
    shortName: '',
    logoUrl: '',
    iconUrl: '',
    themeColor: '#0d1224',
    backgroundColor: '#0d1224',
    iconsVersion: '',
    admin: { loginBackgroundUrl: '', loginTitle: '', loginSubtitle: '', footerText: '' },
  },
  resume: {
    mode: 'generated',
    show: { photo: true, gender: true, birthDate: true, phone: true, email: true, socials: true },
    sections: [...RESUME_SECTIONS],
    courseTopics: true,
    footerDate: true,
    footerLocation: { 'pt-BR': '', en: '' },
    downloadLink: true,
    fileName: { 'pt-BR': '', en: '' },
  },
  sitemap: {
    enabled: true,
    includeAlternates: true,
    changefreq: 'monthly',
    priority: 1,
    extraUrls: [],
    robots: { allowIndexing: true, disallow: ['/admin', '/api/'], extra: '' },
  },
  security: {
    rateLimit: {
      enabled: true,
      rules: {
        global: { max: 300, windowSeconds: 60 },
        login: { max: 10, windowSeconds: 900 },
        contact: { max: env.CONTACT_RATE_LIMIT_PER_HOUR, windowSeconds: 3600 },
        admin: { max: 600, windowSeconds: 60 },
        upload: { max: 60, windowSeconds: 600 },
        resume: { max: 30, windowSeconds: 600 },
      },
      allowList: [],
    },
    loginLockout: { maxAttempts: env.LOGIN_MAX_ATTEMPTS, lockMinutes: env.LOGIN_LOCK_MINUTES },
  },
};
