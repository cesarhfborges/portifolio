import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe, JsonPipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {AuditEntry} from '../core/models';
import {ToastService} from '../ui/toast';

@Component({
  selector: 'app-admin-audit',
  imports: [DatePipe, JsonPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-1 text-2xl font-semibold text-white">Auditoria</h1>
    <p class="mb-4 text-sm text-slate-400">Quem fez o quê, quando e de onde.</p>
    <div class="mb-4 flex flex-wrap gap-2">
      <select class="adm-input max-w-48" name="action" aria-label="Ação" [ngModel]="action()"
              (ngModelChange)="action.set($event); go(1)">
        <option value="">Todas as ações</option>
        @for (a of actions; track a) { <option [value]="a">{{ a }}</option> }
      </select>
      <select class="adm-input max-w-48" name="entity" aria-label="Entidade" [ngModel]="entity()"
              (ngModelChange)="entity.set($event); go(1)">
        <option value="">Todas as entidades</option>
        @for (e of entities; track e) { <option [value]="e">{{ e }}</option> }
      </select>
      <span class="ml-auto self-center text-sm text-slate-400">{{ total() }} registro(s)</span>
    </div>
    <div class="adm-card overflow-x-auto p-0">
      <table class="adm-table">
        <thead><tr><th>Quando</th><th>Ação</th><th>Entidade</th><th>Usuário</th><th>IP</th><th></th></tr></thead>
        <tbody>
          @for (a of items(); track a.id) {
            <tr>
              <td class="text-xs whitespace-nowrap">{{ a.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
              <td><span class="adm-badge border-[#25366f] font-mono">{{ a.action }}</span></td>
              <td class="text-sm">{{ a.entity }} <span class="font-mono text-xs text-slate-500">{{ a.entityId
                }}</span></td>
              <td class="text-sm">{{ a.user?.name ?? '—' }}</td>
              <td class="font-mono text-xs">{{ a.ip }}</td>
              <td>
                @if (a.diff) {
                  <button type="button" class="adm-btn adm-btn-sm" (click)="open.set(open() === a.id ? null : a.id)">
                    {{ open() === a.id ? 'Ocultar' : 'Detalhes' }}</button>
                }
              </td>
            </tr>
            @if (open() === a.id) {
              <tr><td colspan="6">
                <pre class="max-h-72 overflow-auto rounded bg-[#0b1120] p-3 font-mono text-xs text-slate-300">{{ a.diff
                  | json }}</pre>
              </td></tr>
            }
          }
        </tbody>
      </table>
    </div>
    <div class="mt-4 flex justify-center gap-2">
      <button type="button" class="adm-btn adm-btn-sm" [disabled]="page() === 1" (click)="go(page() - 1)">←</button>
      <span class="self-center text-sm text-slate-400">página {{ page() }}</span>
      <button type="button" class="adm-btn adm-btn-sm" [disabled]="page() * 50 >= total()"
        (click)="go(page() + 1)">→</button>
    </div>
  `,
})
export class AuditComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly items = signal<AuditEntry[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly action = signal('');
  readonly entity = signal('');
  readonly open = signal<string | null>(null);
  readonly actions = ['CREATE', 'UPDATE', 'DELETE', 'REORDER', 'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'PASSWORD_CHANGE',
    'SESSION_REVOKE'];
  readonly entities = ['User', 'Session', 'Profile', 'Experience', 'Education', 'Skill', 'Project', 'SocialLink',
    'Section', 'UiString', 'SiteSetting', 'Media', 'ContactMessage', 'RateLimit'];

  async ngOnInit(): Promise<void> {
    await this.go(1);
  }

  async go(page: number): Promise<void> {
    this.page.set(page);
    try {
      const res = await this.api.get<{items: AuditEntry[]; total: number}>('/admin/audit',
        {page, pageSize: 50, action: this.action(), entity: this.entity()});
      this.items.set(res.items);
      this.total.set(res.total);
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
