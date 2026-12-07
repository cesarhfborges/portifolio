import {ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Router, RouterLink} from '@angular/router';
import {AdminApi, errorMessage} from '../../core/api';
import {ToastService} from '../../ui/toast';
import {ChipsInputComponent, LocalizedInputComponent, LocalizedListComponent} from '../../ui/fields';
import {MediaFieldComponent} from '../../ui/media';
import {RESOURCES} from './configs';

/** Formulário de criação/edição gerado a partir da configuração do conteúdo. */
@Component({
  selector: 'app-resource-form',
  imports: [FormsModule, RouterLink, LocalizedInputComponent, LocalizedListComponent, ChipsInputComponent,
    MediaFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './resource-form.html',
})
export class ResourceFormComponent {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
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
      this.model.set(await this.api.get<Record<string, unknown>>(`${cfg.path}/${id}`));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  /** atualiza um campo (cria novo objeto para o OnPush perceber) */
  set(key: string, value: unknown): void {
    this.model.update(m => ({...m, [key]: value}));
  }

  get(key: string): any {
    return this.model()?.[key];
  }

  private payload(): Record<string, unknown> {
    const m = this.model()!;
    const out: Record<string, unknown> = {};
    for (const f of this.config()!.fields) {
      let v = m[f.key];
      if (typeof v === 'string') v = v.trim();
      if (f.nullable && (v === '' || v === undefined)) v = null;
      if (f.type === 'localizedTextarea' || f.type === 'localized') {
        const loc = v as {'pt-BR'?: string} | null;
        if (f.nullable && loc && !loc['pt-BR']?.trim()) v = null;
      }
      if (f.type === 'localizedList') {
        const list = v as {'pt-BR'?: string[]} | null;
        if (f.nullable && list && !list['pt-BR']?.length) v = null;
        else if (!list) v = {'pt-BR': [], en: []};
      }
      out[f.key] = v;
    }
    return out;
  }

  async save(): Promise<void> {
    const cfg = this.config()!;
    this.saving.set(true);
    try {
      if (this.isNew()) await this.api.post(cfg.path, this.payload());
      else await this.api.put(`${cfg.path}/${this.id()}`, this.payload());
      this.toast.success('Salvo');
      await this.router.navigate(['/admin/content', cfg.key]);
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
