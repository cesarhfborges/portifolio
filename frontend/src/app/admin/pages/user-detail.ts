import {ChangeDetectionStrategy, Component, effect, inject, input, OnDestroy, signal, untracked} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {Router, RouterLink} from '@angular/router';
import {AdminApi, errorMessage} from '../core/api';
import {AdminAuth} from '../core/auth';
import {RevokeResult, SessionRow, UserRow} from '../core/models';
import {ToastService} from '../ui/toast';
import {ConfirmService} from '../ui/confirm';

const SESSIONS_REFRESH_MS = 15_000;

@Component({
  selector: 'app-admin-user-detail',
  imports: [DatePipe, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './user-detail.html',
})
export class UserDetailComponent implements OnDestroy {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AdminAuth);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  readonly user = signal<UserRow | null>(null);
  readonly sessions = signal<SessionRow[]>([]);
  readonly saving = signal(false);
  form = {name: '', email: '', password: ''};
  passwordForm = {currentPassword: '', newPassword: ''};
  private timer: ReturnType<typeof setInterval> | undefined;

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
      const user = await this.api.get<UserRow>(`/admin/users/${id}`);
      this.user.set(user);
      this.form = {name: user.name, email: user.email, password: ''};
      await this.loadSessions();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async loadSessions(): Promise<void> {
    if (!this.user()) return;
    try {
      this.sessions.set(await this.api.get<SessionRow[]>(`/admin/users/${this.id()}/sessions`));
    } catch {
      /* 401 já tratado pelo AdminAuth */
    }
  }

  async save(): Promise<void> {
    this.saving.set(true);
    try {
      const body: Record<string, string> = {name: this.form.name, email: this.form.email};
      if (this.form.password) body['password'] = this.form.password;
      const user = await this.api.patch<UserRow>(`/admin/users/${this.id()}`, body);
      this.user.set(user);
      this.form.password = '';
      if (user.isCurrentUser) await this.auth.refresh();
      this.toast.success(body['password'] ? 'Usuário salvo. As outras sessões dele foram encerradas.' :
        'Usuário salvo');
      await this.loadSessions();
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }

  async changeOwnPassword(): Promise<void> {
    try {
      await this.api.put('/auth/password', this.passwordForm);
      this.passwordForm = {currentPassword: '', newPassword: ''};
      this.toast.success('Senha alterada. As outras sessões foram encerradas.');
      await this.loadSessions();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async unlock(): Promise<void> {
    try {
      this.user.set(await this.api.patch<UserRow>(`/admin/users/${this.id()}`, {unlock: true}));
      this.toast.success('Login desbloqueado');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async revoke(s: SessionRow): Promise<void> {
    const msg = s.current
      ? 'Esta é a sessão deste navegador. Encerrá-la desloga você agora.'
      : `Encerrar a sessão de ${s.device} (${s.ip ?? 'IP desconhecido'})? O dispositivo é deslogado imediatamente.`;
    if (!(await this.confirm.ask(msg, {title: 'Encerrar sessão', confirmLabel: 'Encerrar'}))) return;
    try {
      const res = await this.api.delete<RevokeResult>(`/admin/users/${this.id()}/sessions/${s.id}`);
      this.after(res, 'Sessão encerrada');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async revokeAll(keepCurrent: boolean): Promise<void> {
    const mine = this.user()?.isCurrentUser;
    const msg = keepCurrent
      ? 'Encerrar todas as outras sessões? Este navegador continua logado.'
      : mine ? 'Encerrar TODAS as suas sessões, inclusive esta? Você será deslogado agora.'
        : 'Encerrar todas as sessões deste usuário?';
    if (!(await this.confirm.ask(msg, {title: 'Encerrar sessões', confirmLabel: 'Encerrar'}))) return;
    try {
      const res = await this.api.delete<RevokeResult>(`/admin/users/${this.id()}/sessions`,
        keepCurrent ? {keepCurrent: true} : undefined);
      this.after(res, `${res.revoked} sessão(ões) encerrada(s)`);
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  private after(res: RevokeResult, message: string): void {
    if (res.loggedOut) {
      this.auth.loggedOut('Sessão encerrada. Você saiu deste navegador.');
      return;
    }
    this.toast.success(message);
    void this.loadSessions();
  }

  async remove(): Promise<void> {
    const u = this.user();
    if (!u || !(await this.confirm.ask(`Excluir o usuário ${u.name} (${u.email})? As sessões dele são encerradas.`,
      {title: 'Excluir usuário', confirmLabel: 'Excluir'}))) return;
    try {
      await this.api.delete(`/admin/users/${u.id}`);
      this.toast.success('Usuário excluído');
      await this.router.navigateByUrl('/admin/users');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
