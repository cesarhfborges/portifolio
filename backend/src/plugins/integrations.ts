import fp from 'fastify-plugin';
import nodemailer from 'nodemailer';
import type { Prisma } from '../generated/prisma/client.js';
import { env, isProduction } from '../config/env.js';
import { open, seal } from '../lib/secret-box.js';
import {
  SMTP_DEFAULTS,
  TURNSTILE_DEFAULTS,
  publicHostname,
  smtpStored,
  turnstileStored,
  type SmtpStored,
  type TurnstileAction,
  type TurnstileStored,
} from '../modules/integrations/integrations.schemas.js';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const SITEVERIFY_TIMEOUT_MS = 10_000;
const MAX_TOKEN_LENGTH = 2048;
/** Chaves de teste públicas da Cloudflare (só aceitas fora de produção). */
const TEST_SECRET = /^[123]x0{30,}AA$/;

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}

export type TurnstileResult = { ok: true } | { ok: false; reason: string };

export interface IntegrationsStore {
  smtp(): SmtpStored;
  turnstile(): TurnstileStored;
  saveSmtp(value: Omit<SmtpStored, 'passwordEnc'>, password: { set?: string; clear?: boolean }): Promise<SmtpStored>;
  saveTurnstile(value: Omit<TurnstileStored, 'secretEnc'>, secret?: string): Promise<TurnstileStored>;
  /** SMTP ligado e completo? */
  mailReady(): boolean;
  /** Envia com a configuração salva (ou com `config`, para testar antes de salvar). Lança em erro. */
  sendMail(message: MailMessage, config?: SmtpStored): Promise<void>;
  /** Domínios aceitos no hostname devolvido pela Cloudflare. */
  turnstileHostnames(config?: TurnstileStored): string[];
  /** O formulário exige o desafio? (Turnstile ligado, completo e protegendo esse formulário) */
  turnstileRequired(form: 'login' | 'contact'): boolean;
  /** Verifica o token na Cloudflare (siteverify). Falha fechada em qualquer dúvida. */
  verifyTurnstile(token: unknown, action: TurnstileAction, remoteIp: string, config?: TurnstileStored): Promise<TurnstileResult>;
}

declare module 'fastify' {
  interface FastifyInstance {
    integrations: IntegrationsStore;
  }
}

/**
 * Integrações com segredo (SMTP e Turnstile), cacheadas em memória como as demais configurações.
 * Ver modules/integrations/integrations.schemas.ts.
 */
export default fp(
  async (app) => {
    let smtp: SmtpStored = { ...SMTP_DEFAULTS };
    let turnstile: TurnstileStored = { ...TURNSTILE_DEFAULTS };

    async function load<T>(key: string, schema: { safeParse(v: unknown): { success: boolean; data?: T } }, defaults: T): Promise<T> {
      const row = await app.prisma.siteSetting.findUnique({ where: { key } });
      if (!row) return { ...defaults };
      const parsed = schema.safeParse({ ...defaults, ...(row.value as object) });
      if (parsed.success) return parsed.data as T;
      app.log.warn({ key }, 'integração inválida no banco; usando o padrão');
      return { ...defaults };
    }

    async function persist(key: string, value: object) {
      const json = value as Prisma.InputJsonValue;
      await app.prisma.siteSetting.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
    }

    function transport(config: SmtpStored) {
      return nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.security === 'tls',
        requireTLS: config.security === 'starttls',
        ignoreTLS: config.security === 'none',
        auth: config.user ? { user: config.user, pass: open(config.passwordEnc) ?? '' } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
    }

    const store: IntegrationsStore = {
      smtp: () => smtp,
      turnstile: () => turnstile,

      async saveSmtp(value, password) {
        const passwordEnc = password.clear ? null : password.set ? seal(password.set) : smtp.passwordEnc;
        const next = smtpStored.parse({ ...value, passwordEnc });
        await persist('smtp', next);
        smtp = next;
        return next;
      },

      async saveTurnstile(value, secret) {
        const next = turnstileStored.parse({ ...value, secretEnc: secret ? seal(secret) : turnstile.secretEnc });
        await persist('turnstile', next);
        turnstile = next;
        return next;
      },

      mailReady: () => smtp.enabled && !!smtp.host && !!smtp.from,

      async sendMail(message, config = smtp) {
        await transport(config).sendMail({ from: config.from, ...message });
      },

      turnstileHostnames(config = turnstile) {
        return [...new Set([publicHostname, ...config.extraHostnames])];
      },

      turnstileRequired(form) {
        if (env.TURNSTILE_DISABLED) return false;
        const t = turnstile;
        const complete = t.enabled && !!t.siteKey && !!t.secretEnc;
        return complete && (form === 'login' ? t.protectLogin : t.protectContact);
      },

      async verifyTurnstile(token, action, remoteIp, config = turnstile) {
        if (typeof token !== 'string' || token.length === 0) return { ok: false, reason: 'token ausente' };
        if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'token grande demais' };
        const secret = open(config.secretEnc);
        if (!secret) return { ok: false, reason: 'segredo do Turnstile não configurado' };

        let outcome: { success?: boolean; action?: string; hostname?: string; 'error-codes'?: string[] };
        try {
          const res = await fetch(SITEVERIFY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ secret, response: token, remoteip: remoteIp }),
            signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
          });
          if (!res.ok) return { ok: false, reason: `siteverify HTTP ${res.status}` };
          outcome = (await res.json()) as typeof outcome;
        } catch (err) {
          app.log.warn({ err }, 'turnstile: siteverify indisponível');
          return { ok: false, reason: 'siteverify indisponível' };
        }

        if (outcome.success !== true) return { ok: false, reason: `rejeitado (${(outcome['error-codes'] ?? []).join(',') || 'sem código'})` };
        // chaves de teste da Cloudflare não devolvem action/hostname reais
        if (!isProduction && TEST_SECRET.test(secret)) return { ok: true };
        if (outcome.action !== action) return { ok: false, reason: `ação inesperada (${outcome.action ?? '—'})` };
        const host = outcome.hostname?.toLowerCase();
        if (!host || !store.turnstileHostnames(config).includes(host)) return { ok: false, reason: `domínio não permitido (${host ?? '—'})` };
        return { ok: true };
      },
    };

    smtp = await load('smtp', smtpStored, SMTP_DEFAULTS);
    turnstile = await load('turnstile', turnstileStored, TURNSTILE_DEFAULTS);
    if (env.TURNSTILE_DISABLED) app.log.warn('TURNSTILE_DISABLED=true: verificação do Turnstile desligada');
    app.decorate('integrations', store);
  },
  { name: 'integrations', dependencies: ['prisma'] },
);
