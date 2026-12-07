import type { ApiResponse } from './api';

/** Atalhos para os tipos das respostas mais usadas (derivados do Swagger). */
export type SessionInfo = ApiResponse<'/api/auth/session', 'get'>;
export type AdminUser = NonNullable<SessionInfo['user']>;
export type UserRow = ApiResponse<'/api/admin/users/{id}', 'get'>;
export type SessionRow = ApiResponse<'/api/admin/users/{id}/sessions', 'get'>[number];
export type RevokeResult = ApiResponse<'/api/admin/users/{id}/sessions/{sessionId}', 'delete'>;
export type Dashboard = ApiResponse<'/api/admin/dashboard', 'get'>;
export type AuditEntry = Dashboard['recentActivity'][number];
export type Profile = ApiResponse<'/api/admin/profile', 'get'>;
export type Section = ApiResponse<'/api/admin/sections', 'get'>[number];
export type UiStringRow = ApiResponse<'/api/admin/ui-strings', 'get'>[number];
export type MediaItem = ApiResponse<'/api/admin/media', 'get'>[number];
export type Settings = ApiResponse<'/api/admin/settings', 'get'>;
export type SecuritySettings = Settings['security'];
export type SitemapSettings = Settings['sitemap'];
export type RateLimitEntry = ApiResponse<'/api/admin/security/rate-limit', 'get'>[number];
export type MessagesPage = ApiResponse<'/api/admin/messages', 'get'>;
export type ContactMessage = MessagesPage['items'][number];
export type MessageStatus = ContactMessage['status'];
export type SitemapPreview = ApiResponse<'/api/admin/sitemap/preview', 'get'>;

export interface Localized {
    'pt-BR': string;
    en?: string;
}

export interface LocalizedList {
    'pt-BR': string[];
    en?: string[];
}

export type SmtpConfig = ApiResponse<'/api/admin/integrations/smtp', 'get'>;
export type TurnstileConfig = ApiResponse<'/api/admin/integrations/turnstile', 'get'>;
export type PublicSite = ApiResponse<'/api/public/site', 'get'>;
export type BrandingSettings = Settings['branding'];
export type AnalyticsReport = ApiResponse<'/api/admin/analytics', 'get'>;
