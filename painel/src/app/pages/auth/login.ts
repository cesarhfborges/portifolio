import { Component, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { MessageModule } from 'primeng/message';
import { AppFloatingConfigurator } from '../../layout/component/app.floatingconfigurator';
import { Auth } from '../../core/auth/auth';
import { Api, errorMessage } from '../../core/api/api';
import type { PublicSite } from '../../core/api/types';
import { Turnstile } from '../../core/ui/turnstile';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [ButtonModule, InputTextModule, PasswordModule, FormsModule, MessageModule, AppFloatingConfigurator, Turnstile],
    template: `
        <app-floating-configurator />
        <div class="bg-surface-50 dark:bg-surface-950 flex items-center justify-center min-h-screen min-w-screen overflow-hidden">
            <div class="flex flex-col items-center justify-center">
                <div style="border-radius: 56px; padding: 0.3rem; background: linear-gradient(180deg, var(--primary-color) 10%, rgba(33, 150, 243, 0) 30%)">
                    <form class="w-full bg-surface-0 dark:bg-surface-900 py-20 px-8 sm:px-20" style="border-radius: 53px" (ngSubmit)="submit()">
                        <div class="text-center mb-8">
                            <span class="inline-flex items-center justify-center w-16 h-16 mb-8 rounded-2xl bg-primary text-primary-contrast font-bold text-3xl">P</span>
                            <div class="text-surface-900 dark:text-surface-0 text-3xl font-medium mb-4">Painel do portfólio</div>
                            <span class="text-muted-color font-medium">Entre para continuar</span>
                        </div>

                        <div>
                            <label for="email" class="block text-surface-900 dark:text-surface-0 text-xl font-medium mb-2">E-mail</label>
                            <input pInputText id="email" name="email" type="email" autocomplete="username" placeholder="seu@email.com" class="w-full md:w-120 mb-8" [(ngModel)]="email" required />

                            <label for="password" class="block text-surface-900 dark:text-surface-0 font-medium text-xl mb-2">Senha</label>
                            <p-password inputId="password" name="password" autocomplete="current-password" [(ngModel)]="password" placeholder="Senha" [toggleMask]="true" styleClass="mb-6" [fluid]="true" [feedback]="false" required />

                            @if (site()?.turnstile?.login; as ts) {
                                <div class="mb-6 flex justify-center">
                                    <app-turnstile [siteKey]="ts.siteKey" [action]="ts.action" (token)="captcha.set($event)" (failed)="error.set($event)" />
                                </div>
                            }

                            @if (error()) {
                                <p-message severity="error" styleClass="mb-6" [text]="error()!" />
                            }

                            <p-button type="submit" label="Entrar" styleClass="w-full" [loading]="busy()" [disabled]="!email || !password || (!!site()?.turnstile?.login && !captcha())" />
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `
})
export class Login implements OnInit {
    private readonly auth = inject(Auth);
    private readonly api = inject(Api);
    private readonly router = inject(Router);

    /** destino guardado pelo guard (?next=/...) */
    readonly next = input<string>();

    email = '';
    password = '';
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);
    /** configuração pública (Turnstile do login, quando ligado no painel) */
    readonly site = signal<PublicSite | null>(null);
    readonly captcha = signal<string | null>(null);
    private readonly turnstile = viewChild(Turnstile);

    async ngOnInit(): Promise<void> {
        try {
            this.site.set(await this.api.get('/api/public/site'));
        } catch {
            // sem a configuração pública o login segue; a API recusa se o Turnstile for obrigatório
        }
    }

    async submit(): Promise<void> {
        if (!this.email || !this.password || this.busy()) return;
        this.busy.set(true);
        this.error.set(null);

        try {
            await this.auth.login(this.email.trim(), this.password, this.captcha() ?? undefined);
            const next = this.next();

            await this.router.navigateByUrl(next?.startsWith('/') && !next.startsWith('//') ? next : '/');
        } catch (err) {
            this.error.set(errorMessage(err));
            this.password = '';
        } finally {
            this.busy.set(false);
            this.turnstile()?.reset(); // token é de uso único
        }
    }
}
