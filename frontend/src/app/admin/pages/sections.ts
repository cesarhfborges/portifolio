import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {Section} from '../core/models';
import {ToastService} from '../ui/toast';

@Component({
  selector: 'app-admin-sections',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-white">Seções</h1>
        <p class="text-sm text-slate-400">Ordem, visibilidade e aparência das abas (estilo IDE) de cada seção do
          site.</p>
      </div>
      @if (dirty()) {
        <button type="button" class="adm-btn adm-btn-primary" (click)="saveOrder()">Salvar ordem</button>
      }
    </div>
    <div class="space-y-3">
      @for (s of sections(); track s.key; let i = $index; let last = $last) {
        <div class="adm-card grid items-end gap-3 p-4 md:grid-cols-[auto_8rem_1fr_1fr_5rem_6rem_9rem_auto]"
             [class.opacity-60]="!s.visible">
          <div class="flex gap-1">
            <button type="button" class="adm-btn adm-btn-sm" [disabled]="i === 0" (click)="move(i, -1)"
                    aria-label="Subir">↑</button>
            <button type="button" class="adm-btn adm-btn-sm" [disabled]="last" (click)="move(i, 1)"
                    aria-label="Descer">↓</button>
          </div>
          <div>
            <span class="adm-label">Seção</span>
            <span class="font-mono text-sm text-white">{{ s.key }}</span>
          </div>
          <label class="block"><span class="adm-label">Chave do arquivo</span>
            <input class="adm-input" [name]="'file' + s.key" [(ngModel)]="s.fileKey" /></label>
          <label class="block"><span class="adm-label">Chave do rótulo</span>
            <input class="adm-input" [name]="'label' + s.key" [(ngModel)]="s.labelKey" /></label>
          <label class="block"><span class="adm-label">Ícone</span>
            <input class="adm-input" maxlength="4" [name]="'badge' + s.key" [(ngModel)]="s.badge" /></label>
          <label class="block"><span class="adm-label">Cor</span>
            <input type="color" class="h-9 w-full cursor-pointer rounded border border-[#25366f] bg-transparent"
                   [name]="'color' + s.key" [(ngModel)]="s.color" /></label>
          <label class="block"><span class="adm-label">Linguagem</span>
            <input class="adm-input" [name]="'lang' + s.key" [(ngModel)]="s.language" /></label>
          <div class="flex items-center gap-2">
            <label class="flex items-center gap-1 text-xs">
              <input type="checkbox" class="accent-pink-500" [name]="'vis' + s.key" [(ngModel)]="s.visible" /> visível
            </label>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" (click)="save(s)">Salvar</button>
          </div>
        </div>
      }
    </div>
    <p class="mt-4 text-xs text-slate-500">
      As chaves apontam para os textos em "Textos e traduções" (ex.: app.files.about = "sobre.md" / "about.md").
    </p>
  `,
})
export class SectionsComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly sections = signal<Section[]>([]);
  readonly dirty = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      this.sections.set(await this.api.get<Section[]>('/admin/sections'));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  move(i: number, delta: number): void {
    const list = [...this.sections()];
    [list[i], list[i + delta]] = [list[i + delta]!, list[i]!];
    this.sections.set(list);
    this.dirty.set(true);
  }

  async saveOrder(): Promise<void> {
    try {
      await this.api.put('/admin/sections/order', {ids: this.sections().map(s => s.key)});
      this.dirty.set(false);
      this.toast.success('Ordem salva');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async save(s: Section): Promise<void> {
    try {
      const {fileKey, labelKey, badge, color, language, visible} = s;
      await this.api.put(`/admin/sections/${s.key}`, {fileKey, labelKey, badge, color, language, visible});
      this.toast.success(`Seção "${s.key}" salva`);
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
