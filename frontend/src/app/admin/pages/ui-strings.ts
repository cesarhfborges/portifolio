import {ChangeDetectionStrategy, Component, computed, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {UiStringRow} from '../core/models';
import {ToastService} from '../ui/toast';
import {ConfirmService} from '../ui/confirm';

interface Draft {
  key: string;
  pt: string;
  en: string;
  isNew: boolean;
}

@Component({
  selector: 'app-admin-ui-strings',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-white">Textos e traduções</h1>
        <p class="text-sm text-slate-400">Todos os textos fixos do site, em português e inglês.</p>
      </div>
      <button type="button" class="adm-btn adm-btn-primary" (click)="newKey()">+ Novo texto</button>
    </div>
    <div class="mb-4 flex flex-wrap gap-3">
      <input class="adm-input max-w-sm" placeholder="Buscar por chave ou texto…" aria-label="Buscar"
             [ngModel]="query()" (ngModelChange)="query.set($event)" name="q" />
      <label class="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" class="accent-pink-500" [ngModel]="missingOnly()"
          (ngModelChange)="missingOnly.set($event)"
               name="missing" />
        Só sem tradução em inglês ({{ missingCount() }})
      </label>
    </div>

    @if (draft(); as d) {
      <form class="adm-card mb-4 grid gap-3 border-pink-500/60" (ngSubmit)="save()">
        <label class="block"><span class="adm-label">Chave</span>
          <input class="adm-input font-mono" name="key" required [readonly]="!d.isNew" [(ngModel)]="d.key"
                 placeholder="app.secao.item" /></label>
        <div class="grid gap-3 md:grid-cols-2">
          <label class="block"><span class="adm-label">Português</span>
            <textarea class="adm-input min-h-24" name="pt" required [(ngModel)]="d.pt"></textarea></label>
          <label class="block"><span class="adm-label">English</span>
            <textarea class="adm-input min-h-24" name="en" [(ngModel)]="d.en"></textarea></label>
        </div>
        <p class="text-xs text-slate-500">Marcadores como %USERNAME% e quebras de linha são preservados.</p>
        <div class="flex justify-end gap-2">
          <button type="button" class="adm-btn" (click)="draft.set(null)">Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary">Salvar</button>
        </div>
      </form>
    }

    <div class="adm-card overflow-x-auto p-0">
      <table class="adm-table">
        <thead><tr><th>Chave</th><th>Português</th><th>English</th><th class="w-32"></th></tr></thead>
        <tbody>
          @for (r of filtered(); track r.key) {
            <tr class="hover:bg-[#16203f]/50">
              <td class="font-mono text-xs text-pink-300">{{ r.key }}</td>
              <td class="max-w-xs"><span class="line-clamp-2">{{ r.values['pt-BR'] }}</span></td>
              <td class="max-w-xs">
                @if (r.values['en']) {
                  <span class="line-clamp-2">{{ r.values['en'] }}</span>
                } @else {
                  <span class="text-xs text-amber-400">sem tradução</span>
                }
              </td>
              <td class="text-right whitespace-nowrap">
                <button type="button" class="adm-btn adm-btn-sm" (click)="edit(r)">Editar</button>
                <button type="button" class="adm-btn adm-btn-sm adm-btn-danger ml-1" (click)="remove(r)"
                        aria-label="Excluir">✕</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="py-8 text-center text-slate-400">Nenhum texto encontrado.</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class UiStringsComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  readonly rows = signal<UiStringRow[]>([]);
  readonly query = signal('');
  readonly missingOnly = signal(false);
  readonly draft = signal<Draft | null>(null);

  readonly missingCount = computed(() => this.rows().filter(r => !r.values['en']).length);
  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.rows().filter(r =>
      (!this.missingOnly() || !r.values['en']) &&
      (!q || r.key.toLowerCase().includes(q) || Object.values(r.values).some(v => v.toLowerCase().includes(q))));
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.rows.set(await this.api.get<UiStringRow[]>('/admin/ui-strings'));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  newKey(): void {
    this.draft.set({key: '', pt: '', en: '', isNew: true});
  }

  edit(r: UiStringRow): void {
    this.draft.set({key: r.key, pt: r.values['pt-BR'] ?? '', en: r.values['en'] ?? '', isNew: false});
    window.scrollTo({top: 0, behavior: 'smooth'});
  }

  async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    try {
      await this.api.put('/admin/ui-strings', {key: d.key.trim(), values: {'pt-BR': d.pt, en: d.en}});
      this.draft.set(null);
      this.toast.success('Texto salvo');
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async remove(r: UiStringRow): Promise<void> {
    if (!(await this.confirm.ask(`Excluir o texto "${r.key}" nos dois idiomas? Se o site ainda usa essa chave, ` +
      'ela aparecerá crua.', {confirmLabel: 'Excluir'}))) return;
    try {
      await this.api.delete('/admin/ui-strings', {key: r.key});
      this.rows.update(list => list.filter(x => x.key !== r.key));
      this.toast.success('Texto excluído');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
