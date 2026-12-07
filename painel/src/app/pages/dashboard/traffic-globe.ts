import { afterNextRender, Component, DestroyRef, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TooltipModule } from 'primeng/tooltip';
import { SkeletonModule } from 'primeng/skeleton';
import { geoArea, geoContains, geoDistance, geoEquirectangular, geoEquirectangularRaw, geoGraticule10, geoInterpolate, geoOrthographic, geoOrthographicRaw, geoPath, geoProjectionMutator, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo';
import { LayoutService } from '@/app/layout/service/layout.service';
import { countryLabel } from './analytics-labels';

type Count = { key: string; count: number };
type Feature = { type: 'Feature'; properties: { iso: string; lat: number; lng: number }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } };
type Mode = 'globe' | 'map';
type Rotation = [number, number];

/** Onde o servidor está (destino dos arcos). Ajuste se a VPS mudar de região. */
export const SERVER_LOCATION = { lat: -23.55, lng: -46.63, label: 'Servidor (São Paulo)' };

const TRANSITION_MS = 1300;
const SPIN_DEG_PER_S = 7;
const GLOBE_TILT = 18;
const FLY_MS = 900;
const SPIN_KEY = 'painel.globe.spin'; // inclinação do globo (graus) para mostrar mais do hemisfério sul

/** Interpola entre duas projeções "cruas" (globo ↔ mapa). */
function blendedProjection() {
    let alpha = 0;
    // os tipos do d3 declaram a fábrica sem argumentos; em tempo de execução ela repassa o t
    const mutate = geoProjectionMutator(((t: number) => (x: number, y: number) => {
        const a = geoOrthographicRaw(x, y);
        const b = geoEquirectangularRaw(x, y);
        return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    }) as unknown as () => (x: number, y: number) => [number, number]) as unknown as (t: number) => GeoProjection;
    const projection = mutate(alpha) as GeoProjection & { alpha(t: number): void };
    projection.alpha = (t: number) => {
        alpha = t;
        mutate(t);
    };
    return projection;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** menor caminho entre dois ângulos */
const lerpAngle = (a: number, b: number, t: number) => a + (((((b - a) % 360) + 540) % 360) - 180) * t;

/**
 * Acessos por país em globo 3D ou mapa 2D (canvas + d3-geo, sem WebGL).
 * Países com visita ganham cor proporcional ao volume; um arco animado liga cada país ao servidor.
 */
@Component({
    selector: 'app-traffic-globe',
    standalone: true,
    imports: [DecimalPipe, FormsModule, ButtonModule, SelectButtonModule, SkeletonModule, TooltipModule],
    template: `
        <div class="relative h-[28rem] overflow-hidden rounded-border">
            <div
                #host
                class="absolute inset-0 touch-none outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-border"
                [class.cursor-grab]="ready() && !dragging()"
                [class.cursor-grabbing]="dragging()"
                [class.cursor-pointer]="!!hover()?.iso && !dragging()"
                tabindex="0"
                role="img"
                [attr.aria-label]="'Mapa de acessos por país. Setas giram, espaço pausa, + e − aproximam.'"
                (pointerdown)="pointerDown($event)"
                (pointermove)="pointerMove($event)"
                (pointerup)="pointerUp($event)"
                (pointerenter)="hovering = true"
                (pointerleave)="pointerLeave()"
                (dblclick)="zoomBy(1.5)"
                (keydown)="keydown($event)"
            >
                <canvas #canvas class="block w-full h-full"></canvas>
            </div>
            @if (!ready()) {
                <p-skeleton height="100%" />
            }
            <div class="absolute top-2 right-2 z-10">
                <p-selectbutton [options]="modes" optionValue="value" [ngModel]="mode()" (ngModelChange)="setMode($event)" [allowEmpty]="false" size="small" ariaLabel="Visualização">
                    <ng-template #item let-o>
                        <i class="pi" [class]="o.icon"></i><span class="hidden sm:inline">{{ o.label }}</span>
                    </ng-template>
                </p-selectbutton>
            </div>
            @if (ready()) {
                <div class="absolute bottom-3 right-3 z-10 flex items-center gap-1 p-1 rounded-full bg-surface-0/85 dark:bg-surface-900/85 backdrop-blur-sm shadow-sm">
                    @if (mode() === 'globe') {
                        <p-button
                            [icon]="spinning() ? 'pi pi-pause' : 'pi pi-play'"
                            [rounded]="true"
                            [text]="true"
                            size="small"
                            (onClick)="toggleSpin()"
                            [pTooltip]="spinning() ? 'Pausar rotação (espaço)' : 'Girar automaticamente (espaço)'"
                            tooltipPosition="top"
                            [ariaLabel]="spinning() ? 'Pausar rotação' : 'Girar'"
                        />
                    }
                    <p-button icon="pi pi-minus" [rounded]="true" [text]="true" size="small" (onClick)="zoomBy(1 / 1.4)" [disabled]="zoom() <= 1" pTooltip="Afastar (−)" tooltipPosition="top" ariaLabel="Afastar" />
                    <p-button icon="pi pi-plus" [rounded]="true" [text]="true" size="small" (onClick)="zoomBy(1.4)" [disabled]="zoom() >= 4" pTooltip="Aproximar (+ ou duplo clique)" tooltipPosition="top" ariaLabel="Aproximar" />
                    <p-button icon="pi pi-server" [rounded]="true" [text]="true" size="small" (onClick)="recenter()" pTooltip="Voltar para o servidor" tooltipPosition="top" ariaLabel="Centralizar no servidor" />
                </div>
            }
            @if (hover(); as h) {
                @if (!dragging()) {
                    <div
                        class="absolute z-20 pointer-events-none px-3 py-2 rounded-border text-sm shadow-lg bg-surface-900/90 text-surface-0 dark:bg-surface-0/90 dark:text-surface-900 whitespace-nowrap"
                        [style.left.px]="h.x + 14"
                        [style.top.px]="h.y + 14"
                    >
                        <div class="font-semibold">{{ h.label }}</div>
                        <div>{{ h.count ? (h.count | number) + ' visitante(s)' : 'sem acessos no período' }}</div>
                    </div>
                }
            }
            @if (ready()) {
                <div class="absolute left-3 bottom-3 z-10 m-0 p-2 rounded-border bg-surface-0/85 dark:bg-surface-900/85 backdrop-blur-sm text-sm flex flex-col min-w-48 shadow-sm">
                    @for (c of top(); track c.key) {
                        <button
                            type="button"
                            class="flex justify-between gap-4 px-2 py-1 rounded-border text-left cursor-pointer border-0 bg-transparent text-color hover:bg-emphasis transition-colors"
                            [class.bg-emphasis]="selected() === c.key"
                            (click)="focusCountry(c.key)"
                            [attr.aria-label]="'Mostrar ' + label(c.key) + ' no mapa'"
                        >
                            <span>{{ label(c.key) }}</span><span class="font-medium">{{ c.count | number }}</span>
                        </button>
                    } @empty {
                        <span class="text-muted-color px-2 py-1">Sem países no período</span>
                    }
                    <div class="mt-1 px-2 pb-1 flex items-center gap-2 text-xs text-muted-color">menos <span class="h-1.5 flex-1 rounded-full" [style.background]="scale()"></span> mais</div>
                </div>
            }
        </div>
    `
})
export class TrafficGlobe {
    readonly countries = input<Count[]>([]);

    private readonly layout = inject(LayoutService);
    private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
    private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

    readonly modes = [
        { label: 'Globo 3D', value: 'globe' as Mode, icon: 'pi-globe' },
        { label: 'Mapa 2D', value: 'map' as Mode, icon: 'pi-map' }
    ];
    readonly mode = signal<Mode>('globe');
    readonly ready = signal(false);
    readonly hover = signal<{ x: number; y: number; iso: string; label: string; count: number } | null>(null);
    readonly spinning = signal(localStorage.getItem(SPIN_KEY) !== 'off');
    readonly zoom = signal(1);
    readonly dragging = signal(false);
    readonly selected = signal<string | null>(null);
    hovering = false;
    readonly top = signal<Count[]>([]);
    readonly scale = signal('');
    readonly label = countryLabel;

    private features: Feature[] = [];
    private counts = new Map<string, number>();
    private max = 1;
    private colors = this.readColors(false);
    private readonly projection = blendedProjection();
    private size = { w: 0, h: 0, dpr: 1 };

    /** 0 = globo, 1 = mapa */
    private t = 0;
    private rotation: Rotation = [-(SERVER_LOCATION.lng + 20), -(SERVER_LOCATION.lat + GLOBE_TILT)];
    private transition: { from: number; to: number; start: number; rotFrom: Rotation; rotTo: Rotation } | null = null;
    private drag: { x: number; y: number; rot: Rotation; moved: boolean; lastX: number; lastT: number } | null = null;
    /** velocidade horizontal ao soltar (graus/ms) → inércia */
    private velocity = 0;
    private fly: { from: Rotation; to: Rotation; start: number; zoomFrom: number; zoomTo: number } | null = null;
    private zoomAnim = 1;
    private frame = 0;
    private last = 0;
    private visible = true;
    private reducedMotion = false;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => void this.init(destroyRef));
        effect(() => {
            const data = this.countries().filter((c) => c.key);
            this.counts = new Map(data.map((c) => [c.key.toUpperCase(), c.count]));
            this.max = Math.max(1, ...this.counts.values());
            this.top.set(data.slice(0, 5));
        });
        effect(() => {
            const dark = this.layout.isDarkTheme();
            this.layout.layoutConfig().primary;
            setTimeout(() => {
                this.colors = this.readColors(dark);
                this.scale.set(`linear-gradient(90deg, ${this.colors.heat(0.05)}, ${this.colors.heat(1)})`);
            }, 50);
        });
    }

    private async init(destroyRef: DestroyRef): Promise<void> {
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const geo = (await fetch('geo/countries-110m.json').then((r) => r.json())) as { features: Feature[] };
        // d3 espera anéis no sentido horário; inverte os que vierem ao contrário (área > meia esfera)
        this.features = geo.features.map((f) => (geoArea(f as GeoPermissibleObjects) > 2 * Math.PI ? rewind(f) : f));

        const host = this.host().nativeElement;
        const resize = new ResizeObserver(() => this.resize());
        resize.observe(host);
        const io = new IntersectionObserver(([e]) => {
            this.visible = e.isIntersecting;
            if (this.visible) this.loop();
        });
        io.observe(host);
        destroyRef.onDestroy(() => {
            resize.disconnect();
            io.disconnect();
            cancelAnimationFrame(this.frame);
        });
        this.resize();
        this.ready.set(true);
        this.loop();
    }

    private resize(): void {
        const host = this.host().nativeElement;
        const canvas = this.canvasRef().nativeElement;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.size = { w: host.clientWidth, h: host.clientHeight, dpr };
        canvas.width = Math.round(this.size.w * dpr);
        canvas.height = Math.round(this.size.h * dpr);
        this.draw(performance.now());
    }

    // ---- modos / transição ---------------------------------------------------------
    setMode(mode: Mode): void {
        if (!mode || mode === this.mode()) return;
        this.mode.set(mode);
        this.hover.set(null);
        this.zoom.set(1);
        this.fly = null;
        this.velocity = 0;
        const to = mode === 'map' ? 1 : 0;
        const rotTo: Rotation = mode === 'map' ? [0, 0] : [this.rotation[0], -(SERVER_LOCATION.lat + GLOBE_TILT)];
        if (this.reducedMotion) {
            this.t = to;
            this.rotation = rotTo;
            return;
        }
        this.transition = { from: this.t, to, start: performance.now(), rotFrom: [...this.rotation], rotTo };
        this.loop();
    }

    // ---- interação -------------------------------------------------------------------
    toggleSpin(): void {
        this.spinning.update((v) => !v);
        localStorage.setItem(SPIN_KEY, this.spinning() ? 'on' : 'off');
    }

    zoomBy(factor: number): void {
        this.zoom.set(Math.max(1, Math.min(4, this.zoom() * factor)));
    }

    recenter(): void {
        this.selected.set(null);
        this.flyTo(SERVER_LOCATION.lng + 20, SERVER_LOCATION.lat + GLOBE_TILT, 1);
    }

    /** gira suavemente até o país e o destaca */
    focusCountry(iso: string): void {
        const f = this.features.find((ft) => ft.properties.iso === iso);
        if (!f) return;
        this.selected.set(iso);
        this.flyTo(f.properties.lng, f.properties.lat, Math.max(this.zoom(), 1.6));
    }

    private flyTo(lng: number, lat: number, zoom: number): void {
        const to: Rotation = [-lng, this.t > 0.5 ? 0 : -lat];
        if (this.reducedMotion) {
            this.rotation = to;
            this.zoom.set(zoom);
            return;
        }
        this.velocity = 0;
        this.fly = { from: [...this.rotation], to, start: performance.now(), zoomFrom: this.zoom(), zoomTo: zoom };
        this.zoom.set(zoom);
    }

    pointerDown(e: PointerEvent): void {
        if (e.button !== 0) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        this.fly = null;
        this.velocity = 0;
        this.drag = { x: e.clientX, y: e.clientY, rot: [...this.rotation], moved: false, lastX: e.clientX, lastT: performance.now() };
    }

    pointerMove(e: PointerEvent): void {
        const d = this.drag;
        if (d) {
            if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
            if (!d.moved) {
                d.moved = true;
                this.dragging.set(true);
                this.hover.set(null);
            }
            const k = 0.28 / this.zoomAnim;
            const lambda = d.rot[0] + (e.clientX - d.x) * k;
            const phi = this.t > 0.5 ? 0 : Math.max(-85, Math.min(85, d.rot[1] - (e.clientY - d.y) * k));
            const now = performance.now();
            const dt = Math.max(1, now - d.lastT);
            this.velocity = 0.8 * (((e.clientX - d.lastX) * k) / dt) + 0.2 * this.velocity;
            d.lastX = e.clientX;
            d.lastT = now;
            this.rotation = [lambda, phi];
            return;
        }
        if (this.transition) return;
        const rect = this.host().nativeElement.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const f = this.featureAt(x, y);
        this.hover.set(f && f.properties.iso ? { x, y, iso: f.properties.iso, label: countryLabel(f.properties.iso), count: this.counts.get(f.properties.iso) ?? 0 } : null);
    }

    pointerUp(e: PointerEvent): void {
        const d = this.drag;
        this.drag = null;
        this.dragging.set(false);
        if (!d) return;
        if (d.moved) {
            // soltou parado: sem inércia
            if (performance.now() - d.lastT > 80) this.velocity = 0;
            return;
        }
        // clique simples: seleciona/centraliza o país (ou limpa ao clicar no oceano)
        const rect = this.host().nativeElement.getBoundingClientRect();
        const f = this.featureAt(e.clientX - rect.left, e.clientY - rect.top);
        if (f?.properties.iso) this.focusCountry(f.properties.iso);
        else this.selected.set(null);
    }

    pointerLeave(): void {
        this.hovering = false;
        this.hover.set(null);
    }

    keydown(e: KeyboardEvent): void {
        const step = 12 / this.zoom();
        const [l, p] = this.rotation;
        const map: Record<string, () => void> = {
            ArrowLeft: () => this.flyToRotation([l + step, p]),
            ArrowRight: () => this.flyToRotation([l - step, p]),
            ArrowUp: () => this.flyToRotation([l, this.t > 0.5 ? 0 : Math.max(-85, p - step)]),
            ArrowDown: () => this.flyToRotation([l, this.t > 0.5 ? 0 : Math.min(85, p + step)]),
            ' ': () => this.toggleSpin(),
            '+': () => this.zoomBy(1.4),
            '=': () => this.zoomBy(1.4),
            '-': () => this.zoomBy(1 / 1.4),
            Escape: () => this.recenter()
        };
        const fn = map[e.key];
        if (!fn) return;
        e.preventDefault();
        fn();
    }

    private flyToRotation(to: Rotation): void {
        this.velocity = 0;
        this.fly = { from: [...this.rotation], to, start: performance.now(), zoomFrom: this.zoom(), zoomTo: this.zoom() };
    }

    private featureAt(x: number, y: number): Feature | undefined {
        const lonLat = this.restProjection().invert?.([x, y]);
        return lonLat ? this.features.find((ft) => geoContains(ft as GeoPermissibleObjects, lonLat)) : undefined;
    }

    /** projeção "normal" equivalente ao estado parado (tem invert, para o tooltip) */
    private restProjection(): GeoProjection {
        const { w, h } = this.size;
        const p = this.t < 0.5 ? geoOrthographic().clipAngle(90) : geoEquirectangular();
        // (a escala já inclui o zoom)
        return p
            .scale(this.scaleFor(this.t))
            .translate([w / 2, h / 2])
            .rotate(this.rotation);
    }

    private scaleFor(t: number): number {
        const { w, h } = this.size;
        const globe = Math.min(w, h) / 2 - 14;
        const map = Math.min(w / (2 * Math.PI), h / Math.PI) * 0.97;
        return lerp(globe, map, t) * this.zoomAnim;
    }

    // ---- desenho ----------------------------------------------------------------------
    private loop = (): void => {
        cancelAnimationFrame(this.frame);
        if (!this.visible) return;
        this.frame = requestAnimationFrame((now) => {
            this.step(now);
            this.draw(now);
            this.loop();
        });
    };

    private step(now: number): void {
        const dt = this.last ? Math.min(64, now - this.last) : 16;
        this.last = now;
        // zoom suave
        this.zoomAnim += (this.zoom() - this.zoomAnim) * Math.min(1, dt / 120);
        if (Math.abs(this.zoom() - this.zoomAnim) < 0.001) this.zoomAnim = this.zoom();

        if (this.transition) {
            const tr = this.transition;
            const k = Math.min(1, (now - tr.start) / TRANSITION_MS);
            const e = ease(k);
            this.t = lerp(tr.from, tr.to, e);
            this.rotation = [lerpAngle(tr.rotFrom[0], tr.rotTo[0], e), lerp(tr.rotFrom[1], tr.rotTo[1], e)];
            if (k === 1) this.transition = null;
            return;
        }
        if (this.fly) {
            const f = this.fly;
            const k = Math.min(1, (now - f.start) / FLY_MS);
            const e = ease(k);
            this.rotation = [lerpAngle(f.from[0], f.to[0], e), lerp(f.from[1], f.to[1], e)];
            if (k === 1) this.fly = null;
            return;
        }
        if (this.drag) return;
        // inércia depois de arrastar
        if (Math.abs(this.velocity) > 0.0005) {
            this.rotation = [this.rotation[0] + this.velocity * dt, this.rotation[1]];
            this.velocity *= Math.pow(0.94, dt / 16);
            return;
        }
        this.velocity = 0;
        // rotação automática: só no globo, ligada, e com o mouse fora dele
        if (this.t === 0 && this.spinning() && !this.hovering && !this.selected() && !this.reducedMotion) {
            this.rotation = [this.rotation[0] + (SPIN_DEG_PER_S * dt) / 1000, this.rotation[1]];
        }
    }

    private draw(now: number): void {
        const canvas = this.canvasRef().nativeElement;
        const ctx = canvas.getContext('2d');
        if (!ctx || !this.size.w) return;
        const { w, h, dpr } = this.size;
        const c = this.colors;
        const t = this.t;

        const p = this.projection;
        p.alpha(t);
        p.scale(this.scaleFor(t))
            .translate([w / 2, h / 2])
            .rotate(this.rotation);
        // globo recorta o lado de trás; perto do mapa o recorte some
        p.clipAngle(t > 0.999 ? (null as unknown as number) : 90 + 90 * t);
        const path = geoPath(p, ctx);
        const horizon = ((90 + 90 * t) * Math.PI) / 180;
        const center: [number, number] = [-this.rotation[0], -this.rotation[1]];
        const isVisible = (pt: [number, number]) => t > 0.999 || geoDistance(center, pt) < horizon - 0.02;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        // halo atrás do globo
        if (t < 1) {
            const r = this.scaleFor(t);
            const halo = ctx.createRadialGradient(w / 2, h / 2, r * 0.9, w / 2, h / 2, r * 1.18);
            halo.addColorStop(0, c.halo(0.35 * (1 - t)));
            halo.addColorStop(1, c.halo(0));
            ctx.fillStyle = halo;
            ctx.fillRect(0, 0, w, h);
        }

        // oceano
        ctx.beginPath();
        path({ type: 'Sphere' });
        ctx.fillStyle = c.ocean;
        ctx.fill();

        // grade
        ctx.beginPath();
        path(geoGraticule10());
        ctx.strokeStyle = c.grid;
        ctx.lineWidth = 0.6;
        ctx.stroke();

        // países
        for (const f of this.features) {
            const n = this.counts.get(f.properties.iso) ?? 0;
            ctx.beginPath();
            path(f as GeoPermissibleObjects);
            ctx.fillStyle = n ? c.heat(Math.sqrt(n / this.max)) : c.land;
            ctx.fill();
            ctx.strokeStyle = c.border;
            ctx.lineWidth = 0.6;
            ctx.stroke();
        }

        // país selecionado: contorno forte
        const sel = this.selected();
        if (sel) {
            const f = this.features.find((ft) => ft.properties.iso === sel);
            if (f) {
                ctx.beginPath();
                path(f as GeoPermissibleObjects);
                ctx.strokeStyle = c.server;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        }
        const hov = this.hover()?.iso;
        if (hov && hov !== sel) {
            const f = this.features.find((ft) => ft.properties.iso === hov);
            if (f) {
                ctx.beginPath();
                path(f as GeoPermissibleObjects);
                ctx.strokeStyle = c.outline;
                ctx.lineWidth = 1.5;
                ctx.stroke();
            }
        }

        // sombreamento 3D (some no mapa)
        if (t < 1) {
            const r = this.scaleFor(t);
            const shade = ctx.createRadialGradient(w / 2 - r * 0.35, h / 2 - r * 0.4, r * 0.1, w / 2, h / 2, r);
            shade.addColorStop(0, `rgba(255,255,255,${0.1 * (1 - t)})`);
            shade.addColorStop(0.7, 'rgba(0,0,0,0)');
            shade.addColorStop(1, `rgba(0,0,0,${c.edge * (1 - t)})`);
            ctx.beginPath();
            path({ type: 'Sphere' });
            ctx.fillStyle = shade;
            ctx.fill();
        }

        // contorno da esfera / mapa
        ctx.beginPath();
        path({ type: 'Sphere' });
        ctx.strokeStyle = c.outline;
        ctx.lineWidth = 1;
        ctx.stroke();

        // arcos país → servidor
        const server: [number, number] = [SERVER_LOCATION.lng, SERVER_LOCATION.lat];
        const dash = this.reducedMotion ? 0 : -((now / 28) % 24);
        for (const f of this.features) {
            const n = this.counts.get(f.properties.iso);
            if (!n) continue;
            const from: [number, number] = [f.properties.lng, f.properties.lat];
            const s = Math.sqrt(n / this.max);
            const dist = geoDistance(from, server);
            if (dist > 0.03) {
                // arco: grande círculo, com um pouco de "altura" no globo (pontos levantados no meio)
                const interp = geoInterpolate(from, server);
                const line = { type: 'LineString' as const, coordinates: Array.from({ length: 33 }, (_, i) => interp(i / 32)) };
                ctx.beginPath();
                path(line);
                ctx.setLineDash([]);
                ctx.strokeStyle = c.arcGlow;
                ctx.lineWidth = 2 + 4 * s;
                ctx.stroke();
                ctx.beginPath();
                path(line);
                ctx.setLineDash([10, 14]);
                ctx.lineDashOffset = dash;
                ctx.strokeStyle = c.arc;
                ctx.lineWidth = 1.2 + 1.6 * s;
                ctx.stroke();
                ctx.setLineDash([]);
            }
            // ponto de origem
            if (isVisible(from)) {
                const xy = p(from);
                if (xy) {
                    ctx.beginPath();
                    ctx.arc(xy[0], xy[1], 2.5 + 4 * s, 0, Math.PI * 2);
                    ctx.fillStyle = c.dot;
                    ctx.fill();
                    ctx.lineWidth = 1.5;
                    ctx.strokeStyle = c.dotRing;
                    ctx.stroke();
                }
            }
        }

        // servidor: anel pulsando
        if (isVisible(server)) {
            const xy = p(server);
            if (xy) {
                const k = this.reducedMotion ? 0.5 : (now % 1600) / 1600;
                ctx.beginPath();
                ctx.arc(xy[0], xy[1], 5 + 16 * k, 0, Math.PI * 2);
                ctx.strokeStyle = c.serverRing(1 - k);
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(xy[0], xy[1], 5, 0, Math.PI * 2);
                ctx.fillStyle = c.server;
                ctx.fill();
                ctx.lineWidth = 2;
                ctx.strokeStyle = c.dotRing;
                ctx.stroke();
            }
        }
    }

    private readColors(dark: boolean) {
        const css = getComputedStyle(document.documentElement);
        const hex = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
        const primary = rgb(hex('--p-primary-500', '#10b981'));
        const strong = rgb(hex(dark ? '--p-primary-300' : '--p-primary-700', dark ? '#6ee7b7' : '#047857'));
        const land = rgb(dark ? '#334155' : '#cbd5e1');
        const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
        const mix = (a: number[], b: number[], k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
        return {
            ocean: dark ? '#0b1324' : '#eef3f9',
            land: rgba(land, 1),
            border: dark ? 'rgba(15,23,42,0.9)' : 'rgba(255,255,255,0.95)',
            grid: dark ? 'rgba(148,163,184,0.10)' : 'rgba(71,85,105,0.10)',
            outline: dark ? 'rgba(148,163,184,0.35)' : 'rgba(71,85,105,0.30)',
            edge: dark ? 0.45 : 0.18,
            /** 0..1 → da cor da terra até a cor forte do tema */
            heat: (k: number) => rgba(mix(mix(land, primary, 0.35), strong, Math.max(0, Math.min(1, k))), 1),
            halo: (a: number) => rgba(primary, a),
            arc: dark ? rgba(mix(primary, [255, 255, 255], 0.35), 0.95) : rgba(strong, 0.95),
            arcGlow: rgba(primary, dark ? 0.22 : 0.18),
            dot: rgba(strong, 1),
            dotRing: dark ? '#0b1324' : '#ffffff',
            server: dark ? '#fbbf24' : '#f59e0b',
            serverRing: (a: number) => `rgba(245,158,11,${a.toFixed(2)})`
        };
    }
}

function rgb(hex: string): number[] {
    const m = hex.replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(m)) return [16, 185, 129];
    const n = parseInt(m, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rewind(f: Feature): Feature {
    const g = f.geometry;
    const rev = (poly: number[][][]) => poly.map((ring) => [...ring].reverse());
    const coordinates = g.type === 'Polygon' ? rev(g.coordinates as number[][][]) : (g.coordinates as number[][][][]).map(rev);
    return { ...f, geometry: { ...g, coordinates } as Feature['geometry'] };
}
