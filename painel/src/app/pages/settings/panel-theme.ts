import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ThemeService } from '@/app/layout/service/theme.service';

const COLOR_LABELS: Record<string, string> = {
    noir: 'Noir',
    emerald: 'Esmeralda',
    green: 'Verde',
    lime: 'Lima',
    orange: 'Laranja',
    amber: 'Âmbar',
    yellow: 'Amarelo',
    teal: 'Verde-azulado',
    cyan: 'Ciano',
    sky: 'Céu',
    blue: 'Azul',
    indigo: 'Índigo',
    violet: 'Violeta',
    purple: 'Roxo',
    fuchsia: 'Fúcsia',
    pink: 'Rosa',
    rose: 'Rosé',
    slate: 'Ardósia',
    gray: 'Cinza',
    zinc: 'Zinco',
    neutral: 'Neutro',
    stone: 'Pedra',
    soho: 'Soho',
    viva: 'Viva',
    ocean: 'Oceano'
};

/** Tema do painel: modo claro/escuro, cores, estilo e menu. Salvo só neste navegador. */
@Component({
    selector: 'app-panel-theme-settings',
    standalone: true,
    imports: [FormsModule, SelectButtonModule],
    template: `
        <div class="card mb-0! flex flex-col gap-6">
            <div>
                <div class="font-semibold text-xl">Tema do painel</div>
                <small class="text-muted-color">Vale só para este navegador e aplica na hora, sem precisar salvar.</small>
            </div>

            <section class="flex flex-col gap-3" aria-labelledby="pt-mode">
                <span id="pt-mode" class="font-medium">Modo</span>
                <div class="grid grid-cols-2 gap-4" role="radiogroup" aria-labelledby="pt-mode">
                    @for (m of modes(); track m.dark) {
                        <button
                            type="button"
                            role="radio"
                            [attr.aria-checked]="theme.isDark() === m.dark"
                            (click)="theme.setDark(m.dark)"
                            class="group relative flex flex-col gap-2 p-2 rounded-xl border-2 text-left cursor-pointer transition-colors bg-transparent"
                            [class.border-primary]="theme.isDark() === m.dark"
                            [class.border-surface]="theme.isDark() !== m.dark"
                        >
                            <div class="flex h-24 overflow-hidden rounded-lg border" [style.background]="m.ground" [style.border-color]="m.line">
                                <div class="w-1/4 flex flex-col gap-1.5 p-2" [style.background]="m.card" [style.border-right]="'1px solid ' + m.line">
                                    <span class="h-1.5 rounded-full w-3/4" [style.background]="accent()"></span>
                                    <span class="h-1.5 rounded-full" [style.background]="m.line"></span>
                                    <span class="h-1.5 rounded-full w-5/6" [style.background]="m.line"></span>
                                    <span class="h-1.5 rounded-full w-2/3" [style.background]="m.line"></span>
                                </div>
                                <div class="flex-1 flex flex-col gap-2 p-2">
                                    <div class="h-3 rounded" [style.background]="m.card"></div>
                                    <div class="flex-1 rounded p-1.5 flex flex-col gap-1" [style.background]="m.card">
                                        <span class="h-1.5 w-1/2 rounded-full" [style.background]="m.text"></span>
                                        <span class="h-1.5 w-3/4 rounded-full" [style.background]="m.line"></span>
                                        <span class="mt-auto h-3 w-8 self-end rounded" [style.background]="accent()"></span>
                                    </div>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 px-1">
                                <i class="pi" [class.pi-sun]="!m.dark" [class.pi-moon]="m.dark"></i>
                                <span class="font-medium">{{ m.label }}</span>
                                @if (theme.isDark() === m.dark) {
                                    <i class="pi pi-check-circle text-primary ml-auto"></i>
                                }
                            </div>
                        </button>
                    }
                </div>
            </section>

            <section class="flex flex-col gap-3">
                <div class="flex items-baseline justify-between gap-2">
                    <span class="font-medium">Cor principal</span>
                    <span class="text-sm text-muted-color">{{ label(theme.primary()) }}</span>
                </div>
                <div class="flex flex-wrap gap-3" role="radiogroup" aria-label="Cor principal">
                    @for (c of theme.primaryColors(); track c.name) {
                        <button
                            type="button"
                            role="radio"
                            [attr.aria-checked]="c.name === theme.primary()"
                            [attr.aria-label]="label(c.name)"
                            [title]="label(c.name)"
                            (click)="theme.setPrimary(c.name)"
                            class="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer border-0 shadow-sm transition-transform hover:scale-110 outline-offset-2"
                            [class.outline-2]="c.name === theme.primary()"
                            [class.outline]="c.name === theme.primary()"
                            [class.outline-primary]="c.name === theme.primary()"
                            [style.background]="c.name === 'noir' ? 'var(--text-color)' : c.palette[500]"
                        >
                            @if (c.name === theme.primary()) {
                                <i class="pi pi-check text-sm font-bold" [style.color]="c.name === 'noir' ? 'var(--surface-ground)' : '#fff'"></i>
                            }
                        </button>
                    }
                </div>
            </section>

            <section class="flex flex-col gap-3">
                <div class="flex items-baseline justify-between gap-2">
                    <span class="font-medium">Tons de fundo</span>
                    <span class="text-sm text-muted-color">{{ label(theme.surface()) }}</span>
                </div>
                <div class="grid grid-cols-4 sm:grid-cols-8 gap-3" role="radiogroup" aria-label="Tons de fundo">
                    @for (s of theme.surfaces; track s.name) {
                        <button
                            type="button"
                            role="radio"
                            [attr.aria-checked]="s.name === theme.surface()"
                            [attr.aria-label]="label(s.name)"
                            [title]="label(s.name)"
                            (click)="theme.setSurface(s.name)"
                            class="relative h-10 rounded-lg overflow-hidden flex cursor-pointer border border-surface p-0 transition-transform hover:scale-105 outline-offset-2"
                            [class.outline-2]="s.name === theme.surface()"
                            [class.outline]="s.name === theme.surface()"
                            [class.outline-primary]="s.name === theme.surface()"
                        >
                            <span class="flex-1" [style.background]="s.palette[100]"></span>
                            <span class="flex-1" [style.background]="s.palette[400]"></span>
                            <span class="flex-1" [style.background]="s.palette[700]"></span>
                            <span class="flex-1" [style.background]="s.palette[900]"></span>
                            @if (s.name === theme.surface()) {
                                <span class="absolute inset-0 flex items-center justify-center">
                                    <i class="pi pi-check text-xs rounded-full p-1 bg-primary text-primary-contrast"></i>
                                </span>
                            }
                        </button>
                    }
                </div>
            </section>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div class="flex flex-col gap-2">
                    <span class="font-medium">Estilo dos componentes</span>
                    <p-selectbutton [options]="theme.presets" [ngModel]="theme.preset()" (ngModelChange)="theme.setPreset($event)" [allowEmpty]="false" ariaLabel="Estilo dos componentes" />
                </div>
                <div class="flex flex-col gap-2">
                    <span class="font-medium">Menu lateral</span>
                    <p-selectbutton [options]="menuModes" optionLabel="label" optionValue="value" [ngModel]="theme.menuMode()" (ngModelChange)="theme.setMenuMode($event)" [allowEmpty]="false" ariaLabel="Menu lateral" />
                </div>
            </div>
        </div>
    `
})
export class PanelThemeSettings {
    readonly theme = inject(ThemeService);

    readonly menuModes = [
        { label: 'Fixo', value: 'static' },
        { label: 'Sobreposto', value: 'overlay' }
    ];

    /** Cor de destaque nas prévias (segue a cor principal escolhida). */
    readonly accent = computed(() => {
        const c = this.theme.primaryColors().find((p) => p.name === this.theme.primary());

        return c?.name === 'noir' || !c ? this.theme.surfacePalette()[500] : c.palette[500];
    });

    /** Prévias do claro e do escuro com os tons de fundo atuais. */
    readonly modes = computed(() => {
        const p = this.theme.surfacePalette();

        return [
            { dark: false, label: 'Claro', ground: p[50], card: p[0], line: p[200], text: p[400] },
            { dark: true, label: 'Escuro', ground: p[950], card: p[900], line: p[700], text: p[500] }
        ];
    });

    label(name: string | null | undefined): string {
        return name ? (COLOR_LABELS[name] ?? name) : '';
    }
}
