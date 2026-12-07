import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ToolbarModule } from 'primeng/toolbar';
import { Api } from '@/app/core/api/api';
import type { UiStringRow } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';

interface Draft {
    key: string;
    pt: string;
    en: string;
    isNew: boolean;
}

@Component({
    selector: 'app-ui-strings',
    standalone: true,
    imports: [FormsModule, TableModule, ButtonModule, DialogModule, InputTextModule, TextareaModule, IconFieldModule, InputIconModule, ToggleSwitchModule, TagModule, ToolbarModule],
    template: `
        <div class="card">
            <p-toolbar styleClass="mb-6">
                <ng-template #start>
                    <div>
                        <div class="font-semibold text-xl">Textos e traduções</div>
                        <small class="text-muted-color">Todos os textos fixos do site, em português e inglês.</small>
                    </div>
                </ng-template>
                <ng-template #end>
                    <p-button label="Novo texto" icon="pi pi-plus" (onClick)="newKey()" />
                </ng-template>
            </p-toolbar>

            <div class="flex flex-wrap items-center gap-4 mb-4">
                <p-iconfield>
                    <p-inputicon class="pi pi-search" />
                    <input pInputText placeholder="Buscar por chave ou texto" aria-label="Buscar" [ngModel]="query()" (ngModelChange)="query.set($event)" />
                </p-iconfield>
                <div class="flex items-center gap-2">
                    <p-toggleswitch inputId="missing" [ngModel]="missingOnly()" (ngModelChange)="missingOnly.set($event)" />
                    <label for="missing">Só sem tradução em inglês ({{ missingCount() }})</label>
                </div>
            </div>

            <p-table [value]="filtered()" dataKey="key" [paginator]="true" [rows]="25" [rowsPerPageOptions]="[25, 50, 100]" [rowHover]="true" [tableStyle]="{ 'min-width': '50rem' }" [loading]="loading()">
                <ng-template #header>
                    <tr>
                        <th pSortableColumn="key" style="width: 25%">Chave <p-sortIcon field="key" /></th>
                        <th>Português</th>
                        <th>English</th>
                        <th style="width: 7rem"></th>
                    </tr>
                </ng-template>
                <ng-template #body let-r>
                    <tr>
                        <td class="font-mono text-sm text-primary break-all">{{ r.key }}</td>
                        <td>
                            <span class="line-clamp-2">{{ r.values['pt-BR'] }}</span>
                        </td>
                        <td>
                            @if (r.values['en']) {
                                <span class="line-clamp-2">{{ r.values['en'] }}</span>
                            } @else {
                                <p-tag value="sem tradução" severity="warn" />
                            }
                        </td>
                        <td class="text-right whitespace-nowrap">
                            <p-button icon="pi pi-pencil" [rounded]="true" [text]="true" (onClick)="edit(r)" ariaLabel="Editar" />
                            <p-button icon="pi pi-trash" [rounded]="true" [text]="true" severity="danger" (onClick)="remove(r)" ariaLabel="Excluir" />
                        </td>
                    </tr>
                </ng-template>
                <ng-template #emptymessage>
                    <tr>
                        <td colspan="4" class="text-center text-muted-color py-8">Nenhum texto encontrado.</td>
                    </tr>
                </ng-template>
            </p-table>
        </div>

        <p-dialog [visible]="!!draft()" (visibleChange)="!$event && draft.set(null)" [modal]="true" [header]="draft()?.isNew ? 'Novo texto' : 'Editar texto'" [style]="{ width: 'min(48rem, 96vw)' }">
            @if (draft(); as d) {
                <form id="ui-string-form" class="flex flex-col gap-5" (ngSubmit)="save()" #f="ngForm">
                    <div class="flex flex-col gap-2">
                        <label for="us-key" class="font-medium">Chave</label>
                        <input pInputText id="us-key" name="key" class="font-mono" required [readonly]="!d.isNew" [(ngModel)]="d.key" placeholder="app.secao.item" />
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div class="flex flex-col gap-2">
                            <label for="us-pt" class="font-medium">Português</label>
                            <textarea pTextarea id="us-pt" name="pt" rows="5" required [(ngModel)]="d.pt"></textarea>
                        </div>
                        <div class="flex flex-col gap-2">
                            <label for="us-en" class="font-medium">English</label>
                            <textarea pTextarea id="us-en" name="en" rows="5" [(ngModel)]="d.en"></textarea>
                        </div>
                    </div>
                    <small class="text-muted-color">Marcadores como %USERNAME% e quebras de linha são preservados.</small>
                </form>
            }
            <ng-template #footer>
                <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="draft.set(null)" />
                <p-button label="Salvar" icon="pi pi-check" type="submit" form="ui-string-form" />
            </ng-template>
        </p-dialog>
    `
})
export class UiStringsPage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly rows = signal<UiStringRow[]>([]);
    readonly loading = signal(true);
    readonly query = signal('');
    readonly missingOnly = signal(false);
    readonly draft = signal<Draft | null>(null);

    readonly missingCount = computed(() => this.rows().filter((r) => !r.values['en']).length);
    readonly filtered = computed(() => {
        const q = this.query().trim().toLowerCase();

        return this.rows().filter((r) => (!this.missingOnly() || !r.values['en']) && (!q || r.key.toLowerCase().includes(q) || Object.values(r.values).some((v) => String(v).toLowerCase().includes(q))));
    });

    async ngOnInit(): Promise<void> {
        await this.load();
    }

    private async load(): Promise<void> {
        try {
            this.rows.set(await this.api.get('/api/admin/ui-strings'));
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    newKey(): void {
        this.draft.set({ key: '', pt: '', en: '', isNew: true });
    }

    edit(r: UiStringRow): void {
        this.draft.set({ key: r.key, pt: r.values['pt-BR'] ?? '', en: r.values['en'] ?? '', isNew: false });
    }

    async save(): Promise<void> {
        const d = this.draft();

        if (!d || !d.key.trim() || !d.pt) return;

        try {
            await this.api.put('/api/admin/ui-strings', { key: d.key.trim(), values: { 'pt-BR': d.pt, en: d.en } });
            this.draft.set(null);
            this.notify.success('Texto salvo');
            await this.load();
        } catch (err) {
            this.notify.error(err);
        }
    }

    async remove(r: UiStringRow): Promise<void> {
        if (!(await this.notify.confirm(`Excluir o texto "${r.key}" nos dois idiomas? Se o site ainda usa essa chave, ela aparecerá crua.`, { accept: 'Excluir' }))) return;

        try {
            await this.api.delete('/api/admin/ui-strings', { query: { key: r.key } });
            this.rows.update((list) => list.filter((x) => x.key !== r.key));
            this.notify.success('Texto excluído');
        } catch (err) {
            this.notify.error(err);
        }
    }
}
