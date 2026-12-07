import { Component, computed, effect, inject, Injectable, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { Api } from '../api/api';
import type { MediaItem } from '../api/types';
import { Notify } from '../ui/notify';
import { CROP_PRESETS, CropPreset, ImageCropService } from './image-cropper';

export type MediaKind = 'image' | 'any';

export const ACCEPT: Record<MediaKind, string> = {
    image: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
    any: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml,application/pdf'
};

/** Envio de arquivos: imagens passam pelo recorte antes de subir. */
@Injectable({ providedIn: 'root' })
export class MediaService {
    private readonly api = inject(Api);
    private readonly cropper = inject(ImageCropService);

    list(): Promise<MediaItem[]> {
        return this.api.get('/api/admin/media');
    }

    /** Recorta (se for imagem) e envia. null = cancelado no recorte. */
    async upload(file: File, preset: CropPreset = 'free', alt = ''): Promise<MediaItem | null> {
        const ready = await this.cropper.open(file, CROP_PRESETS[preset]);

        if (!ready) return null;
        const form = new FormData();

        if (alt) form.append('alt', alt);
        form.append('file', ready, ready.name);

        return this.api.upload<MediaItem>('/api/admin/media', form);
    }
}

interface PickRequest {
    preset: CropPreset;
    kind: MediaKind;
    resolve: (item: MediaItem | null) => void;
}

@Injectable({ providedIn: 'root' })
export class MediaPickerService {
    readonly current = signal<PickRequest | null>(null);

    pick(preset: CropPreset = 'free', kind: MediaKind = 'image'): Promise<MediaItem | null> {
        return new Promise((resolve) => this.current.set({ preset, kind, resolve }));
    }

    close(item: MediaItem | null): void {
        this.current()?.resolve(item);
        this.current.set(null);
    }
}

/** Modal: biblioteca de mídia + envio de novo arquivo. */
@Component({
    selector: 'app-media-picker',
    standalone: true,
    imports: [FormsModule, DialogModule, ButtonModule, IconFieldModule, InputIconModule, InputTextModule],
    template: `
        <p-dialog [visible]="!!picker.current()" (visibleChange)="!$event && picker.close(null)" [modal]="true" [draggable]="false" header="Biblioteca de mídia" [style]="{ width: 'min(64rem, 96vw)' }" appendTo="body">
            @if (picker.current(); as req) {
                <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <p-iconfield>
                        <p-inputicon class="pi pi-search" />
                        <input pInputText placeholder="Buscar arquivo" [(ngModel)]="search" aria-label="Buscar arquivo" />
                    </p-iconfield>
                    <p-button [label]="uploading() ? 'Enviando…' : 'Enviar arquivo'" icon="pi pi-upload" [loading]="uploading()" (onClick)="fileInput.click()" />
                    <input #fileInput type="file" class="hidden" [accept]="accept[req.kind]" (change)="upload($event)" />
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 max-h-[60vh] overflow-auto p-1">
                    @for (m of visible(); track m.id) {
                        <button type="button" class="flex flex-col overflow-hidden rounded-border border border-surface text-left hover:border-primary focus:outline-primary transition-colors" (click)="picker.close(m)">
                            <span class="checker flex h-24 items-center justify-center">
                                @if (m.mime.startsWith('image/')) {
                                    <img [src]="m.url" [alt]="m.alt ?? m.originalName" class="max-h-full max-w-full" loading="lazy" />
                                } @else {
                                    <i class="pi pi-file-pdf text-3xl text-muted-color"></i>
                                }
                            </span>
                            <span class="truncate px-2 py-1 text-xs text-muted-color">{{ m.originalName }}</span>
                        </button>
                    } @empty {
                        <p class="col-span-full py-10 text-center text-muted-color">{{ loading() ? 'Carregando…' : 'Nenhum arquivo. Envie o primeiro.' }}</p>
                    }
                </div>
            }
        </p-dialog>
    `
})
export class MediaPicker {
    readonly picker = inject(MediaPickerService);
    private readonly media = inject(MediaService);
    private readonly notify = inject(Notify);
    readonly accept = ACCEPT;
    readonly items = signal<MediaItem[]>([]);
    readonly loading = signal(false);
    readonly uploading = signal(false);
    readonly search = model('');
    readonly visible = computed(() => {
        const req = this.picker.current();
        const q = this.search().trim().toLowerCase();

        return this.items().filter((m) => (req?.kind !== 'image' || m.mime.startsWith('image/')) && (!q || m.originalName.toLowerCase().includes(q)));
    });

    constructor() {
        // recarrega a biblioteca a cada abertura
        effect(() => {
            if (this.picker.current()) untracked(() => void this.load());
        });
    }

    private async load(): Promise<void> {
        this.loading.set(true);

        try {
            this.items.set(await this.media.list());
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    async upload(event: Event): Promise<void> {
        const el = event.target as HTMLInputElement;
        const file = el.files?.[0];

        el.value = '';
        const req = this.picker.current();

        if (!file || !req) return;
        this.uploading.set(true);

        try {
            const item = await this.media.upload(file, req.preset);

            if (item) {
                this.notify.success('Arquivo enviado');
                this.picker.close(item);
            }
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.uploading.set(false);
        }
    }
}

/** Campo de imagem/arquivo: prévia + URL editável + escolher da biblioteca ou enviar (com recorte). */
@Component({
    selector: 'app-media-field',
    standalone: true,
    imports: [FormsModule, ButtonModule, InputTextModule],
    template: `
        <div class="flex flex-col gap-2">
            <label class="font-medium" [for]="id">{{ label() }}</label>
            <div class="flex items-start gap-3">
                @if (kind() === 'image') {
                    <span class="checker flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-border">
                        @if (value()) {
                            <img [src]="previewUrl()" alt="Prévia" class="max-h-full max-w-full" />
                        }
                    </span>
                }
                <div class="flex flex-1 flex-col gap-2 min-w-0">
                    <input pInputText [id]="id" class="w-full" [ngModel]="value() ?? ''" (ngModelChange)="value.set($event || null)" [ngModelOptions]="{ standalone: true }" placeholder="/uploads/... ou https://..." />
                    <div class="flex gap-2">
                        <p-button size="small" icon="pi pi-images" label="Escolher / enviar" [outlined]="true" (onClick)="choose()" />
                        @if (value()) {
                            <p-button size="small" icon="pi pi-times" label="Remover" severity="secondary" [text]="true" (onClick)="value.set(null)" />
                        }
                    </div>
                </div>
            </div>
            @if (hint()) {
                <small class="text-muted-color">{{ hint() }}</small>
            }
        </div>
    `
})
export class MediaField {
    private static seq = 0;
    private readonly picker = inject(MediaPickerService);
    readonly label = input.required<string>();
    readonly preset = input<CropPreset>('free');
    readonly kind = input<MediaKind>('image');
    readonly hint = input('');
    readonly value = model<string | null>(null);
    readonly id = `media-${++MediaField.seq}`;

    /** caminhos "assets/..." do site são relativos à raiz do site */
    previewUrl(): string {
        const v = this.value() ?? '';

        return v.startsWith('assets/') ? `/${v}` : v;
    }

    async choose(): Promise<void> {
        const item = await this.picker.pick(this.preset(), this.kind());

        if (item) this.value.set(item.url);
    }
}
