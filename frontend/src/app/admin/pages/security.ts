import {ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {RateLimitBucket, RateLimitEntry, SecuritySettings} from '../core/models';
import {SettingsApi} from '../core/settings';
import {ToastService} from '../ui/toast';
import {ConfirmService} from '../ui/confirm';
import {ChipsInputComponent} from '../ui/fields';

@Component({
  selector: 'app-admin-security',
  imports: [DatePipe, FormsModule, ChipsInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './security.html',
})
export class SecurityComponent implements OnInit, OnDestroy {
  private readonly api = inject(AdminApi);
  private readonly settings = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  readonly sec = signal<SecuritySettings | null>(null);
  readonly entries = signal<RateLimitEntry[]>([]);
  private timer: ReturnType<typeof setInterval> | undefined;

  readonly buckets: {key: RateLimitBucket; label: string; hint: string}[] = [
    {key: 'global', label: 'Geral', hint: 'Toda requisição à API, por IP.'},
    {key: 'login', label: 'Login', hint: 'Tentativas de login (certas ou erradas), por IP.'},
    {key: 'contact', label: 'Formulário de contato', hint: 'Envios de mensagem, por IP.'},
    {key: 'admin', label: 'Painel', hint: 'Chamadas do painel e da conta, por IP.'},
    {key: 'upload', label: 'Uploads', hint: 'Envio de arquivos, por IP.'},
  ];
  readonly windows = [
    {value: 60, label: 'por minuto'}, {value: 300, label: 'a cada 5 min'}, {value: 900, label: 'a cada 15 min'},
    {value: 3600, label: 'por hora'}, {value: 86400, label: 'por dia'},
  ];

  async ngOnInit(): Promise<void> {
    try {
      this.sec.set((await this.settings.all()).security);
      await this.loadEntries();
      this.timer = setInterval(() => void this.loadEntries(), 5000);
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }

  isPreset(seconds: number): boolean {
    return this.windows.some(w => w.value === seconds);
  }

  windowLabel(seconds: number): string {
    return this.windows.find(w => w.value === seconds)?.label ?? `a cada ${seconds}s`;
  }

  async loadEntries(): Promise<void> {
    try {
      this.entries.set(await this.api.get<RateLimitEntry[]>('/admin/security/rate-limit'));
    } catch {
      /* silencioso no polling */
    }
  }

  async save(): Promise<void> {
    const s = this.sec()!;
    for (const b of this.buckets) {
      const r = s.rateLimit.rules[b.key];
      r.max = Number(r.max);
      r.windowSeconds = Number(r.windowSeconds);
    }
    s.loginLockout.maxAttempts = Number(s.loginLockout.maxAttempts);
    s.loginLockout.lockMinutes = Number(s.loginLockout.lockMinutes);
    try {
      this.sec.set(await this.settings.save('security', s));
      this.toast.success('Regras salvas — já estão valendo');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async clear(ip?: string): Promise<void> {
    if (!ip && !(await this.confirm.ask('Zerar todos os contadores? Todos os IPs bloqueados são liberados.',
      {confirmLabel: 'Zerar', danger: false}))) return;
    try {
      const {cleared} = await this.api.delete<{cleared: number}>('/admin/security/rate-limit', ip ? {ip} : undefined);
      this.toast.success(`${cleared} contador(es) zerado(s)`);
      await this.loadEntries();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  allow(ip: string): void {
    const s = this.sec()!;
    if (!s.rateLimit.allowList.includes(ip)) s.rateLimit.allowList = [...s.rateLimit.allowList, ip];
    this.sec.set({...s});
    this.toast.info(`${ip} adicionado à lista de liberados — clique em "Salvar regras"`);
  }
}
