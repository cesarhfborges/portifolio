import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ToolbarModule } from 'primeng/toolbar';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import { Notify } from '@/app/core/ui/notify';
import { RESOURCES } from './configs';

type Row = Record<string, unknown> & { id: string; visible?: boolean };

/** Lista de qualquer conteúdo ordenável: arrastar para reordenar, ocultar, editar e excluir. */
@Component({
    selector: 'app-content-list',
    standalone: true,
    imports: [FormsModule, RouterLink, TableModule, ButtonModule, ToolbarModule, ToggleSwitchModule, TooltipModule, IconFieldModule, InputIconModule, InputTextModule],
    template: `
        @if (config(); as cfg) {
            <div class="card">
                <p-toolbar styleClass="mb-6">
                    <ng-template #start>
                        <div>
                            <div class="font-semibold text-xl">{{ cfg.title }}</div>
                            <small class="text-muted-color">{{ cfg.description ? cfg.description + ' ' : '' }}Arraste pela alça para mudar a ordem no site.</small>
                        </div>
                    </ng-template>
                    <ng-template #end>
                        <div class="flex flex-wrap gap-2">
                            @if (dirtyOrder()) {
                                <p-button label="Salvar ordem" icon="pi pi-check" severity="success" (onClick)="saveOrder()" />
                                <p-button label="Desfazer" icon="pi pi-undo" severity="secondary" [text]="true" (onClick)="load()" />
                            }
                            <p-button label="Adicionar" icon="pi pi-plus" [routerLink]="['/content', cfg.key, 'new']" />
                        </div>
                    </ng-template>
                </p-toolbar>

                <p-table [value]="rows()" dataKey="id" [loading]="loading()" (onRowReorder)="dirtyOrder.set(true)" [tableStyle]="{ 'min-width': '50rem' }" [rowHover]="true">
                    <ng-template #header>
                        <tr>
                            <th style="width: 3rem"></th>
                            @for (c of cfg.columns; track c.label) {
                                <th>{{ c.label }}</th>
                            }
                            <th style="width: 7rem">Visível</th>
                            <th style="width: 8rem"></th>
                        </tr>
                    </ng-template>
                    <ng-template #body let-row let-index="rowIndex">
                        <tr [pReorderableRow]="index" [class.opacity-60]="row.visible === false">
                            <td><i class="pi pi-bars cursor-move text-muted-color" pReorderableRowHandle aria-label="Arrastar"></i></td>
                            @for (c of cfg.columns; track c.label; let first = $first) {
                                <td>
                                    <div class="flex items-center gap-3">
                                        @if (c.image) {
                                            <span class="checker flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-border">
                                                @if (thumb(c.image(row)); as src) {
                                                    <img [src]="src" alt="" class="max-h-full max-w-full" />
                                                }
                                            </span>
                                        }
                                        @if (first) {
                                            <a [routerLink]="['/content', cfg.key, row.id]" class="font-medium text-color hover:text-primary">{{ c.value(row) || '—' }}</a>
                                        } @else {
                                            <span class="text-muted-color">{{ c.value(row) }}</span>
                                        }
                                    </div>
                                </td>
                            }
                            <td><p-toggleswitch [ngModel]="row.visible" (ngModelChange)="toggleVisible(row)" [ariaLabel]="'Visível'" /></td>
                            <td class="text-right whitespace-nowrap">
                                <p-button icon="pi pi-pencil" [rounded]="true" [text]="true" pTooltip="Editar" [routerLink]="['/content', cfg.key, row.id]" ariaLabel="Editar" />
                                <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger" pTooltip="Excluir" (onClick)="remove(row, cfg.columns[0].value(row))" ariaLabel="Excluir" />
                            </td>
                        </tr>
                    </ng-template>
                    <ng-template #emptymessage>
                        <tr>
                            <td [attr.colspan]="cfg.columns.length + 3" class="text-center text-muted-color py-8">Nada cadastrado ainda.</td>
                        </tr>
                    </ng-template>
                </p-table>
            </div>
        } @else {
            <div class="card">Conteúdo desconhecido.</div>
        }
    `
})
export class ContentList {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);

    /** parâmetro de rota (withComponentInputBinding) */
    readonly resource = input.required<string>();
    readonly config = computed(() => RESOURCES[this.resource()]);
    readonly rows = signal<Row[]>([]);
    readonly loading = signal(true);
    readonly dirtyOrder = signal(false);

    constructor() {
        effect(() => {
            if (this.config()) untracked(() => void this.load());
        });
    }

    async load(): Promise<void> {
        this.loading.set(true);

        try {
            const cfg = this.config()!;
            const rows = await this.api.raw<Row[]>('get', cfg.path);

            this.rows.set(cfg.filter ? rows.filter(cfg.filter) : rows);
            this.dirtyOrder.set(false);
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    async saveOrder(): Promise<void> {
        try {
            await this.api.raw('put', `${this.config()!.path}/order`, { ids: this.rows().map((r) => r.id) });
            this.dirtyOrder.set(false);
            this.notify.success('Ordem salva');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async toggleVisible(row: Row): Promise<void> {
        try {
            const updated = await this.api.raw<Row>('put', `${this.config()!.path}/${row.id}`, { visible: !row.visible });

            this.rows.update((list) => list.map((r) => (r.id === row.id ? { ...r, visible: updated.visible } : r)));
        } catch (err) {
            this.notify.error(err);
            this.rows.update((list) => [...list]);
        }
    }

    async remove(row: Row, label: string): Promise<void> {
        const cfg = this.config()!;

        if (!(await this.notify.confirm(`Excluir ${cfg.singular} "${label}"? Esta ação não pode ser desfeita.`, { header: 'Excluir', accept: 'Excluir' }))) return;

        try {
            await this.api.raw('delete', `${cfg.path}/${row.id}`);
            this.rows.update((list) => list.filter((r) => r.id !== row.id));
            this.notify.success('Excluído');
        } catch (err) {
            this.notify.error(err);
        }
    }

    thumb(url: string | null): string | null {
        if (!url) return null;

        return url.startsWith('assets/') ? `/${url}` : url;
    }
}
