import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PasswordModule } from 'primeng/password';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Api } from '@/app/core/api/api';
import type { SmtpConfig, TurnstileConfig } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput } from '@/app/core/ui/fields';
import { Turnstile } from '@/app/core/ui/turnstile';

/** E-mail (SMTP): opcional, avisa sobre novas mensagens. A senha é só de escrita. */
@Component({
    selector: 'app-smtp-settings',
    standalone: true,
    imports: [FormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, PasswordModule, SelectModule, TagModule, ToggleSwitchModule],
    template: `
        <div class="card mb-0! flex flex-col gap-5">
            <div class="flex items-center justify-between gap-3">
                <div class="font-semibold text-xl">E-mail (SMTP)</div>
                <p-tag [severity]="saved()?.enabled ? 'success' : 'secondary'" [value]="saved()?.enabled ? 'Ativo' : 'Desativado'" />
            </div>
            @if (form(); as f) {
                <div class="flex items-center gap-3">
                    <p-toggleswitch inputId="smtp-on" [(ngModel)]="f.enabled" />
                    <label for="smtp-on">Enviar e-mails (aviso de nova mensagem de contato)</label>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-6 gap-4">
                    <div class="flex flex-col gap-2 sm:col-span-4">
                        <label for="smtp-host" class="font-medium">Servidor</label>
                        <input pInputText id="smtp-host" [(ngModel)]="f.host" placeholder="smtp.seuprovedor.com" autocomplete="off" />
                    </div>
                    <div class="flex flex-col gap-2 sm:col-span-2">
                        <label for="smtp-port" class="font-medium">Porta</label>
                        <p-inputnumber inputId="smtp-port" [(ngModel)]="f.port" [min]="1" [max]="65535" [useGrouping]="false" [fluid]="true" />
                    </div>
                    <div class="flex flex-col gap-2 sm:col-span-3">
                        <label for="smtp-sec" class="font-medium">Segurança</label>
                        <p-select inputId="smtp-sec" [options]="securityOptions" optionLabel="label" optionValue="value" [(ngModel)]="f.security" (onChange)="suggestPort($event.value)" [fluid]="true" />
                    </div>
                    <div class="flex flex-col gap-2 sm:col-span-3">
                        <label for="smtp-user" class="font-medium">Usuário</label>
                        <input pInputText id="smtp-user" [(ngModel)]="f.user" autocomplete="off" />
                    </div>
                    <div class="flex flex-col gap-2 sm:col-span-6">
                        <label for="smtp-pass" class="font-medium">Senha</label>
                        <div class="flex gap-2 items-center">
                            <p-password inputId="smtp-pass" [(ngModel)]="password" [feedback]="false" [toggleMask]="true" [fluid]="true" class="flex-1" autocomplete="new-password"
                                [placeholder]="saved()?.hasPassword && !clearPassword ? 'Senha salva — deixe vazio para manter' : 'Nenhuma senha salva'" />
                            @if (saved()?.hasPassword && !clearPassword) {
                                <p-button icon="pi pi-trash" severity="secondary" [outlined]="true" ariaLabel="Remover senha salva" (onClick)="clearPassword = true; password = ''" />
                            }
                        </div>
                        <small class="text-muted-color">
                            @if (clearPassword) { A senha salva será removida ao salvar. } @else { A senha nunca é exibida; só é trocada se você digitar uma nova. }
                        </small>
                    </div>
                    <div class="flex flex-col gap-2 sm:col-span-6">
                        <label for="smtp-from" class="font-medium">Remetente</label>
                        <input pInputText id="smtp-from" [(ngModel)]="f.from" placeholder="Portfólio <no-reply@seudominio.com>" />
                    </div>
                </div>
                <div class="flex flex-col sm:flex-row gap-2 sm:items-end border-t border-surface pt-4">
                    <div class="flex flex-col gap-2 flex-1">
                        <label for="smtp-to" class="font-medium">Enviar teste para</label>
                        <input pInputText id="smtp-to" type="email" [(ngModel)]="testTo" placeholder="voce@exemplo.com" />
                    </div>
                    <p-button label="Enviar teste" icon="pi pi-send" severity="secondary" [loading]="testing()" [disabled]="!testTo || !f.host || !f.from" (onClick)="test()" />
                </div>
                <div class="flex justify-end mt-auto"><p-button label="Salvar e-mail" icon="pi pi-check" [loading]="busy()" (onClick)="save()" /></div>
            } @else {
                <div><i class="pi pi-spin pi-spinner mr-2"></i>Carregando…</div>
            }
        </div>
    `
})
export class SmtpSettings implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly saved = signal<SmtpConfig | null>(null);
    readonly form = signal<Omit<SmtpConfig, 'hasPassword'> | null>(null);
    readonly busy = signal(false);
    readonly testing = signal(false);
    password = '';
    clearPassword = false;
    testTo = '';
    readonly securityOptions = [
        { label: 'STARTTLS (porta 587)', value: 'starttls' },
        { label: 'TLS direto (porta 465)', value: 'tls' },
        { label: 'Sem criptografia (só rede interna)', value: 'none' }
    ];

    async ngOnInit(): Promise<void> {
        try {
            this.apply(await this.api.get('/api/admin/integrations/smtp'));
        } catch (err) {
            this.notify.error(err);
        }
    }

    private apply(config: SmtpConfig): void {
        const { hasPassword: _, ...form } = config;
        this.saved.set(config);
        this.form.set(form);
        this.password = '';
        this.clearPassword = false;
    }

    suggestPort(security: string): void {
        const f = this.form();
        if (!f) return;
        if (security === 'tls' && f.port === 587) f.port = 465;
        if (security === 'starttls' && f.port === 465) f.port = 587;
    }

    private body() {
        return { ...this.form()!, ...(this.password ? { password: this.password } : {}), ...(this.clearPassword ? { clearPassword: true } : {}) };
    }

    async save(): Promise<void> {
        this.busy.set(true);
        try {
            this.apply(await this.api.put('/api/admin/integrations/smtp', this.body()));
            this.notify.success('E-mail salvo');
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.busy.set(false);
        }
    }

    async test(): Promise<void> {
        this.testing.set(true);
        try {
            await this.api.post('/api/admin/integrations/smtp/test', { ...this.body(), to: this.testTo });
            this.notify.success(`E-mail de teste enviado para ${this.testTo}`);
        } catch (err) {
            this.notify.error(err, 'Teste falhou');
        } finally {
            this.testing.set(false);
        }
    }
}

/** Cloudflare Turnstile: desafio anti-robô no contato e (opcional) no login. Segredo só de escrita. */
@Component({
    selector: 'app-turnstile-settings',
    standalone: true,
    imports: [FormsModule, ButtonModule, InputTextModule, MessageModule, PasswordModule, TagModule, ToggleSwitchModule, ChipsInput, Turnstile],
    template: `
        <div class="card mb-0! flex flex-col gap-5">
            <div class="flex items-center justify-between gap-3">
                <div class="font-semibold text-xl">Proteção contra robôs (Turnstile)</div>
                <p-tag [severity]="saved()?.enabled ? 'success' : 'secondary'" [value]="saved()?.enabled ? 'Ativo' : 'Desativado'" />
            </div>
            @if (saved()?.disabledByEnv) {
                <p-message severity="warn" icon="pi pi-exclamation-triangle" text="TURNSTILE_DISABLED=true no ambiente: a verificação está desligada até essa variável ser removida." />
            }
            @if (form(); as f) {
                <div class="flex items-center gap-3">
                    <p-toggleswitch inputId="ts-on" [(ngModel)]="f.enabled" />
                    <label for="ts-on">Ativar Turnstile</label>
                </div>
                <div class="flex flex-col gap-2">
                    <label for="ts-site" class="font-medium">Chave do site (pública)</label>
                    <input pInputText id="ts-site" class="font-mono" [(ngModel)]="f.siteKey" (ngModelChange)="testToken.set(null)" placeholder="0x4AAAA…" autocomplete="off" />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="ts-secret" class="font-medium">Chave secreta</label>
                    <p-password inputId="ts-secret" [(ngModel)]="secret" (ngModelChange)="testToken.set(null)" [feedback]="false" [toggleMask]="true" [fluid]="true" autocomplete="new-password"
                        [placeholder]="saved()?.hasSecret ? 'Chave salva — deixe vazio para manter' : 'Nenhuma chave salva'" />
                    <small class="text-muted-color">Copie do painel da Cloudflare (Turnstile → seu widget). Nunca é exibida de volta.</small>
                </div>
                <div class="flex items-center gap-3">
                    <p-toggleswitch inputId="ts-contact" [(ngModel)]="f.protectContact" />
                    <label for="ts-contact">Proteger o formulário de contato do site</label>
                </div>
                <div class="flex items-center gap-3">
                    <p-toggleswitch inputId="ts-login" [(ngModel)]="f.protectLogin" />
                    <label for="ts-login">Proteger o login do painel</label>
                </div>
                <app-chips label="Domínios extras aceitos" hint="O domínio do site já é aceito. Ex.: www.seudominio.com" [(value)]="f.extraHostnames" />
                <small class="text-muted-color -mt-3">Aceitos hoje: {{ saved()?.hostnames?.join(', ') }}</small>

                @if (needsTest()) {
                    <p-message severity="info" icon="pi pi-shield" text="Para proteger o login, resolva o desafio abaixo com as chaves informadas: isso garante que elas funcionam antes de salvar." />
                }
                @if (f.siteKey) {
                    <div class="flex flex-col gap-2 border-t border-surface pt-4">
                        <span class="font-medium">Teste das chaves</span>
                        @for (key of [f.siteKey]; track key) {
                            <app-turnstile [siteKey]="key" action="settings-test" (token)="testToken.set($event)" (failed)="notify.error($event)" />
                        }
                        <div class="flex gap-2 items-center">
                            <p-button label="Verificar" icon="pi pi-check-circle" severity="secondary" [disabled]="!testToken() || (!secret && !saved()?.hasSecret)" [loading]="testing()" (onClick)="verify()" />
                            @if (testResult(); as r) {
                                <p-tag [severity]="r.ok ? 'success' : 'danger'" [value]="r.ok ? 'Chaves funcionando' : 'Falhou: ' + r.reason" />
                            }
                        </div>
                    </div>
                }
                <div class="flex justify-end mt-auto"><p-button label="Salvar proteção" icon="pi pi-check" [loading]="busy()" [disabled]="needsTest() && !testToken()" (onClick)="save()" /></div>
            } @else {
                <div><i class="pi pi-spin pi-spinner mr-2"></i>Carregando…</div>
            }
        </div>
    `
})
export class TurnstileSettings implements OnInit {
    private readonly api = inject(Api);
    readonly notify = inject(Notify);
    readonly saved = signal<TurnstileConfig | null>(null);
    readonly form = signal<Pick<TurnstileConfig, 'enabled' | 'siteKey' | 'protectLogin' | 'protectContact' | 'extraHostnames'> | null>(null);
    readonly testToken = signal<string | null>(null);
    readonly testResult = signal<{ ok: boolean; reason?: string } | null>(null);
    readonly busy = signal(false);
    readonly testing = signal(false);
    private readonly widget = viewChild(Turnstile);
    secret = '';
    /** Mesma regra do backend: ligar o login (ou trocar chaves com ele ligado) exige teste. */
    needsTest(): boolean {
        const f = this.form();
        const s = this.saved();
        if (!f || !s || !f.enabled || !f.protectLogin) return false;
        return !s.enabled || !s.protectLogin || !!this.secret || f.siteKey !== s.siteKey;
    }

    async ngOnInit(): Promise<void> {
        try {
            this.apply(await this.api.get('/api/admin/integrations/turnstile'));
        } catch (err) {
            this.notify.error(err);
        }
    }

    private apply(config: TurnstileConfig): void {
        const { enabled, siteKey, protectLogin, protectContact, extraHostnames } = config;
        this.saved.set(config);
        this.form.set({ enabled, siteKey, protectLogin, protectContact, extraHostnames: [...extraHostnames] });
        this.secret = '';
        this.testResult.set(null);
    }

    async verify(): Promise<void> {
        const token = this.testToken();
        if (!token) return;
        this.testing.set(true);
        try {
            this.testResult.set(await this.api.post('/api/admin/integrations/turnstile/test', { token, ...(this.secret ? { secret: this.secret } : {}) }));
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.testing.set(false);
            this.widget()?.reset(); // token de uso único
        }
    }

    async save(): Promise<void> {
        this.busy.set(true);
        const token = this.testToken();
        try {
            const body = { ...this.form()!, ...(this.secret ? { secret: this.secret } : {}), ...(token ? { testToken: token } : {}) };
            this.apply(await this.api.put('/api/admin/integrations/turnstile', body));
            this.notify.success('Proteção salva');
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.busy.set(false);
            this.widget()?.reset();
        }
    }
}
