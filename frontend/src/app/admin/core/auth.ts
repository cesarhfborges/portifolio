import {DestroyRef, inject, Injectable, signal} from '@angular/core';
import {Router} from '@angular/router';
import {AdminApi} from './api';
import {AdminUser} from './models';
import {ToastService} from '../ui/toast';

const WATCH_INTERVAL_MS = 30_000;

/**
 * Sessão do painel. O cookie é httpOnly: o front só sabe se está logado perguntando
 * à API (/auth/session). Enquanto o painel está aberto, a sessão é conferida a cada 30 s
 * e ao voltar o foco para a aba — uma sessão encerrada em outro dispositivo cai aqui.
 */
@Injectable({providedIn: 'root'})
export class AdminAuth {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly user = signal<AdminUser | null>(null);
  private checked = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly onFocus = () => {
    if (document.visibilityState === 'visible') void this.refresh();
  };

  constructor() {
    this.api.onUnauthorized = () => this.sessionLost();
    inject(DestroyRef).onDestroy(() => this.stopWatch());
  }

  /** Usado pelos guards: consulta a API uma vez e depois usa o estado em memória. */
  async ensure(): Promise<boolean> {
    if (!this.checked) await this.refresh();
    return !!this.user();
  }

  async refresh(): Promise<void> {
    try {
      const {user} = await this.api.get<{user: AdminUser | null}>('/auth/session');
      if (!user && this.user()) {
        this.sessionLost();
        return;
      }
      this.user.set(user);
      if (user) this.startWatch();
    } catch {
      /* sem conexão: mantém o estado atual */
    } finally {
      this.checked = true;
    }
  }

  async login(email: string, password: string): Promise<void> {
    const {user} = await this.api.post<{user: AdminUser}>('/auth/login', {email, password});
    this.user.set(user);
    this.checked = true;
    this.startWatch();
  }

  async logout(): Promise<void> {
    try {
      await this.api.post('/auth/logout');
    } finally {
      this.loggedOut();
    }
  }

  /** A sessão deste navegador foi encerrada por uma ação no próprio painel. */
  loggedOut(message?: string): void {
    this.stopWatch();
    this.user.set(null);
    if (message) this.toast.info(message);
    void this.router.navigateByUrl('/admin/login');
  }

  private sessionLost(): void {
    if (!this.user()) return;
    this.loggedOut('Sua sessão foi encerrada. Entre novamente.');
  }

  private startWatch(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.refresh(), WATCH_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onFocus);
    window.addEventListener('focus', this.onFocus);
  }

  private stopWatch(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.onFocus);
    window.removeEventListener('focus', this.onFocus);
  }
}
