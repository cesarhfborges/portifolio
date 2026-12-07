import { Component, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { RevokeResult, SessionRow, UserRow } from '@/app/core/api/types';
import { Auth } from '@/app/core/auth/auth';
import { Notify } from '@/app/core/ui/notify';

const SESSIONS_REFRESH_MS = 15_000;

@Component({
    selector: 'app-user-detail',
    standalone: true,
    imports: [DatePipe, FormsModule, RouterLink, ButtonModule, InputTextModule, PasswordModule, TagModule, TooltipModule],
    templateUrl: './user-detail.html'
})
export class UserDetailPage implements OnDestroy {
    private readonly api = inject(Api);
    private readonly auth = inject(Auth);
    private readonly notify = inject(Notify);
    private readonly router = inject(Router);

    readonly id = input.required<string>();
    readonly user = signal<UserRow | null>(null);
    readonly sessions = signal<SessionRow[]>([]);
    readonly saving = signal(false);
    form = { name: '', email: '', password: '' };
    passwordForm = { currentPassword: '', newPassword: '' };
    private readonly timer: ReturnType<typeof setInterval>;

    constructor() {
        effect(() => {
            const id = this.id();

            untracked(() => void this.load(id));
        });
        // lista de sessões sempre atual enquanto a tela está aberta
        this.timer = setInterval(() => void this.loadSessions(), SESSIONS_REFRESH_MS);
    }

    ngOnDestroy(): void {
        clearInterval(this.timer);
    }

    private async load(id: string): Promise<void> {
        try {
            const user = await this.api.get('/api/admin/users/{id}', { path: { id } });

            this.user.set(user);
            this.form = { name: user.name, email: user.email, password: '' };
            await this.loadSessions();
        } catch (err) {
            this.notify.error(err);
        }
    }

    async loadSessions(): Promise<void> {
        if (!this.user()) return;

        try {
            this.sessions.set(await this.api.get('/api/admin/users/{id}/sessions', { path: { id: this.id() } }));
        } catch {
            /* 401 já tratado pelo interceptor */
        }
    }

    isMobile(s: SessionRow): boolean {
        return /Android|iOS|iPhone|iPad/i.test(s.device);
    }

    async save(): Promise<void> {
        this.saving.set(true);

        try {
            const withPassword = !!this.form.password;
            const user = await this.api.patch('/api/admin/users/{id}', { name: this.form.name, email: this.form.email.trim(), ...(withPassword ? { password: this.form.password } : {}) }, { path: { id: this.id() } });

            this.user.set(user);
            this.form.password = '';
            if (user.isCurrentUser) await this.auth.refresh();
            this.notify.success(withPassword ? 'Usuário salvo. As sessões dele foram encerradas.' : 'Usuário salvo');
            await this.loadSessions();
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.saving.set(false);
        }
    }

    async changeOwnPassword(): Promise<void> {
        try {
            await this.api.put('/api/auth/password', this.passwordForm);
            this.passwordForm = { currentPassword: '', newPassword: '' };
            this.notify.success('Senha alterada. As outras sessões foram encerradas.');
            await this.loadSessions();
        } catch (err) {
            this.notify.error(err);
        }
    }

    async unlock(): Promise<void> {
        try {
            this.user.set(await this.api.patch('/api/admin/users/{id}', { unlock: true }, { path: { id: this.id() } }));
            this.notify.success('Login desbloqueado');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async revoke(s: SessionRow): Promise<void> {
        const msg = s.current ? 'Esta é a sessão deste navegador. Encerrá-la desloga você agora.' : `Encerrar a sessão de ${s.device} (${s.ip ?? 'IP desconhecido'})? O dispositivo é deslogado imediatamente.`;

        if (!(await this.notify.confirm(msg, { header: 'Encerrar sessão', accept: 'Encerrar' }))) return;

        try {
            const res = await this.api.delete('/api/admin/users/{id}/sessions/{sessionId}', { path: { id: this.id(), sessionId: s.id } });

            this.after(res, 'Sessão encerrada');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async revokeAll(keepCurrent: boolean): Promise<void> {
        const mine = this.user()?.isCurrentUser;
        const msg = keepCurrent ? 'Encerrar todas as outras sessões? Este navegador continua logado.' : mine ? 'Encerrar TODAS as suas sessões, inclusive esta? Você será deslogado agora.' : 'Encerrar todas as sessões deste usuário?';

        if (!(await this.notify.confirm(msg, { header: 'Encerrar sessões', accept: 'Encerrar' }))) return;

        try {
            const res = await this.api.delete('/api/admin/users/{id}/sessions', { path: { id: this.id() }, query: keepCurrent ? { keepCurrent: 'true' } : {} });

            this.after(res, `${res.revoked} sessão(ões) encerrada(s)`);
        } catch (err) {
            this.notify.error(err);
        }
    }

    private after(res: RevokeResult, message: string): void {
        if (res.loggedOut) {
            this.auth.loggedOut('Sessão encerrada. Você saiu deste navegador.');

            return;
        }

        this.notify.success(message);
        void this.loadSessions();
    }

    async remove(): Promise<void> {
        const u = this.user();

        if (!u || !(await this.notify.confirm(`Excluir o usuário ${u.name} (${u.email})? As sessões dele são encerradas.`, { header: 'Excluir usuário', accept: 'Excluir' }))) return;

        try {
            await this.api.delete('/api/admin/users/{id}', { path: { id: u.id } });
            this.notify.success('Usuário excluído');
            await this.router.navigateByUrl('/users');
        } catch (err) {
            this.notify.error(err);
        }
    }
}
