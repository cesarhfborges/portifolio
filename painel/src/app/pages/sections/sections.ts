import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { Section } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';

@Component({
    selector: 'app-sections',
    standalone: true,
    imports: [FormsModule, TableModule, ButtonModule, InputTextModule, ColorPickerModule, ToggleSwitchModule, TooltipModule],
    template: `
        <div class="card">
            <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div>
                    <div class="font-semibold text-xl">Seções da home</div>
                    <p class="text-muted-color mt-1 mb-0">Arraste pela alça para mudar a ordem. Cada seção é uma aba (estilo IDE) no site.</p>
                </div>
                @if (dirty()) {
                    <p-button label="Salvar ordem" icon="pi pi-check" (onClick)="saveOrder()" />
                }
            </div>

            <p-table [value]="sections()" dataKey="key" (onRowReorder)="dirty.set(true)" [tableStyle]="{ 'min-width': '60rem' }">
                <ng-template #header>
                    <tr>
                        <th style="width: 3rem"></th>
                        <th>Seção</th>
                        <th>Chave do arquivo</th>
                        <th>Chave do rótulo</th>
                        <th style="width: 6rem">Ícone</th>
                        <th style="width: 5rem">Cor</th>
                        <th style="width: 9rem">Linguagem</th>
                        <th style="width: 6rem">Visível</th>
                        <th style="width: 4rem"></th>
                    </tr>
                </ng-template>
                <ng-template #body let-s let-index="rowIndex">
                    <tr [pReorderableRow]="index" [class.opacity-60]="!s.visible">
                        <td><i class="pi pi-bars cursor-move text-muted-color" pReorderableRowHandle aria-label="Arrastar"></i></td>
                        <td class="font-mono">{{ s.key }}</td>
                        <td><input pInputText class="w-full" [(ngModel)]="s.fileKey" [attr.aria-label]="'Chave do arquivo de ' + s.key" /></td>
                        <td><input pInputText class="w-full" [(ngModel)]="s.labelKey" [attr.aria-label]="'Chave do rótulo de ' + s.key" /></td>
                        <td><input pInputText class="w-full" maxlength="4" [(ngModel)]="s.badge" [attr.aria-label]="'Ícone de ' + s.key" /></td>
                        <td><p-colorpicker [(ngModel)]="s.color" appendTo="body" [attr.aria-label]="'Cor de ' + s.key" /></td>
                        <td><input pInputText class="w-full" [(ngModel)]="s.language" [attr.aria-label]="'Linguagem de ' + s.key" /></td>
                        <td><p-toggleswitch [(ngModel)]="s.visible" [ariaLabel]="'Visível: ' + s.key" /></td>
                        <td><p-button icon="pi pi-save" [text]="true" [rounded]="true" pTooltip="Salvar esta seção" tooltipPosition="left" (onClick)="save(s)" [ariaLabel]="'Salvar ' + s.key" /></td>
                    </tr>
                </ng-template>
            </p-table>
            <p class="text-sm text-muted-color mt-4 mb-0">As chaves apontam para "Textos e traduções" (ex.: <code>app.files.about</code> = "sobre.md" / "about.md").</p>
        </div>
    `
})
export class SectionsPage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly sections = signal<Section[]>([]);
    readonly dirty = signal(false);

    async ngOnInit(): Promise<void> {
        try {
            this.sections.set(await this.api.get('/api/admin/sections'));
        } catch (err) {
            this.notify.error(err);
        }
    }

    async saveOrder(): Promise<void> {
        try {
            await this.api.put('/api/admin/sections/order', { ids: this.sections().map((s) => s.key) });
            this.dirty.set(false);
            this.notify.success('Ordem salva');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async save(s: Section): Promise<void> {
        try {
            const { fileKey, labelKey, badge, color, language, visible } = s;

            await this.api.put('/api/admin/sections/{key}', { fileKey, labelKey, badge, color, language, visible }, { path: { key: s.key } });
            this.notify.success(`Seção "${s.key}" salva`);
        } catch (err) {
            this.notify.error(err);
        }
    }
}
