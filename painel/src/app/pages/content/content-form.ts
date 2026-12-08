import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Api } from '@/app/core/api/api';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput, LocalizedInput, LocalizedListInput } from '@/app/core/ui/fields';
import { MediaField } from '@/app/core/media/media';
import { fromIsoDay, toIsoDay } from '@/app/core/ui/dates';
import { RESOURCES } from './configs';

/** Formulário de criação/edição gerado a partir da configuração do conteúdo. */
@Component({
    selector: 'app-content-form',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, InputTextModule, TextareaModule, SelectModule, DatePickerModule, ToggleSwitchModule, LocalizedInput, LocalizedListInput, ChipsInput, MediaField],
    template: `
        @if (config(); as cfg) {
            @if (model(); as m) {
                <form class="card" (ngSubmit)="save()" #f="ngForm">
                    <div class="flex items-center gap-3 mb-6">
                        <p-button icon="pi pi-arrow-left" [text]="true" [rounded]="true" severity="secondary" [routerLink]="['/content', cfg.key]" ariaLabel="Voltar" />
                        <div class="font-semibold text-xl">{{ isNew() ? 'Novo registro' : 'Editar' }} — {{ cfg.title }}</div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        @for (field of cfg.fields; track field.key) {
                            <div [class.md:col-span-2]="field.wide">
                                @switch (field.type) {
                                    @case ('localized') {
                                        <app-localized-input [label]="field.label" [hint]="field.hint ?? ''" [required]="!!field.required" [value]="get(field.key)" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('localizedTextarea') {
                                        <app-localized-input [label]="field.label" [hint]="field.hint ?? ''" [required]="!!field.required" [multiline]="true" [rows]="4" [value]="get(field.key)" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('localizedList') {
                                        <app-localized-list [label]="field.label" [hint]="field.hint ?? ''" [nullable]="!!field.nullable" [value]="get(field.key)" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('chips') {
                                        <app-chips [label]="field.label" [value]="get(field.key) ?? []" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('image') {
                                        <app-media-field [label]="field.label" [preset]="field.preset ?? 'free'" [hint]="field.hint ?? ''" [value]="get(field.key)" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('file') {
                                        <app-media-field [label]="field.label" kind="any" [preset]="field.preset ?? 'free'" [hint]="field.hint ?? ''" [value]="get(field.key)" (valueChange)="set(field.key, $event)" />
                                    }
                                    @case ('boolean') {
                                        <div class="flex items-center gap-3 md:pt-8">
                                            <p-toggleswitch [inputId]="'f-' + field.key" [name]="field.key" [ngModel]="!!get(field.key)" (ngModelChange)="set(field.key, $event)" />
                                            <label [for]="'f-' + field.key">{{ field.label }}</label>
                                        </div>
                                    }
                                    @default {
                                        <div class="flex flex-col gap-2">
                                            <label [for]="'f-' + field.key" class="font-medium">
                                                {{ field.label }}
                                                @if (field.required) {
                                                    <span class="text-red-500">*</span>
                                                }
                                            </label>
                                            @switch (field.type) {
                                                @case ('date') {
                                                    <p-datepicker
                                                        [inputId]="'f-' + field.key"
                                                        [name]="field.key"
                                                        [required]="!!field.required"
                                                        [ngModel]="dates()[field.key]"
                                                        (ngModelChange)="setDate(field.key, $event)"
                                                        dateFormat="dd/mm/yy"
                                                        [showIcon]="true"
                                                        [showButtonBar]="true"
                                                        [fluid]="true"
                                                        appendTo="body"
                                                    />
                                                }
                                                @case ('select') {
                                                    <p-select
                                                        [inputId]="'f-' + field.key"
                                                        [name]="field.key"
                                                        [options]="field.options ?? []"
                                                        optionLabel="label"
                                                        optionValue="value"
                                                        [ngModel]="get(field.key)"
                                                        (ngModelChange)="set(field.key, $event)"
                                                        [fluid]="true"
                                                        [filter]="(field.options?.length ?? 0) > 8"
                                                        appendTo="body"
                                                    />
                                                }
                                                @case ('textarea') {
                                                    <textarea pTextarea [id]="'f-' + field.key" [name]="field.key" rows="4" [required]="!!field.required" [ngModel]="get(field.key) ?? ''" (ngModelChange)="set(field.key, $event)"></textarea>
                                                }
                                                @default {
                                                    <input
                                                        pInputText
                                                        [id]="'f-' + field.key"
                                                        [name]="field.key"
                                                        [type]="field.type === 'url' ? 'url' : 'text'"
                                                        [required]="!!field.required"
                                                        [ngModel]="get(field.key) ?? ''"
                                                        (ngModelChange)="set(field.key, $event)"
                                                    />
                                                }
                                            }
                                            @if (field.hint) {
                                                <small class="text-muted-color">{{ field.hint }}</small>
                                            }
                                        </div>
                                    }
                                }
                            </div>
                        }
                    </div>

                    <div class="flex justify-end gap-2 mt-8">
                        <p-button label="Cancelar" severity="secondary" [text]="true" [routerLink]="['/content', cfg.key]" />
                        <p-button type="submit" label="Salvar" icon="pi pi-check" [loading]="saving()" [disabled]="!!f.invalid" />
                    </div>
                </form>
            } @else {
                <div class="card"><i class="pi pi-spin pi-spinner mr-2"></i>Carregando…</div>
            }
        } @else {
            <div class="card">Conteúdo desconhecido.</div>
        }
    `
})
export class ContentForm {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    private readonly router = inject(Router);

    readonly resource = input.required<string>();
    readonly id = input.required<string>();
    readonly config = computed(() => RESOURCES[this.resource()]);
    readonly isNew = computed(() => this.id() === 'new');
    readonly model = signal<Record<string, unknown> | null>(null);
    readonly saving = signal(false);

    constructor() {
        effect(() => {
            const cfg = this.config();
            const id = this.id();

            if (cfg) untracked(() => void this.load(id));
        });
    }

    private async load(id: string): Promise<void> {
        const cfg = this.config()!;

        if (id === 'new') {
            this.model.set(cfg.empty());

            return;
        }

        try {
            this.model.set(await this.api.raw<Record<string, unknown>>('get', `${cfg.path}/${id}`));
        } catch (err) {
            this.notify.error(err);
        }
    }

    set(key: string, value: unknown): void {
        this.model.update((m) => ({ ...m, [key]: value }));
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    get(key: string): any {
        return this.model()?.[key];
    }

    /** Datas convertidas uma vez por mudança do registro (Date estável para o datepicker). */
    readonly dates = computed(() => {
        const m = this.model();
        const out: Record<string, Date | null> = {};

        for (const f of this.config()?.fields ?? []) if (f.type === 'date') out[f.key] = fromIsoDay(m?.[f.key] as string | null);

        return out;
    });

    setDate(key: string, value: Date | null): void {
        this.set(key, toIsoDay(value));
    }

    private payload(): Record<string, unknown> {
        const m = this.model()!;
        const out: Record<string, unknown> = {};

        for (const f of this.config()!.fields) {
            let v = m[f.key];

            if (typeof v === 'string') v = v.trim();
            if (f.nullable && (v === '' || v === undefined)) v = null;

            if (f.type === 'localizedTextarea' || f.type === 'localized') {
                const loc = v as { 'pt-BR'?: string } | null;

                if (f.nullable && loc && !loc['pt-BR']?.trim()) v = null;
            }

            if (f.type === 'localizedList') {
                const list = v as { 'pt-BR'?: string[] } | null;

                if (f.nullable && list && !list['pt-BR']?.length) v = null;
                else if (!list) v = { 'pt-BR': [], en: [] };
            }

            out[f.key] = v;
        }

        return { ...out, ...(this.config()!.fixed ?? {}) };
    }

    async save(): Promise<void> {
        const cfg = this.config()!;

        this.saving.set(true);

        try {
            if (this.isNew()) await this.api.raw('post', cfg.path, this.payload());
            else await this.api.raw('put', `${cfg.path}/${this.id()}`, this.payload());
            this.notify.success('Salvo');
            await this.router.navigate(['/content', cfg.key]);
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.saving.set(false);
        }
    }
}
