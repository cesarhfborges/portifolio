import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {MediaItem} from '../core/models';
import {ToastService} from '../ui/toast';
import {ConfirmService} from '../ui/confirm';
import {ACCEPT, MediaService} from '../ui/media';

@Component({
  selector: 'app-admin-media',
  imports: [DatePipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-white">Mídia</h1>
        <p class="text-sm text-slate-400">
          Imagens passam pelo recorte antes do envio (PNG/WebP mantêm a transparência). Arquivos idênticos não duplicam.
        </p>
      </div>
      <label class="adm-btn adm-btn-primary cursor-pointer">
        {{ uploading() ? 'Enviando…' : 'Enviar arquivo' }}
        <input type="file" class="sr-only" [accept]="accept" (change)="upload($event)" [disabled]="uploading()" />
      </label>
    </div>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      @for (m of items(); track m.id) {
        <div class="adm-card flex flex-col gap-3 p-3">
          <a [href]="m.url" target="_blank" rel="noopener"
             class="adm-checker flex h-40 items-center justify-center overflow-hidden rounded-md">
            @if (m.mime.startsWith('image/')) {
              <img [src]="m.url" [alt]="m.alt ?? m.originalName" class="max-h-full max-w-full" loading="lazy" />
            } @else {
              <span class="text-sm text-slate-200">PDF ↗</span>
            }
          </a>
          <div class="text-xs text-slate-400">
            <p class="truncate text-sm text-slate-200" [title]="m.originalName">{{ m.originalName }}</p>
            <p>{{ m.mime }} · {{ kb(m.size) }}@if (m.width) { · {{ m.width }}×{{ m.height }} }</p>
            <p>{{ m.createdAt | date: 'dd/MM/yyyy HH:mm' }}</p>
            @if (m.usedIn.length) {
              <p class="mt-1 text-emerald-300">Em uso: {{ m.usedIn.join('; ') }}</p>
            }
          </div>
          <label class="block">
            <span class="adm-label">Texto alternativo</span>
            <input class="adm-input" [name]="'alt' + m.id" [ngModel]="m.alt ?? ''"
              (blur)="saveAlt(m, $any($event.target).value)" />
          </label>
          <div class="flex gap-2">
            <button type="button" class="adm-btn adm-btn-sm flex-1" (click)="copy(m.url)">Copiar URL</button>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" (click)="remove(m)">Excluir</button>
          </div>
        </div>
      } @empty {
        <p class="col-span-full py-10 text-center text-slate-400">{{ loading() ? 'Carregando…' : 'Nenhum arquivo.'
          }}</p>
      }
    </div>
  `,
})
export class MediaPageComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly media = inject(MediaService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  readonly accept = ACCEPT.any;
  readonly items = signal<MediaItem[]>([]);
  readonly loading = signal(true);
  readonly uploading = signal(false);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      this.items.set(await this.media.list());
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.uploading.set(true);
    try {
      if (await this.media.upload(file, 'free')) {
        this.toast.success('Arquivo enviado');
        await this.load();
      }
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.uploading.set(false);
    }
  }

  async saveAlt(m: MediaItem, alt: string): Promise<void> {
    if ((m.alt ?? '') === alt) return;
    try {
      const updated = await this.api.patch<MediaItem>(`/admin/media/${m.id}`, {alt});
      this.items.update(list => list.map(x => (x.id === m.id ? updated : x)));
      this.toast.success('Texto alternativo salvo');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async copy(url: string): Promise<void> {
    await navigator.clipboard.writeText(url);
    this.toast.info('URL copiada');
  }

  async remove(m: MediaItem): Promise<void> {
    const warning = m.usedIn.length ?
      `\n\nEle está em uso em: ${m.usedIn.join('; ')}. Esses lugares ficarão sem imagem.` : '';
    if (!(await this.confirm.ask(`Excluir "${m.originalName}"?${warning}`, {confirmLabel: 'Excluir'}))) return;
    try {
      await this.api.delete(`/admin/media/${m.id}`, {force: m.usedIn.length > 0});
      this.items.update(list => list.filter(x => x.id !== m.id));
      this.toast.success('Arquivo excluído');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  kb(bytes: number): string {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
  }
}
