import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {RouterLink} from '@angular/router';
import {AdminApi, errorMessage} from '../core/api';
import {Dashboard} from '../core/models';
import {ToastService} from '../ui/toast';
import {AdminAuth} from '../core/auth';

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-1 text-2xl font-semibold text-white">Olá, {{ auth.user()?.name }}</h1>
    <p class="mb-6 text-sm text-slate-400">Resumo do portfólio.</p>
    @if (data(); as d) {
      <div class="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        @for (c of cards; track c.key) {
          <a [routerLink]="c.link" class="adm-card p-4 transition-colors hover:border-pink-500/60">
            <span class="block text-3xl font-semibold text-white">{{ d.counts[c.key] ?? 0 }}</span>
            <span class="text-sm text-slate-400">{{ c.label }}</span>
          </a>
        }
      </div>
      <div class="mb-6 grid gap-3 md:grid-cols-2">
        <a routerLink="/admin/messages" class="adm-card flex items-center justify-between p-4 hover:border-pink-500/60">
          <span class="text-sm text-slate-300">Mensagens não lidas</span>
          <span class="text-2xl font-semibold" [class.text-pink-400]="d.unreadMessages">{{ d.unreadMessages }}</span>
        </a>
        <a routerLink="/admin/security" class="adm-card flex items-center justify-between p-4 hover:border-pink-500/60">
          <span class="text-sm text-slate-300">IPs bloqueados pelo rate limit agora</span>
          <span class="text-2xl font-semibold" [class.text-amber-400]="d.blockedIps">{{ d.blockedIps }}</span>
        </a>
      </div>
      <div class="adm-card">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="font-semibold text-white">Atividade recente</h2>
          <a routerLink="/admin/audit" class="text-sm text-slate-400 hover:text-white">Ver tudo →</a>
        </div>
        <ul class="divide-y divide-[#1b2c6850] text-sm">
          @for (a of d.recentActivity; track a.id) {
            <li class="flex flex-wrap items-center gap-2 py-2">
              <span class="adm-badge border-[#25366f] font-mono">{{ a.action }}</span>
              <span class="text-slate-300">{{ a.entity }}</span>
              <span class="text-slate-500">por {{ a.user?.name ?? 'sistema' }}</span>
              <span class="ml-auto text-xs text-slate-500">{{ a.createdAt | date: 'dd/MM HH:mm' }}</span>
            </li>
          } @empty {
            <li class="py-4 text-slate-400">Nada ainda.</li>
          }
        </ul>
      </div>
    } @else {
      <p class="text-slate-400">Carregando…</p>
    }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AdminAuth);
  readonly data = signal<Dashboard | null>(null);
  readonly cards = [
    {key: 'experiences', label: 'Experiências', link: '/admin/content/experiences'},
    {key: 'educations', label: 'Cursos', link: '/admin/content/educations'},
    {key: 'skills', label: 'Skills', link: '/admin/content/skills'},
    {key: 'projects', label: 'Projetos', link: '/admin/content/projects'},
    {key: 'socialLinks', label: 'Links sociais', link: '/admin/content/social-links'},
    {key: 'media', label: 'Arquivos de mídia', link: '/admin/media'},
    {key: 'uiStrings', label: 'Textos (por idioma)', link: '/admin/ui-strings'},
    {key: 'users', label: 'Usuários', link: '/admin/users'},
  ];

  async ngOnInit(): Promise<void> {
    try {
      this.data.set(await this.api.get<Dashboard>('/admin/dashboard'));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
