import {
  ChangeDetectionStrategy, Component, computed, effect, inject, Injectable, input, model, signal, untracked,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {MediaItem} from '../core/models';
import {ToastService} from './toast';
import {CROP_PRESETS, CropPreset, ImageCropService} from './image-cropper';

export type MediaKind = 'image' | 'any';

/** Envio de arquivos: imagens passam pelo recorte antes de subir. */
@Injectable({providedIn: 'root'})
export class MediaService {
  private readonly api = inject(AdminApi);
  private readonly cropper = inject(ImageCropService);

  list(): Promise<MediaItem[]> {
    return this.api.get<MediaItem[]>('/admin/media');
  }

  /** Recorta (se for imagem) e envia. null = cancelado no recorte. */
  async upload(file: File, preset: CropPreset = 'free', alt = ''): Promise<MediaItem | null> {
    const ready = await this.cropper.open(file, CROP_PRESETS[preset]);
    if (!ready) return null;
    const form = new FormData();
    if (alt) form.append('alt', alt);
    form.append('file', ready, ready.name);
    return this.api.upload<MediaItem>('/admin/media', form);
  }
}

interface PickRequest {
  preset: CropPreset;
  kind: MediaKind;
  resolve: (item: MediaItem | null) => void;
}

@Injectable({providedIn: 'root'})
export class MediaPickerService {
  readonly current = signal<PickRequest | null>(null);

  pick(preset: CropPreset = 'free', kind: MediaKind = 'image'): Promise<MediaItem | null> {
    return new Promise(resolve => this.current.set({preset, kind, resolve}));
  }

  close(item: MediaItem | null): void {
    this.current()?.resolve(item);
    this.current.set(null);
  }
}

export const ACCEPT: Record<MediaKind, string> = {
  image: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
  any: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,application/pdf',
};

/** Modal: biblioteca de mídia + envio de novo arquivo. */
@Component({
  selector: 'app-media-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (picker.current(); as req) {
      <div class="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
        <div class="adm-card flex max-h-[85vh] w-full max-w-4xl flex-col gap-4 shadow-2xl" role="dialog"
             aria-modal="true" aria-labelledby="picker-title">
          <div class="flex items-center justify-between gap-2">
            <h2 id="picker-title" class="text-lg font-semibold text-white">Biblioteca de mídia</h2>
            <label class="adm-btn adm-btn-primary cursor-pointer">
              {{ uploading() ? 'Enviando…' : 'Enviar arquivo' }}
              <input type="file" class="sr-only" [accept]="accept[req.kind]" (change)="upload($event)"
                     [disabled]="uploading()" />
            </label>
          </div>
          <div class="grid flex-1 grid-cols-2 gap-3 overflow-auto sm:grid-cols-3 md:grid-cols-5">
            @for (m of visible(); track m.id) {
              <button type="button" class="group flex flex-col overflow-hidden rounded-md border border-[#25366f]
                      text-left hover:border-pink-500" (click)="picker.close(m)">
                <span class="adm-checker flex h-24 items-center justify-center">
                  @if (m.mime.startsWith('image/')) {
                    <img [src]="m.url" [alt]="m.alt ?? m.originalName" class="max-h-full max-w-full" loading="lazy" />
                  } @else {
                    <span class="text-xs text-slate-300">PDF</span>
                  }
                </span>
                <span class="truncate px-2 py-1 text-[11px] text-slate-400">{{ m.originalName }}</span>
              </button>
            } @empty {
              <p class="col-span-full py-10 text-center text-sm text-slate-400">
                {{ loading() ? 'Carregando…' : 'Nenhum arquivo ainda. Envie o primeiro.' }}
              </p>
            }
          </div>
          <div class="flex justify-end">
            <button type="button" class="adm-btn" (click)="picker.close(null)">Fechar</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class MediaPickerComponent {
  readonly picker = inject(MediaPickerService);
  private readonly media = inject(MediaService);
  private readonly toast = inject(ToastService);
  readonly accept = ACCEPT;
  readonly items = signal<MediaItem[]>([]);
  readonly loading = signal(false);
  readonly uploading = signal(false);
  readonly visible = computed(() => {
    const req = this.picker.current();
    return req?.kind === 'image' ? this.items().filter(m => m.mime.startsWith('image/')) : this.items();
  });

  constructor() {
    // recarrega a biblioteca a cada abertura do modal
    effect(() => {
      if (this.picker.current()) untracked(() => void this.load());
    });
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.items.set(await this.media.list());
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.loading.set(false);
    }
  }

  async upload(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    const req = this.picker.current();
    if (!file || !req) return;
    this.uploading.set(true);
    try {
      const item = await this.media.upload(file, req.preset);
      if (item) {
        this.toast.success('Arquivo enviado');
        this.picker.close(item);
      }
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.uploading.set(false);
    }
  }
}

/** Campo de imagem/arquivo: prévia + URL editável + escolher da biblioteca/enviar com recorte. */
@Component({
  selector: 'app-media-field',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <span class="adm-label">{{ label() }}</span>
      <div class="flex items-start gap-3">
        @if (kind() === 'image') {
          <span class="adm-checker flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md">
            @if (value()) {
              <img [src]="previewUrl()" alt="Prévia" class="max-h-full max-w-full" />
            }
          </span>
        }
        <div class="flex flex-1 flex-col gap-2">
          <input class="adm-input" [ngModelOptions]="{standalone: true}" [ngModel]="value() ?? ''"
            (ngModelChange)="value.set($event || null)"
                 [name]="name()" placeholder="/uploads/... ou https://..." [attr.aria-label]="label()" />
          <div class="flex gap-2">
            <button type="button" class="adm-btn adm-btn-sm" (click)="choose()">Escolher / enviar</button>
            @if (value()) {
              <button type="button" class="adm-btn adm-btn-sm" (click)="value.set(null)">Remover</button>
            }
          </div>
        </div>
      </div>
      @if (hint()) {
        <p class="mt-1 text-xs text-slate-500">{{ hint() }}</p>
      }
    </div>
  `,
})
export class MediaFieldComponent {
  private readonly picker = inject(MediaPickerService);
  readonly label = input.required<string>();
  readonly name = input('media');
  readonly preset = input<CropPreset>('free');
  readonly kind = input<MediaKind>('image');
  readonly hint = input('');
  readonly value = model<string | null>(null);

  /** caminhos "assets/..." do site são relativos à raiz */
  previewUrl(): string {
    const v = this.value() ?? '';
    return v.startsWith('assets/') ? `/${v}` : v;
  }

  async choose(): Promise<void> {
    const item = await this.picker.pick(this.preset(), this.kind());
    if (item) this.value.set(item.url);
  }
}
