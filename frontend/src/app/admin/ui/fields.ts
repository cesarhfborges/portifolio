import {ChangeDetectionStrategy, Component, input, model} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Localized, LocalizedList} from '../core/models';

let uid = 0;

/** Texto em pt-BR (obrigatório) e en (opcional — vazio usa o pt-BR no site). */
@Component({
  selector: 'app-localized-input',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset>
      <legend class="adm-label">{{ label() }}</legend>
      <div class="grid gap-2 md:grid-cols-2">
        @for (lang of langs; track lang.code) {
          @if (multiline()) {
            <label class="block">
              <span class="mb-0.5 block text-[11px] text-slate-500">{{ lang.name }}</span>
              <textarea class="adm-input min-h-24" [ngModelOptions]="{standalone: true}"
                        [ngModel]="value()?.[lang.code] ?? ''" (ngModelChange)="set(lang.code, $event)"
                        [required]="lang.code === 'pt-BR' && required()" [name]="id + lang.code"></textarea>
            </label>
          } @else {
            <label class="block">
              <span class="mb-0.5 block text-[11px] text-slate-500">{{ lang.name }}</span>
              <input class="adm-input" [ngModelOptions]="{standalone: true}" [ngModel]="value()?.[lang.code] ?? ''"
                     (ngModelChange)="set(lang.code, $event)" [required]="lang.code === 'pt-BR' && required()"
                     [name]="id + lang.code" />
            </label>
          }
        }
      </div>
    </fieldset>
  `,
})
export class LocalizedInputComponent {
  readonly label = input.required<string>();
  readonly multiline = input(false);
  readonly required = input(true);
  readonly value = model<Localized | null>(null);
  readonly id = `loc${++uid}`;
  readonly langs = [{code: 'pt-BR', name: 'Português'}, {code: 'en', name: 'English (vazio = usa o português)'}] as
    const;

  set(code: 'pt-BR' | 'en', text: string): void {
    const current = this.value() ?? {'pt-BR': ''};
    this.value.set({...current, [code]: text});
  }
}

/** Lista de itens por idioma (um por linha). */
@Component({
  selector: 'app-localized-list',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset>
      <legend class="adm-label">{{ label() }}</legend>
      <div class="grid gap-2 md:grid-cols-2">
        @for (lang of langs; track lang.code) {
          <label class="block">
            <span class="mb-0.5 block text-[11px] text-slate-500">{{ lang.name }} — um item por linha</span>
            <textarea class="adm-input min-h-28 font-mono text-xs" [ngModelOptions]="{standalone: true}"
              [ngModel]="text(lang.code)"
                      (ngModelChange)="set(lang.code, $event)" [name]="id + lang.code"></textarea>
          </label>
        }
      </div>
    </fieldset>
  `,
})
export class LocalizedListComponent {
  readonly label = input.required<string>();
  readonly value = model<LocalizedList | null>(null);
  readonly id = `locl${++uid}`;
  readonly langs = [{code: 'pt-BR', name: 'Português'}, {code: 'en', name: 'English'}] as const;

  text(code: 'pt-BR' | 'en'): string {
    return (this.value()?.[code] ?? []).join('\n');
  }

  set(code: 'pt-BR' | 'en', text: string): void {
    const items = text.split('\n').map(l => l.trim()).filter(Boolean);
    const current = this.value() ?? {'pt-BR': []};
    this.value.set({...current, [code]: items});
  }
}

/** Lista de etiquetas: Enter ou vírgula adiciona. */
@Component({
  selector: 'app-chips-input',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="block">
      <span class="adm-label">{{ label() }}</span>
      <div class="adm-input flex flex-wrap items-center gap-1.5">
        @for (item of value(); track $index) {
          <span class="inline-flex items-center gap-1 rounded bg-[#1d2a52] px-2 py-0.5 text-xs">
            {{ item }}
            <button type="button" class="text-slate-400 hover:text-white" [attr.aria-label]="'Remover ' + item"
                    (click)="remove($index)">✕</button>
          </span>
        }
        <input class="min-w-24 flex-1 bg-transparent text-sm outline-none" [placeholder]="placeholder()"
               [ngModelOptions]="{standalone: true}" [(ngModel)]="draft" [name]="id" (keydown.enter)="add($event)"
                 (keydown.comma)="add($event)"
               (blur)="add()" />
      </div>
    </label>
  `,
})
export class ChipsInputComponent {
  readonly label = input.required<string>();
  readonly placeholder = input('Digite e tecle Enter');
  readonly value = model<string[]>([]);
  readonly id = `chips${++uid}`;
  draft = '';

  add(event?: Event): void {
    event?.preventDefault();
    const items = this.draft.split(',').map(s => s.trim()).filter(Boolean);
    if (items.length) this.value.set([...(this.value() ?? []), ...items.filter(i => !this.value()?.includes(i))]);
    this.draft = '';
  }

  remove(index: number): void {
    this.value.set(this.value().filter((_, i) => i !== index));
  }
}
