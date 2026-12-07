import {ChangeDetectionStrategy, Component, computed, inject, input, signal, effect, untracked} from '@angular/core';
import {RouterLink} from '@angular/router';
import {AdminApi, errorMessage} from '../../core/api';
import {ToastService} from '../../ui/toast';
import {ConfirmService} from '../../ui/confirm';
import {RESOURCES} from './configs';

type Row = Record<string, unknown> & {id: string; visible?: boolean};

/** Lista de qualquer conteúdo ordenável: reordenar (arrastar ou setas), ocultar, editar e excluir. */
@Component({
  selector: 'app-resource-list',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './resource-list.html',
})
export class ResourceListComponent {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  /** parâmetro de rota (withComponentInputBinding) */
  readonly resource = input.required<string>();
  readonly config = computed(() => RESOURCES[this.resource()]);
  readonly rows = signal<Row[]>([]);
  readonly loading = signal(true);
  readonly dirtyOrder = signal(false);
  private dragIndex: number | null = null;

  constructor() {
    effect(() => {
      const cfg = this.config();
      if (cfg) untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.rows.set(await this.api.get<Row[]>(this.config()!.path));
      this.dirtyOrder.set(false);
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  move(from: number, to: number): void {
    if (to < 0 || to >= this.rows().length || from === to) return;
    const list = [...this.rows()];
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item!);
    this.rows.set(list);
    this.dirtyOrder.set(true);
  }

  dragStart(index: number): void {
    this.dragIndex = index;
  }

  dragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    if (this.dragIndex === null || this.dragIndex === index) return;
    this.move(this.dragIndex, index);
    this.dragIndex = index;
  }

  dragEnd(): void {
    this.dragIndex = null;
  }

  async saveOrder(): Promise<void> {
    try {
      await this.api.put(`${this.config()!.path}/order`, {ids: this.rows().map(r => r.id)});
      this.dirtyOrder.set(false);
      this.toast.success('Ordem salva');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async toggleVisible(row: Row): Promise<void> {
    try {
      const updated = await this.api.put<Row>(`${this.config()!.path}/${row.id}`, {visible: !row.visible});
      this.rows.update(list => list.map(r => (r.id === row.id ? {...r, visible: updated.visible} : r)));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async remove(row: Row, label: string): Promise<void> {
    const cfg = this.config()!;
    if (!(await this.confirm.ask(`Excluir ${cfg.singular} "${label}"? Esta ação não pode ser desfeita.`,
      {title: 'Excluir', confirmLabel: 'Excluir'}))) return;
    try {
      await this.api.delete(`${cfg.path}/${row.id}`);
      this.rows.update(list => list.filter(r => r.id !== row.id));
      this.toast.success('Excluído');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  thumb(url: string | null): string | null {
    if (!url) return null;
    return url.startsWith('assets/') ? `/${url}` : url;
  }
}
