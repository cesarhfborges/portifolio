import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { MessageModule } from 'primeng/message';
import { AppFloatingConfigurator } from '../../layout/component/app.floatingconfigurator';
import { Auth } from '../../core/auth/auth';
import { errorMessage } from '../../core/api/api';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [ButtonModule, InputTextModule, PasswordModule, FormsModule, MessageModule, AppFloatingConfigurator],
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

                            @if (error()) {
                                <p-message severity="error" styleClass="mb-6" [text]="error()!" />
                            }

                            <p-button type="submit" label="Entrar" styleClass="w-full" [loading]="busy()" [disabled]="!email || !password" />
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `
})
export class Login {
    private readonly auth = inject(Auth);
    private readonly router = inject(Router);

    /** destino guardado pelo guard (?next=/...) */
    readonly next = input<string>();

    email = '';
    password = '';
    readonly busy = signal(false);
    readonly error = signal<string | null>(null);

    async submit(): Promise<void> {
        if (!this.email || !this.password || this.busy()) return;
        this.busy.set(true);
        this.error.set(null);

        try {
            await this.auth.login(this.email.trim(), this.password);
            const next = this.next();

            await this.router.navigateByUrl(next?.startsWith('/') && !next.startsWith('//') ? next : '/');
        } catch (err) {
            this.error.set(errorMessage(err));
            this.password = '';
        } finally {
            this.busy.set(false);
        }
    }
}
