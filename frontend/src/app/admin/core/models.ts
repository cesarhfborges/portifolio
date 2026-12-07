/** Tipos das respostas da API do admin (ver backend/src/modules/admin). */

export interface Localized {
  'pt-BR': string;
  en?: string;
}
export interface LocalizedList {
  'pt-BR': string[];
  en?: string[];
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
}

export interface UserRow extends AdminUser {
  lastLoginAt: string | null;
  lockedUntil: string | null;
  failedLogins: number;
  activeSessions: number;
  isCurrentUser: boolean;
  createdAt: string;
}

export interface SessionRow {
  id: string;
  device: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

export interface RevokeResult {
  revoked: number;
  loggedOut: boolean;
}

export interface MediaItem {
  id: string;
  url: string;
  originalName: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string | null;
  usedIn: string[];
  createdAt: string;
}

export interface CodeCard {
  groups: { key: string; lines: string[][] }[];
  traits: string[];
}

export interface Profile {
  name: string;
  avatarUrl: string | null;
  birthDate: string | null;
  email: string;
  phone: string | null;
  location: Localized;
  resumeUrl: Localized | null;
  hireable: boolean;
  codeCard: CodeCard;
  updatedAt?: string;
}

export interface Section {
  key: string;
  fileKey: string;
  labelKey: string;
  badge: string;
  color: string;
  language: string;
  order: number;
  visible: boolean;
}

export interface UiStringRow {
  key: string;
  values: Record<string, string>;
  updatedAt: string;
}

export interface RateLimitRule {
  max: number;
  windowSeconds: number;
}

export type RateLimitBucket = 'global' | 'login' | 'contact' | 'admin' | 'upload';

export interface SecuritySettings {
  rateLimit: { enabled: boolean; rules: Record<RateLimitBucket, RateLimitRule>; allowList: string[] };
  loginLockout: { maxAttempts: number; lockMinutes: number };
}

export type ChangeFreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

export interface SitemapSettings {
  enabled: boolean;
  includeAlternates: boolean;
  changefreq: ChangeFreq;
  priority: number;
  extraUrls: { path: string; changefreq: ChangeFreq; priority: number }[];
  robots: { allowIndexing: boolean; disallow: string[]; extra: string };
}

export interface Settings {
  seo: {
    title: Localized;
    description: Localized;
    siteName: Localized;
    keywords: string[];
    image: string;
    canonicalUrl: string;
    robots: string;
  };
  theme: { primaryColor: string; accentColor: string; defaultLocale: 'pt-BR' | 'en' };
  features: { maintenanceMode: boolean; maintenanceMessage: Localized; commandPalette: boolean; tipToast: boolean };
  contact: { formEnabled: boolean; notifyEmail: string };
  analytics: { enabled: boolean; retentionDays: number; respectDoNotTrack: boolean };
  security: SecuritySettings;
  sitemap: SitemapSettings;
}

export interface RateLimitEntry {
  bucket: RateLimitBucket;
  ip: string;
  count: number;
  max: number;
  rejected: number;
  resetAt: string;
  blocked: boolean;
}

export type MessageStatus = 'NEW' | 'READ' | 'ARCHIVED' | 'SPAM';

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string | null;
  message: string;
  locale: string | null;
  status: MessageStatus;
  createdAt: string;
  readAt: string | null;
}

export interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  diff: unknown;
  ip: string | null;
  user: { id: string; name: string; email: string } | null;
  createdAt: string;
}

export interface Dashboard {
  counts: Record<string, number>;
  unreadMessages: number;
  blockedIps: number;
  recentActivity: AuditEntry[];
}

export interface SitemapPreview {
  enabled: boolean;
  sitemapUrl: string;
  robotsUrl: string;
  xml: string | null;
  urls: number;
  lastmod: string | null;
  robots: string;
}

/** Erro padronizado da API. */
export interface ApiError {
  statusCode: number;
  error: string;
  message: string;
  issues?: { path: string; message: string }[];
}
