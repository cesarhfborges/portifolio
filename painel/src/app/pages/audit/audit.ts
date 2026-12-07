import { Component, inject, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Api } from '@/app/core/api/api';
import type { AuditEntry } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';

const PAGE_SIZE = 50;

@Component({
    selector: 'app-audit',
    standalone: true,
    imports: [DatePipe, JsonPipe, FormsModule, TableModule, SelectModule, ButtonModule, TagModule],
    template: `
        <div class="card">
            <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div>
                    <div class="font-semibold text-xl">Auditoria</div>
                    <small class="text-muted-color">Quem fez o quê, quando e de onde · {{ total() }} registro(s)</small>
                </div>
                <div class="flex flex-wrap gap-2">
                    <p-select [options]="actions" [ngModel]="action()" (ngModelChange)="action.set($event); reload()" placeholder="Todas as ações" [showClear]="true" ariaLabel="Ação" />
                    <p-select [options]="entities" [ngModel]="entity()" (ngModelChange)="entity.set($event); reload()" placeholder="Todas as entidades" [showClear]="true" [filter]="true" ariaLabel="Entidade" />
                </div>
            </div>

            <p-table [value]="items()" dataKey="id" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize" [first]="first()" [totalRecords]="total()" [loading]="loading()" [tableStyle]="{ 'min-width': '56rem' }">
                <ng-template #header>
                    <tr>
                        <th style="width: 3rem"></th>
                        <th>Quando</th>
                        <th>Ação</th>
                        <th>Entidade</th>
                        <th>Usuário</th>
                        <th>IP</th>
                    </tr>
                </ng-template>
                <ng-template #body let-a let-expanded="expanded">
                    <tr>
                        <td>
                            @if (a.diff) {
                                <p-button type="button" [pRowToggler]="a" [text]="true" [rounded]="true" severity="secondary" [icon]="expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" ariaLabel="Detalhes" />
                            }
                        </td>
                        <td class="whitespace-nowrap">{{ a.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                        <td><p-tag [value]="a.action" [severity]="severity(a.action)" styleClass="font-mono" /></td>
                        <td>
                            {{ a.entity }} <span class="font-mono text-xs text-muted-color">{{ a.entityId }}</span>
                        </td>
                        <td>{{ a.user?.name ?? '—' }}</td>
                        <td class="font-mono text-sm">{{ a.ip }}</td>
                    </tr>
                </ng-template>
                <ng-template #expandedrow let-a>
                    <tr>
                        <td colspan="6">
                            <pre class="max-h-72 overflow-auto rounded-border bg-surface-100 dark:bg-surface-800 p-4 text-sm m-0">{{ a.diff | json }}</pre>
                        </td>
                    </tr>
                </ng-template>
                <ng-template #emptymessage>
                    <tr>
                        <td colspan="6" class="text-center text-muted-color py-8">Nenhum registro.</td>
                    </tr>
                </ng-template>
            </p-table>
        </div>
    `
})
/** A tabela é lazy: ela mesma pede a primeira página ao aparecer. */
export class AuditPage {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly pageSize = PAGE_SIZE;
    readonly items = signal<AuditEntry[]>([]);
    readonly total = signal(0);
    readonly first = signal(0);
    readonly loading = signal(false);
    readonly action = signal<string | null>(null);
    readonly entity = signal<string | null>(null);
    readonly actions = ['CREATE', 'UPDATE', 'DELETE', 'REORDER', 'LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'PASSWORD_CHANGE', 'SESSION_REVOKE'];
    readonly entities = ['User', 'Session', 'Profile', 'Experience', 'Education', 'Skill', 'Project', 'SocialLink', 'Section', 'UiString', 'SiteSetting', 'Media', 'ContactMessage', 'RateLimit'];
    onLazy(e: TableLazyLoadEvent): void {
        this.first.set(e.first ?? 0);
        void this.load();
    }

    reload(): void {
        this.first.set(0);
        void this.load();
    }

    severity(action: string): 'danger' | 'warn' | 'success' | 'info' | 'secondary' {
        if (action === 'DELETE' || action === 'LOGIN_FAILED' || action === 'SESSION_REVOKE') return 'danger';
        if (action === 'UPDATE' || action === 'PASSWORD_CHANGE' || action === 'REORDER') return 'warn';
        if (action === 'CREATE') return 'success';
        if (action.startsWith('LOG')) return 'info';

        return 'secondary';
    }

    private async load(): Promise<void> {
        this.loading.set(true);

        try {
            const res = await this.api.get('/api/admin/audit', { query: { page: this.first() / PAGE_SIZE + 1, pageSize: PAGE_SIZE, action: this.action() ?? undefined, entity: this.entity() ?? undefined } });

            this.items.set(res.items);
            this.total.set(res.total);
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }
}
