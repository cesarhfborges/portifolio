import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { ToolbarModule } from 'primeng/toolbar';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { MediaItem } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';
import { ACCEPT, MediaService } from '@/app/core/media/media';

@Component({
    selector: 'app-media-page',
    standalone: true,
    imports: [DatePipe, FormsModule, ButtonModule, InputTextModule, TagModule, ToolbarModule, TooltipModule],
    template: `
        <div class="card">
            <p-toolbar styleClass="mb-6">
                <ng-template #start>
                    <div>
                        <div class="font-semibold text-xl">Mídia</div>
                        <small class="text-muted-color">Imagens passam pelo recorte antes do envio (PNG/WebP mantêm a transparência). Arquivos idênticos não duplicam.</small>
                    </div>
                </ng-template>
                <ng-template #end>
                    <p-button [label]="uploading() ? 'Enviando…' : 'Enviar arquivo'" icon="pi pi-upload" [loading]="uploading()" (onClick)="fileInput.click()" />
                    <input #fileInput type="file" class="hidden" [accept]="accept" (change)="upload($event)" />
                </ng-template>
            </p-toolbar>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                @for (m of items(); track m.id) {
                    <div class="border border-surface rounded-border p-4 flex flex-col gap-3">
                        <a [href]="m.url" target="_blank" rel="noopener" class="checker flex h-40 items-center justify-center overflow-hidden rounded-border">
                            @if (m.mime.startsWith('image/')) {
                                <img [src]="m.url" [alt]="m.alt ?? m.originalName" class="max-h-full max-w-full" loading="lazy" />
                            } @else {
                                <i class="pi pi-file-pdf text-4xl text-muted-color"></i>
                            }
                        </a>
                        <div class="text-sm">
                            <div class="font-medium truncate" [title]="m.originalName">{{ m.originalName }}</div>
                            <div class="text-muted-color">
                                {{ m.mime }} · {{ kb(m.size) }}
                                @if (m.width) {
                                    · {{ m.width }}×{{ m.height }}
                                }
                            </div>
                            <div class="text-muted-color">{{ m.createdAt | date: 'dd/MM/yyyy HH:mm' }}</div>
                            @if (m.usedIn.length) {
                                <p-tag severity="success" styleClass="mt-2" [value]="'Em uso: ' + m.usedIn.join('; ')" />
                            }
                        </div>
                        <div class="flex flex-col gap-1">
                            <label [for]="'alt-' + m.id" class="text-sm font-medium">Texto alternativo</label>
                            <input pInputText [id]="'alt-' + m.id" size="small" [ngModel]="m.alt ?? ''" (blur)="saveAlt(m, $any($event.target).value)" />
                        </div>
                        <div class="flex gap-2 mt-auto">
                            <p-button label="Copiar URL" icon="pi pi-copy" size="small" [outlined]="true" styleClass="flex-1" class="flex-1" (onClick)="copy(m.url)" />
                            <p-button icon="pi pi-trash" size="small" severity="danger" [outlined]="true" pTooltip="Excluir" (onClick)="remove(m)" ariaLabel="Excluir" />
                        </div>
                    </div>
                } @empty {
                    <p class="col-span-full py-10 text-center text-muted-color">{{ loading() ? 'Carregando…' : 'Nenhum arquivo.' }}</p>
                }
            </div>
        </div>
    `
})
export class MediaPage implements OnInit {
    private readonly api = inject(Api);
    private readonly media = inject(MediaService);
    private readonly notify = inject(Notify);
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
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    async upload(event: Event): Promise<void> {
        const el = event.target as HTMLInputElement;
        const file = el.files?.[0];

        el.value = '';
        if (!file) return;
        this.uploading.set(true);

        try {
            if (await this.media.upload(file, 'free')) {
                this.notify.success('Arquivo enviado');
                await this.load();
            }
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.uploading.set(false);
        }
    }

    async saveAlt(m: MediaItem, alt: string): Promise<void> {
        if ((m.alt ?? '') === alt) return;

        try {
            const updated = await this.api.patch('/api/admin/media/{id}', { alt }, { path: { id: m.id } });

            this.items.update((list) => list.map((x) => (x.id === m.id ? { ...x, ...updated } : x)));
            this.notify.success('Texto alternativo salvo');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async copy(url: string): Promise<void> {
        await navigator.clipboard.writeText(new URL(url, location.origin).href);
        this.notify.info('URL copiada');
    }

    async remove(m: MediaItem): Promise<void> {
        const warning = m.usedIn.length ? ` Ele está em uso em: ${m.usedIn.join('; ')}. Esses lugares ficarão sem imagem.` : '';

        if (!(await this.notify.confirm(`Excluir "${m.originalName}"?${warning}`, { accept: 'Excluir' }))) return;

        try {
            await this.api.delete('/api/admin/media/{id}', { path: { id: m.id }, query: { force: m.usedIn.length > 0 ? 'true' : undefined } });
            this.items.update((list) => list.filter((x) => x.id !== m.id));
            this.notify.success('Arquivo excluído');
        } catch (err) {
            this.notify.error(err);
        }
    }

    kb(bytes: number): string {
        return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
    }
}
