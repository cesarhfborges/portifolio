import { Component, computed, effect, ElementRef, inject, Injectable, OnDestroy, signal, untracked, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SliderModule } from 'primeng/slider';

export interface AspectOption {
    label: string;
    /** largura / altura; null = livre */
    value: number | null;
}

export interface CropOptions {
    title?: string;
    /** proporção inicial (null = livre) */
    aspect: number | null;
    /** proporções oferecidas; padrão: só a inicial */
    aspects?: AspectOption[];
    /** limites da imagem final (nunca amplia) */
    maxWidth: number;
    maxHeight: number;
    /** menor lado aceito na imagem final (ex.: ícones ≥ 512 px); abaixo disso não deixa enviar */
    minSize?: number;
}

interface CropRequest {
    file: File;
    options: CropOptions;
    resolve: (file: File | null) => void;
}

interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

const OUTPUT_EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg' };
const CROPPABLE = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/** Presets de corte por uso (tamanho final esperado no site). */
export const CROP_PRESETS = {
    avatar: { title: 'Foto do perfil', aspect: 1, maxWidth: 800, maxHeight: 800 },
    resumePhoto: {
        title: 'Foto do currículo',
        aspect: 3 / 4,
        maxWidth: 600,
        maxHeight: 800,
        aspects: [
            { label: '3:4', value: 3 / 4 },
            { label: '1:1', value: 1 }
        ]
    },
    logo: {
        title: 'Logo',
        aspect: 1,
        maxWidth: 256,
        maxHeight: 256,
        aspects: [
            { label: '1:1', value: 1 },
            { label: 'Livre', value: null }
        ]
    },
    icon: {
        title: 'Ícone',
        aspect: 1,
        maxWidth: 256,
        maxHeight: 256,
        aspects: [
            { label: '1:1', value: 1 },
            { label: 'Livre', value: null }
        ]
    },
    cover: {
        title: 'Capa do projeto',
        aspect: 16 / 9,
        maxWidth: 1600,
        maxHeight: 900,
        aspects: [
            { label: '16:9', value: 16 / 9 },
            { label: '4:3', value: 4 / 3 },
            { label: 'Livre', value: null }
        ]
    },
    favicon: { title: 'Ícone do site (favicon e app)', aspect: 1, maxWidth: 1024, maxHeight: 1024, minSize: 512 },
    brandLogo: {
        title: 'Logo do site',
        aspect: null,
        maxWidth: 800,
        maxHeight: 400,
        aspects: [
            { label: 'Livre', value: null },
            { label: '1:1', value: 1 },
            { label: '4:1', value: 4 }
        ]
    },
    background: {
        title: 'Imagem de fundo',
        aspect: 16 / 9,
        maxWidth: 2560,
        maxHeight: 1440,
        aspects: [
            { label: '16:9', value: 16 / 9 },
            { label: 'Livre', value: null }
        ]
    },
    social: { title: 'Imagem de compartilhamento', aspect: 1200 / 630, maxWidth: 1200, maxHeight: 630 },
    free: {
        title: 'Imagem',
        aspect: null,
        maxWidth: 1920,
        maxHeight: 1920,
        aspects: [
            { label: 'Livre', value: null },
            { label: '1:1', value: 1 },
            { label: '16:9', value: 16 / 9 },
            { label: '4:3', value: 4 / 3 }
        ]
    }
} satisfies Record<string, CropOptions>;
export type CropPreset = keyof typeof CROP_PRESETS;

/**
 * Abre o recorte para um arquivo. Retorna o arquivo final (ou null se cancelado).
 * SVG e PDF passam direto (não há o que recortar).
 */
@Injectable({ providedIn: 'root' })
export class ImageCropService {
    readonly current = signal<CropRequest | null>(null);

    open(file: File, options: CropOptions): Promise<File | null> {
        if (!CROPPABLE.has(file.type)) return Promise.resolve(file);
        return new Promise((resolve) => this.current.set({ file, options, resolve }));
    }

    close(result: File | null): void {
        this.current()?.resolve(result);
        this.current.set(null);
    }
}

/** Desenha a área recortada reduzindo em etapas de no máximo 50% (mais nítido que reduzir de uma vez). */
function renderCrop(img: HTMLImageElement, crop: Rect, outW: number, outH: number): HTMLCanvasElement {
    // canvas novo começa 100% transparente; nada é pintado como fundo
    let source: CanvasImageSource = img;
    let sx = crop.x,
        sy = crop.y,
        sw = crop.w,
        sh = crop.h;
    while (sw / 2 >= outW && sh / 2 >= outH) {
        const step = document.createElement('canvas');
        step.width = Math.round(sw / 2);
        step.height = Math.round(sh / 2);
        const sctx = step.getContext('2d')!;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(source, sx, sy, sw, sh, 0, 0, step.width, step.height);
        source = step;
        sx = 0;
        sy = 0;
        sw = step.width;
        sh = step.height;
    }
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d', { alpha: true })!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);
    return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), type, quality));

/** Alguma transparência real na imagem? (decide se JPEG pode ser oferecido) */
function hasAlpha(img: HTMLImageElement): boolean {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = Math.min(size, img.naturalWidth);
    c.height = Math.min(size, img.naturalHeight);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i]! < 255) return true;
    return false;
}

@Component({
    selector: 'app-image-cropper',
    standalone: true,
    imports: [FormsModule, DecimalPipe, DialogModule, ButtonModule, SelectButtonModule, SelectModule, SliderModule, InputNumberModule, MessageModule],
    templateUrl: './image-cropper.html'
})
export class ImageCropper implements OnDestroy {
    readonly crop = inject(ImageCropService);
    private readonly imgRef = viewChild<ElementRef<HTMLImageElement>>('img');

    readonly src = signal<string | null>(null);
    readonly natural = signal({ w: 0, h: 0 });
    readonly rect = signal<Rect>({ x: 0, y: 0, w: 0, h: 0 });
    readonly aspect = signal<number | null>(null);
    readonly transparent = signal(false);
    readonly format = signal('image/png');
    readonly quality = signal(0.86);
    readonly outWidth = signal(0);
    readonly preview = signal<{ url: string; size: number } | null>(null);
    readonly busy = signal(false);

    readonly options = computed(() => this.crop.current()?.options);
    readonly aspects = computed<AspectOption[]>(() => {
        const o = this.options();
        return o?.aspects ?? (o ? [{ label: 'Fixa', value: o.aspect }] : []);
    });

    /** Formatos de saída: com transparência, só PNG/WebP (JPEG não tem canal alfa). */
    readonly formats = computed(() => {
        const src = this.crop.current()?.file.type;
        if (this.transparent() || src === 'image/png' || src === 'image/gif') {
            return [
                { value: 'image/png', label: 'PNG (sem perdas, mantém transparência)' },
                { value: 'image/webp', label: 'WebP (menor, mantém transparência)' },
                ...(this.transparent() ? [] : [{ value: 'image/jpeg', label: 'JPEG (sem transparência)' }])
            ];
        }
        return [
            { value: 'image/jpeg', label: 'JPEG' },
            { value: 'image/webp', label: 'WebP (menor)' },
            { value: 'image/png', label: 'PNG (sem perdas, maior)' }
        ];
    });

    /** Tamanho máximo de saída para o recorte atual (respeita limites e nunca amplia). */
    readonly maxOut = computed(() => {
        const o = this.options();
        const r = this.rect();
        if (!o || !r.w) return 0;
        return Math.max(1, Math.floor(Math.min(r.w, o.maxWidth, o.maxHeight * (r.w / r.h))));
    });

    readonly outSize = computed(() => {
        const r = this.rect();
        const w = Math.max(1, Math.min(this.outWidth() || this.maxOut(), this.maxOut()));
        return { w, h: Math.max(1, Math.round(w * (r.h / r.w))) };
    });

    /** recorte pequeno demais para o mínimo do preset (ex.: ícone < 512 px) */
    readonly tooSmall = computed(() => {
        const min = this.options()?.minSize;
        const { w, h } = this.outSize();
        return !!min && Math.min(w, h) < min;
    });

    readonly boxStyle = computed(() => {
        const { w: nw, h: nh } = this.natural();
        const r = this.rect();
        if (!nw) return {};
        return {
            left: `${(r.x / nw) * 100}%`,
            top: `${(r.y / nh) * 100}%`,
            width: `${(r.w / nw) * 100}%`,
            height: `${(r.h / nh) * 100}%`
        };
    });

    readonly handles: Handle[] = ['nw', 'ne', 'sw', 'se'];
    readonly handleClass: Record<Handle, string> = {
        move: '',
        nw: '-left-2 -top-2 cursor-nwse-resize',
        ne: '-right-2 -top-2 cursor-nesw-resize',
        sw: '-left-2 -bottom-2 cursor-nesw-resize',
        se: '-right-2 -bottom-2 cursor-nwse-resize'
    };

    private image: HTMLImageElement | null = null;
    private loadedFor: File | null = null;
    private drag: { handle: Handle; startX: number; startY: number; start: Rect; scale: number } | null = null;
    private previewTimer: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        // carrega a imagem sempre que um novo pedido de recorte chega
        effect(() => {
            const req = this.crop.current();
            untracked(() => {
                if (req && req.file !== this.loadedFor) void this.load(req.file, req.options);
                if (!req && this.loadedFor) this.reset();
            });
        });
    }

    ngOnDestroy(): void {
        this.reset();
    }

    private async load(file: File, options: CropOptions): Promise<void> {
        this.reset();
        this.loadedFor = file;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.src = url;
        try {
            await img.decode();
        } catch {
            this.crop.close(null);
            return;
        }
        this.image = img;
        this.src.set(url);
        this.natural.set({ w: img.naturalWidth, h: img.naturalHeight });
        const alpha = file.type !== 'image/jpeg' && hasAlpha(img);
        this.transparent.set(alpha);
        this.format.set(file.type === 'image/jpeg' ? 'image/jpeg' : file.type === 'image/webp' ? 'image/webp' : 'image/png');
        this.setAspect(options.aspect);
    }

    private reset(): void {
        const url = this.src();
        if (url) URL.revokeObjectURL(url);
        const prev = this.preview();
        if (prev) URL.revokeObjectURL(prev.url);
        this.src.set(null);
        this.preview.set(null);
        this.image = null;
        this.loadedFor = null;
        this.outWidth.set(0);
    }

    /** Maior retângulo centralizado com a proporção pedida. */
    setAspect(aspect: number | null): void {
        this.aspect.set(aspect);
        const { w: nw, h: nh } = this.natural();
        if (!nw) return;
        if (aspect === null) {
            this.rect.set({ x: 0, y: 0, w: nw, h: nh });
        } else {
            const w = Math.min(nw, nh * aspect);
            const h = w / aspect;
            this.rect.set({ x: (nw - w) / 2, y: (nh - h) / 2, w, h });
        }
        this.outWidth.set(0);
        this.schedulePreview();
    }

    start(event: PointerEvent, handle: Handle): void {
        const img = this.imgRef()?.nativeElement;
        if (!img) return;
        event.preventDefault();
        event.stopPropagation();
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
        const scale = this.natural().w / img.getBoundingClientRect().width;
        this.drag = { handle, startX: event.clientX, startY: event.clientY, start: { ...this.rect() }, scale };
    }

    moveTo(event: PointerEvent): void {
        if (!this.drag) return;
        const { handle, startX, startY, start, scale } = this.drag;
        const dx = (event.clientX - startX) * scale;
        const dy = (event.clientY - startY) * scale;
        const { w: nw, h: nh } = this.natural();
        const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

        if (handle === 'move') {
            this.rect.set({ ...start, x: clamp(start.x + dx, 0, nw - start.w), y: clamp(start.y + dy, 0, nh - start.h) });
            return;
        }

        // canto oposto fica parado
        const left = handle === 'nw' || handle === 'sw';
        const top = handle === 'nw' || handle === 'ne';
        const ax = left ? start.x + start.w : start.x;
        const ay = top ? start.y + start.h : start.y;
        const maxW = left ? ax : nw - ax;
        const maxH = top ? ay : nh - ay;
        const min = 16;
        let w = clamp(start.w + (left ? -dx : dx), min, maxW);
        let h = clamp(start.h + (top ? -dy : dy), min, maxH);
        const aspect = this.aspect();
        if (aspect) {
            // mantém a proporção usando o eixo que mais mudou, sem sair da imagem
            if (Math.abs(dx) >= Math.abs(dy)) h = w / aspect;
            else w = h * aspect;
            if (w > maxW) {
                w = maxW;
                h = w / aspect;
            }
            if (h > maxH) {
                h = maxH;
                w = h * aspect;
            }
        }
        this.rect.set({ x: left ? ax - w : ax, y: top ? ay - h : ay, w, h });
    }

    end(): void {
        if (!this.drag) return;
        this.drag = null;
        this.outWidth.set(0);
        this.schedulePreview();
    }

    nudge(event: KeyboardEvent): void {
        const step = event.shiftKey ? 10 : 1;
        const delta: Record<string, [number, number]> = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step]
        };
        const d = delta[event.key];
        if (!d) return;
        event.preventDefault();
        const r = this.rect();
        const { w: nw, h: nh } = this.natural();
        this.rect.set({ ...r, x: Math.min(Math.max(r.x + d[0], 0), nw - r.w), y: Math.min(Math.max(r.y + d[1], 0), nh - r.h) });
        this.schedulePreview();
    }

    schedulePreview(): void {
        clearTimeout(this.previewTimer);
        this.previewTimer = setTimeout(() => void this.renderPreview(), 250);
    }

    private async render(): Promise<Blob | null> {
        if (!this.image) return null;
        const r = this.rect();
        const crop = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) };
        const { w, h } = this.outSize();
        return toBlob(renderCrop(this.image, crop, w, h), this.format(), this.quality());
    }

    private async renderPreview(): Promise<void> {
        const blob = await this.render();
        if (!blob) return;
        const prev = this.preview();
        if (prev) URL.revokeObjectURL(prev.url);
        this.preview.set({ url: URL.createObjectURL(blob), size: blob.size });
    }

    async apply(): Promise<void> {
        const req = this.crop.current();
        if (!req) return;
        this.busy.set(true);
        try {
            const blob = await this.render();
            if (!blob) return;
            const base = req.file.name.replace(/\.[^.]+$/, '') || 'imagem';
            this.crop.close(new File([blob], `${base}.${OUTPUT_EXT[this.format()]}`, { type: this.format() }));
        } finally {
            this.busy.set(false);
        }
    }

    /** Envia o arquivo original, sem recorte nem otimização. */
    useOriginal(): void {
        const req = this.crop.current();
        if (req) this.crop.close(req.file);
    }

    kb(bytes: number): string {
        return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${Math.ceil(bytes / 1024)} KB`;
    }
}
