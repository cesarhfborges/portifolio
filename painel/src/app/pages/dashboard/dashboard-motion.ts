import { DestroyRef, Directive, effect, ElementRef, inject, input, untracked } from '@angular/core';
import { Chart, type ChartConfiguration, type ChartType } from 'chart.js/auto';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Gráfico Chart.js que mantém a mesma instância entre atualizações (o p-chart recria o
 * gráfico a cada troca e a animação às vezes congela). Quando `replay` muda (ex.: troca de
 * período) a animação de entrada roda de novo; atualizações comuns só fazem a transição.
 */
@Directive({ selector: 'canvas[appChart]', standalone: true })
export class ChartCanvas {
    readonly type = input.required<ChartType>({ alias: 'appChart' });
    /** objetos montados no componente; o Chart.js valida em tempo de execução */
    readonly data = input.required<object>();
    readonly options = input<object>({});
    readonly replay = input<unknown>(null);

    private chart?: Chart;
    private lastReplay: unknown;

    constructor() {
        const canvas = inject<ElementRef<HTMLCanvasElement>>(ElementRef).nativeElement;
        inject(DestroyRef).onDestroy(() => this.chart?.destroy());
        effect(() => {
            const type = this.type();
            const data = this.data() as ChartConfiguration['data'];
            const options = { ...this.options(), ...(reducedMotion() ? { animation: false } : {}) } as NonNullable<ChartConfiguration['options']>;
            const replay = this.replay();
            untracked(() => {
                if (!this.chart) {
                    this.chart = new Chart(canvas, { type, data, options });
                    this.lastReplay = replay;
                    return;
                }
                this.chart.data = data;
                this.chart.options = options;
                if (replay !== this.lastReplay) {
                    this.lastReplay = replay;
                    // monta os elementos dos novos dados, volta ao estado inicial e anima a entrada
                    // (tudo no mesmo tick: o navegador não chega a pintar o estado final antes)
                    this.chart.update('none');
                    this.chart.reset();
                }
                this.chart.update();
            });
        });
    }
}

/** Número que "conta" do valor anterior até o novo (de 0 na primeira vez). */
@Directive({ selector: '[appCountUp]', standalone: true })
export class CountUp {
    readonly value = input.required<number>({ alias: 'appCountUp' });
    readonly decimals = input(0);

    private shown = 0;
    private frame = 0;

    constructor() {
        const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
        effect(() => {
            const to = this.value();
            const fmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: this.decimals(), maximumFractionDigits: this.decimals() });
            cancelAnimationFrame(this.frame);
            const from = this.shown;
            if (reducedMotion() || from === to) {
                this.shown = to;
                el.textContent = fmt.format(to);
                return;
            }
            const start = performance.now();
            const duration = 900;
            const step = (now: number) => {
                const t = Math.min(1, (now - start) / duration);
                const eased = 1 - Math.pow(1 - t, 4);
                this.shown = from + (to - from) * eased;
                el.textContent = fmt.format(t === 1 ? to : this.shown);
                if (t < 1) this.frame = requestAnimationFrame(step);
            };
            this.frame = requestAnimationFrame(step);
        });
    }
}
