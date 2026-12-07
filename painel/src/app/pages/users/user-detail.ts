import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { AuditEntry, RevokeResult, SessionRow, UserRow } from '@/app/core/api/types';
import { relativeTime } from '@/app/core/ui/dates';
import { Auth } from '@/app/core/auth/auth';
import { Notify } from '@/app/core/ui/notify';

const SESSIONS_REFRESH_MS = 15_000;
const ACTIVITY_SIZE = 8;

const ACTIONS: Record<string, { verb: string; icon: string; bg: string }> = {
    LOGIN: { verb: 'Entrou no painel', icon: 'pi-sign-in', bg: 'bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300' },
    LOGOUT: { verb: 'Saiu do painel', icon: 'pi-sign-out', bg: 'bg-surface-100 text-surface-600 dark:bg-surface-800 dark:text-surface-300' },
    LOGIN_FAILED: { verb: 'Tentativa de login falhou', icon: 'pi-exclamation-triangle', bg: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300' },
    CREATE: { verb: 'Criou', icon: 'pi-plus', bg: 'bg-green-100 text-green-700 dark:bg-green-400/15 dark:text-green-300' },
    UPDATE: { verb: 'Alterou', icon: 'pi-pencil', bg: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300' },
    DELETE: { verb: 'Excluiu', icon: 'pi-trash', bg: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300' },
    REORDER: { verb: 'Reordenou', icon: 'pi-sort', bg: 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300' },
    PASSWORD_CHANGE: { verb: 'Trocou a senha', icon: 'pi-key', bg: 'bg-purple-100 text-purple-700 dark:bg-purple-400/15 dark:text-purple-300' },
    SESSION_REVOKE: { verb: 'Encerrou sessão', icon: 'pi-power-off', bg: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300' },
    IMPORT: { verb: 'Importou', icon: 'pi-download', bg: 'bg-green-100 text-green-700 dark:bg-green-400/15 dark:text-green-300' },
    EXPORT: { verb: 'Exportou', icon: 'pi-upload', bg: 'bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300' }
};

/** Nomes amigáveis das entidades do log. */
const ENTITIES: Record<string, string> = {
    User: 'usuário',
    Session: 'sessão',
    SiteSetting: 'configuração',
    Profile: 'perfil',
    Section: 'seção',
    Experience: 'experiência',
    Education: 'formação',
    Skill: 'skill',
    Project: 'projeto',
    SocialLink: 'link social',
    UiString: 'textos',
    Media: 'mídia',
    ContactMessage: 'mensagem'
};

@Component({
    selector: 'app-user-detail',
    standalone: true,
    imports: [DatePipe, FormsModule, RouterLink, ButtonModule, IconFieldModule, InputIconModule, InputTextModule, PasswordModule, TagModule, TooltipModule],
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
    readonly activity = signal<AuditEntry[]>([]);
    readonly saving = signal(false);
    /** relógio para os tempos relativos ("há 5 minutos") se atualizarem */
    private readonly now = signal(Date.now());

    readonly initials = computed(() => {
        const parts = (this.user()?.name ?? '').trim().split(/\s+/).filter(Boolean);
        return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
    });

    readonly stats = computed(() => {
        const u = this.user();
        this.now();
        if (!u) return [];
        return [
            { label: 'Último login', icon: 'pi-clock', value: u.lastLoginAt ? relativeTime(u.lastLoginAt) : 'nunca', hint: u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('pt-BR') : '' },
            { label: 'Dispositivos', icon: 'pi-desktop', value: String(this.sessions().length || u.activeSessions), hint: 'Sessões ativas agora' },
            { label: 'Falhas de login', icon: 'pi-shield', value: String(u.failedLogins), hint: 'Senhas erradas seguidas desde o último acesso' },
            { label: 'Conta criada', icon: 'pi-calendar', value: new Date(u.createdAt).toLocaleDateString('pt-BR'), hint: relativeTime(u.createdAt) }
        ];
    });
    form = { name: '', email: '', password: '' };
    passwordForm = { currentPassword: '', newPassword: '' };
    private readonly timer: ReturnType<typeof setInterval>;

    constructor() {
        effect(() => {
            const id = this.id();

            untracked(() => void this.load(id));
        });
        // lista de sessões sempre atual enquanto a tela está aberta
        this.timer = setInterval(() => {
            this.now.set(Date.now());
            void this.loadSessions();
        }, SESSIONS_REFRESH_MS);
    }

    ngOnDestroy(): void {
        clearInterval(this.timer);
    }

    private async load(id: string): Promise<void> {
        try {
            const user = await this.api.get('/api/admin/users/{id}', { path: { id } });

            this.user.set(user);
            this.form = { name: user.name, email: user.email, password: '' };
            await Promise.all([this.loadSessions(), this.loadActivity()]);
        } catch (err) {
            this.notify.error(err);
        }
    }

    private async loadActivity(): Promise<void> {
        try {
            const res = await this.api.get('/api/admin/audit', { query: { page: 1, pageSize: ACTIVITY_SIZE, userId: this.id() } });
            this.activity.set(res.items);
        } catch {
            this.activity.set([]);
        }
    }

    rel(value: string): string {
        this.now();
        return relativeTime(value, this.now());
    }

    sessionHint(s: SessionRow): string {
        const f = (v: string) => new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
        return `Entrou ${f(s.createdAt)} · último acesso ${f(s.lastSeenAt)} · expira ${f(s.expiresAt)}${s.userAgent ? '\n' + s.userAgent : ''}`;
    }

    actionStyle(action: string): { icon: string; bg: string } {
        return ACTIONS[action] ?? { icon: 'pi-circle', bg: 'bg-surface-100 text-surface-600 dark:bg-surface-800' };
    }

    describe(a: AuditEntry): string {
        const meta = ACTIONS[a.action];
        const verb = meta?.verb ?? a.action;
        if (['LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'PASSWORD_CHANGE'].includes(a.action)) return verb;
        const entity = ENTITIES[a.entity] ?? a.entity;
        const id = a.entity === 'SiteSetting' && a.entityId ? ` “${a.entityId}”` : '';
        return `${verb} ${entity}${id}`;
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
            await Promise.all([this.loadSessions(), this.loadActivity()]);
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
