import { Component, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoCompleteModule } from 'primeng/autocomplete';
import { InputGroupModule } from 'primeng/inputgroup';
import { InputGroupAddonModule } from 'primeng/inputgroupaddon';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import type { Localized, LocalizedList } from '../api/types';

let uid = 0;

/** Texto em pt-BR (obrigatório) e en (opcional), lado a lado. */
@Component({
    selector: 'app-localized-input',
    standalone: true,
    imports: [FormsModule, InputGroupModule, InputGroupAddonModule, InputTextModule, TextareaModule],
    template: `
        <div class="flex flex-col gap-2">
            <label class="font-medium" [for]="id + '-pt'"
                >{{ label() }}
                @if (required()) {
                    <span class="text-red-500"> *</span>
                }
            </label>
            @for (lang of langs; track lang.key) {
                @if (multiline()) {
                    <div class="flex gap-2 items-start">
                        <span class="text-xs font-semibold text-muted-color w-8 pt-2">{{ lang.tag }}</span>
                        <textarea
                            pTextarea
                            class="w-full"
                            [rows]="rows()"
                            [id]="id + '-' + lang.short"
                            [ngModel]="value()?.[lang.key] ?? ''"
                            (ngModelChange)="set(lang.key, $event)"
                            [ngModelOptions]="{ standalone: true }"
                            [attr.aria-label]="label() + ' (' + lang.tag + ')'"
                            [autoResize]="true"
                        ></textarea>
                    </div>
                } @else {
                    <p-inputgroup>
                        <p-inputgroup-addon class="text-xs font-semibold w-12">{{ lang.tag }}</p-inputgroup-addon>
                        <input pInputText [id]="id + '-' + lang.short" [ngModel]="value()?.[lang.key] ?? ''" (ngModelChange)="set(lang.key, $event)" [ngModelOptions]="{ standalone: true }" [attr.aria-label]="label() + ' (' + lang.tag + ')'" />
                    </p-inputgroup>
                }
            }
            @if (hint()) {
                <small class="text-muted-color">{{ hint() }}</small>
            }
        </div>
    `
})
export class LocalizedInput {
    readonly label = input.required<string>();
    readonly hint = input('');
    readonly required = input(false);
    readonly multiline = input(false);
    readonly rows = input(3);
    /** null quando o campo é opcional e está vazio */
    readonly value = model<Localized | null>(null);
    readonly id = `loc-${++uid}`;
    readonly langs = [
        { key: 'pt-BR' as const, short: 'pt', tag: 'PT' },
        { key: 'en' as const, short: 'en', tag: 'EN' }
    ];

    set(lang: 'pt-BR' | 'en', text: string): void {
        const next: Localized = { 'pt-BR': '', ...(this.value() ?? {}), [lang]: text };

        this.value.set(this.required() || next['pt-BR'] || next.en ? next : null);
    }
}

/** Lista de textos (um por linha) em pt-BR e en. */
@Component({
    selector: 'app-localized-list',
    standalone: true,
    imports: [FormsModule, TextareaModule],
    template: `
        <div class="flex flex-col gap-2">
            <label class="font-medium" [for]="id + '-pt'">{{ label() }}</label>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                @for (lang of langs; track lang.key) {
                    <div class="flex flex-col gap-1">
                        <span class="text-xs font-semibold text-muted-color">{{ lang.tag }} — um item por linha</span>
                        <textarea
                            pTextarea
                            rows="5"
                            [id]="id + '-' + lang.short"
                            [ngModel]="text(lang.key)"
                            (ngModelChange)="set(lang.key, $event)"
                            [ngModelOptions]="{ standalone: true }"
                            [attr.aria-label]="label() + ' (' + lang.tag + ')'"
                        ></textarea>
                    </div>
                }
            </div>
            @if (hint()) {
                <small class="text-muted-color">{{ hint() }}</small>
            }
        </div>
    `
})
export class LocalizedListInput {
    readonly label = input.required<string>();
    readonly hint = input('');
    /** permite null quando as duas listas ficam vazias */
    readonly nullable = input(false);
    readonly value = model<LocalizedList | null>(null);
    readonly id = `lst-${++uid}`;
    readonly langs = [
        { key: 'pt-BR' as const, short: 'pt', tag: 'PT' },
        { key: 'en' as const, short: 'en', tag: 'EN' }
    ];

    text(lang: 'pt-BR' | 'en'): string {
        return (this.value()?.[lang] ?? []).join('\n');
    }

    set(lang: 'pt-BR' | 'en', text: string): void {
        const items = text
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
        const next: LocalizedList = { 'pt-BR': [], en: [], ...(this.value() ?? {}), [lang]: items };

        this.value.set(this.nullable() && !next['pt-BR'].length && !next.en?.length ? null : next);
    }
}

/** Lista de etiquetas: Enter, vírgula ou sair do campo adiciona. */
@Component({
    selector: 'app-chips',
    standalone: true,
    imports: [FormsModule, AutoCompleteModule],
    template: `
        <div class="flex flex-col gap-2">
            <label class="font-medium" [for]="id">{{ label() }}</label>
            <p-autocomplete
                [inputId]="id"
                [ngModel]="value()"
                (ngModelChange)="value.set($event ?? [])"
                [ngModelOptions]="{ standalone: true }"
                [multiple]="true"
                [typeahead]="false"
                [addOnBlur]="true"
                separator=","
                [fluid]="true"
                [placeholder]="placeholder()"
            />
            @if (hint()) {
                <small class="text-muted-color">{{ hint() }}</small>
            }
        </div>
    `
})
export class ChipsInput {
    readonly label = input.required<string>();
    readonly hint = input('Enter ou vírgula para adicionar');
    readonly placeholder = input('');
    readonly value = model<string[]>([]);
    readonly id = `chips-${++uid}`;
}
