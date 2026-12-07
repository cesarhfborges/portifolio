import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {RouterLink} from '@angular/router';
import {AdminApi, errorMessage} from '../core/api';
import {UserRow} from '../core/models';
import {ToastService} from '../ui/toast';

@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-white">Usuários e sessões</h1>
        <p class="text-sm text-slate-400">Todos os usuários têm acesso completo ao painel. Abra um usuário para ver e
          encerrar as sessões ativas.</p>
      </div>
      <button type="button" class="adm-btn adm-btn-primary" (click)="creating.set(!creating())">+ Novo usuário</button>
    </div>

    @if (creating()) {
      <form class="adm-card mb-4 grid gap-3 md:grid-cols-3" (ngSubmit)="create()" #f="ngForm">
        <label class="block"><span class="adm-label">Nome</span>
          <input class="adm-input" name="name" required [(ngModel)]="draft.name" /></label>
        <label class="block"><span class="adm-label">E-mail</span>
          <input class="adm-input" type="email" name="email" required [(ngModel)]="draft.email" /></label>
        <label class="block"><span class="adm-label">Senha inicial</span>
          <input class="adm-input" type="password" name="password" required minlength="8" autocomplete="new-password"
                 [(ngModel)]="draft.password" /></label>
        <div class="flex justify-end gap-2 md:col-span-3">
          <button type="button" class="adm-btn" (click)="creating.set(false)">Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary" [disabled]="f.invalid">Criar</button>
        </div>
      </form>
    }

    <div class="adm-card overflow-x-auto p-0">
      <table class="adm-table">
        <thead><tr><th>Usuário</th><th>Último login</th><th>Sessões ativas</th><th>Situação</th><th></th></tr></thead>
        <tbody>
          @for (u of users(); track u.id) {
            <tr class="hover:bg-[#16203f]/50">
              <td>
                <p class="text-white">{{ u.name }}
                  @if (u.isCurrentUser) { <span class="adm-badge ml-1 border-[#16f2b3]/60 text-[#16f2b3]">você</span> }
                </p>
                <p class="text-xs text-slate-400">{{ u.email }}</p>
              </td>
              <td class="text-sm">{{ u.lastLoginAt ? (u.lastLoginAt | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
              <td>{{ u.activeSessions }}</td>
              <td>
                @if (u.lockedUntil) {
                  <span class="adm-badge border-amber-500/60 text-amber-300">bloqueado até {{ u.lockedUntil | date:
                    'HH:mm' }}</span>
                } @else {
                  <span class="adm-badge border-emerald-500/60 text-emerald-300">ativo</span>
                }
              </td>
              <td class="text-right"><a class="adm-btn adm-btn-sm" [routerLink]="['/admin/users', u.id]">Abrir</a></td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class UsersComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly users = signal<UserRow[]>([]);
  readonly creating = signal(false);
  draft = {name: '', email: '', password: ''};

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.users.set(await this.api.get<UserRow[]>('/admin/users'));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async create(): Promise<void> {
    try {
      await this.api.post('/admin/users', this.draft);
      this.toast.success('Usuário criado');
      this.draft = {name: '', email: '', password: ''};
      this.creating.set(false);
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
