import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { audit } from '../../lib/audit.js';
import { errorResponse, okResponse } from '../../lib/schemas.js';
import { seal } from '../../lib/secret-box.js';
import {
  TURNSTILE_ACTIONS,
  smtpInput,
  smtpView,
  turnstileInput,
  turnstileView,
  type SmtpStored,
  type TurnstileStored,
} from './integrations.schemas.js';

const tags = ['admin'];

const viewSmtp = ({ passwordEnc, ...rest }: SmtpStored) => ({ ...rest, hasPassword: !!passwordEnc });

/** Configuração pública do Turnstile para o widget (nunca inclui o segredo). */
export const turnstilePublic = z.object({ siteKey: z.string(), action: z.string() }).nullable();

/** /api/admin/integrations — SMTP e Turnstile (segredos só de escrita, cifrados no banco). */
export const integrationsRoutes: FastifyPluginAsyncZod = async (app) => {
  const viewTurnstile = ({ secretEnc, ...rest }: TurnstileStored) => ({
    ...rest,
    hasSecret: !!secretEnc,
    hostnames: app.integrations.turnstileHostnames(),
    disabledByEnv: env.TURNSTILE_DISABLED,
  });

  // ---- SMTP ----------------------------------------------------------------------
  app.get(
    '/smtp',
    { schema: { tags, summary: 'Configuração do SMTP (a senha nunca é devolvida)', response: { 200: smtpView } } },
    async () => viewSmtp(app.integrations.smtp()),
  );

  app.put(
    '/smtp',
    {
      schema: {
        tags,
        summary: 'Salva o SMTP. Senha vazia mantém a atual; clearPassword apaga.',
        body: smtpInput,
        response: { 200: smtpView, 400: errorResponse },
      },
    },
    async (req, reply) => {
      const { password, clearPassword, ...value } = req.body;
      if (value.enabled && (!value.host || !value.from)) {
        return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: 'Para ativar, informe servidor e remetente.' });
      }
      const before = viewSmtp(app.integrations.smtp());
      const after = viewSmtp(await app.integrations.saveSmtp(value, { set: password || undefined, clear: clearPassword }));
      await audit(req, {
        action: 'UPDATE',
        entity: 'SiteSetting',
        entityId: 'smtp',
        diff: { before, after, passwordChanged: !!password || !!clearPassword },
      });
      return after;
    },
  );

  app.post(
    '/smtp/test',
    {
      schema: {
        tags,
        summary: 'Envia um e-mail de teste com os dados do formulário (sem salvar)',
        body: smtpInput.extend({ to: z.email().max(200) }),
        response: { 200: okResponse, 400: errorResponse },
      },
    },
    async (req, reply) => {
      const { password, clearPassword, to, ...value } = req.body;
      const saved = app.integrations.smtp();
      const passwordEnc = clearPassword ? null : password ? seal(password) : saved.passwordEnc;
      try {
        await app.integrations.sendMail(
          {
            to,
            subject: 'Teste de e-mail do painel',
            text: 'Se você recebeu esta mensagem, o SMTP do portfólio está funcionando.',
          },
          { ...value, enabled: true, passwordEnc },
        );
      } catch (err) {
        req.log.warn({ err }, 'smtp: falha no envio de teste');
        const message = err instanceof Error ? err.message : String(err);
        return reply.code(400).send({ statusCode: 400, error: 'Bad Request', message: `Falha no envio: ${message}` });
      }
      return { ok: true as const };
    },
  );

  // ---- Turnstile -----------------------------------------------------------------
  app.get(
    '/turnstile',
    { schema: { tags, summary: 'Configuração do Turnstile (o segredo nunca é devolvido)', response: { 200: turnstileView } } },
    async () => viewTurnstile(app.integrations.turnstile()),
  );

  app.put(
    '/turnstile',
    {
      schema: {
        tags,
        summary: 'Salva o Turnstile. Segredo vazio mantém o atual. Ligar no login exige testToken.',
        body: turnstileInput,
        response: { 200: turnstileView, 400: errorResponse },
      },
    },
    async (req, reply) => {
      const { secret, testToken, ...value } = req.body;
      const current = app.integrations.turnstile();
      const candidate: TurnstileStored = { ...value, secretEnc: secret ? seal(secret) : current.secretEnc };
      const bad = (message: string) => reply.code(400).send({ statusCode: 400, error: 'Bad Request', message });

      if (value.enabled && (!value.siteKey || !candidate.secretEnc)) return bad('Para ativar, informe a chave do site e a chave secreta.');

      // Ligar (ou manter ligado com chaves novas) no login exige provar que as chaves funcionam:
      // senão uma chave errada trancaria todo mundo fora do painel.
      const keysChanged = !!secret || value.siteKey !== current.siteKey;
      const loginTurningOn = value.enabled && value.protectLogin && (!current.enabled || !current.protectLogin || keysChanged);
      if (loginTurningOn) {
        if (!testToken) return bad('Para proteger o login, resolva o desafio de teste com as chaves novas antes de salvar.');
        const check = await app.integrations.verifyTurnstile(testToken, TURNSTILE_ACTIONS.test, req.ip, candidate);
        if (!check.ok) return bad(`O teste do Turnstile falhou: ${check.reason}. Nada foi salvo.`);
      }

      const before = viewTurnstile(current);
      const after = viewTurnstile(await app.integrations.saveTurnstile(value, secret || undefined));
      await audit(req, { action: 'UPDATE', entity: 'SiteSetting', entityId: 'turnstile', diff: { before, after, secretChanged: !!secret } });
      return after;
    },
  );

  app.post(
    '/turnstile/test',
    {
      schema: {
        tags,
        summary: 'Verifica um token de teste com as chaves informadas (sem salvar)',
        body: z.object({ token: z.string().max(2048), secret: z.string().max(200).optional() }),
        response: { 200: z.object({ ok: z.boolean(), reason: z.string().optional() }) },
      },
    },
    async (req) => {
      const current = app.integrations.turnstile();
      const secretEnc = req.body.secret ? seal(req.body.secret) : current.secretEnc;
      return app.integrations.verifyTurnstile(req.body.token, TURNSTILE_ACTIONS.test, req.ip, { ...current, secretEnc });
    },
  );
};
