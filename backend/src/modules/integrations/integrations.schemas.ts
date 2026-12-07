import { z } from 'zod';
import { env } from '../../config/env.js';

/**
 * Integrações com segredo (SMTP e Turnstile). Ficam na tabela SiteSetting, mas FORA do
 * SETTINGS_SCHEMAS: GET /admin/settings nunca as devolve. Os segredos ficam cifrados
 * (lib/secret-box) e a API só informa se existe um salvo (hasPassword / hasSecret).
 */

const hostname = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9.-]+$/, 'domínio inválido')
  .max(253);

// ---- SMTP ---------------------------------------------------------------------------
export const smtpStored = z.object({
  enabled: z.boolean(),
  host: z.string().trim().max(253),
  port: z.number().int().min(1).max(65535),
  /** tls = porta 465 (TLS direto); starttls = 587/25 (exige STARTTLS); none = sem criptografia (só rede interna) */
  security: z.enum(['tls', 'starttls', 'none']),
  user: z.string().trim().max(200),
  from: z.string().trim().max(200),
  passwordEnc: z.string().nullable(),
});
export type SmtpStored = z.infer<typeof smtpStored>;

export const smtpView = smtpStored.omit({ passwordEnc: true }).extend({ hasPassword: z.boolean() });

export const smtpInput = smtpStored.omit({ passwordEnc: true }).extend({
  /** vazio/ausente = mantém a senha salva */
  password: z.string().max(500).optional(),
  /** true = apaga a senha salva */
  clearPassword: z.boolean().optional(),
});

export const SMTP_DEFAULTS: SmtpStored = {
  enabled: false,
  host: '',
  port: 587,
  security: 'starttls',
  user: '',
  from: '',
  passwordEnc: null,
};

// ---- Turnstile ----------------------------------------------------------------------
export const turnstileStored = z.object({
  enabled: z.boolean(),
  siteKey: z.string().trim().max(100),
  secretEnc: z.string().nullable(),
  /** exige o desafio no login do painel */
  protectLogin: z.boolean(),
  /** exige o desafio no formulário de contato do site */
  protectContact: z.boolean(),
  /** domínios aceitos além do domínio do PUBLIC_URL */
  extraHostnames: z.array(hostname).max(20),
});
export type TurnstileStored = z.infer<typeof turnstileStored>;

export const turnstileView = turnstileStored
  .omit({ secretEnc: true })
  .extend({ hasSecret: z.boolean(), hostnames: z.array(z.string()), disabledByEnv: z.boolean() });

export const turnstileInput = turnstileStored.omit({ secretEnc: true }).extend({
  /** vazio/ausente = mantém o segredo salvo */
  secret: z.string().max(200).optional(),
  /**
   * Token gerado pelo widget com a NOVA chave do site. Obrigatório ao ligar a proteção do
   * login: prova que chave + segredo funcionam e evita ficar trancado fora do painel.
   */
  testToken: z.string().max(2048).optional(),
});

export const TURNSTILE_DEFAULTS: TurnstileStored = {
  enabled: false,
  siteKey: '',
  secretEnc: null,
  protectLogin: false,
  protectContact: true,
  extraHostnames: [],
};

/** Ações do widget (data-action) aceitas por cada formulário. */
export const TURNSTILE_ACTIONS = { login: 'login', contact: 'contact', test: 'settings-test' } as const;
export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[keyof typeof TURNSTILE_ACTIONS];

export const publicHostname = new URL(env.PUBLIC_URL).hostname.toLowerCase();
