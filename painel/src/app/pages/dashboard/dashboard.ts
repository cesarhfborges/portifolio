import { Component, computed, effect, inject, OnDestroy, OnInit, signal, untracked } from '@angular/core';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { AnalyticsReport, Dashboard as DashboardData } from '@/app/core/api/types';
import { Auth } from '@/app/core/auth/auth';
import { Notify } from '@/app/core/ui/notify';
import { LayoutService } from '@/app/layout/service/layout.service';
import { ChartCanvas, CountUp } from './dashboard-motion';
import { TrafficGlobe } from './traffic-globe';
import { clickLabel, countryLabel, DEVICE_LABELS, LOCALE_LABELS, referrerLabel, SECTION_LABELS, WEEKDAYS } from './analytics-labels';

type CountKey = keyof DashboardData['counts'];
type Count = { key: string; count: number };
type Ranked = { label: string; count: number; pct: number };

const LIVE_REFRESH_MS = 60_000;

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [RouterLink, DatePipe, DecimalPipe, NgTemplateOutlet, FormsModule, ButtonModule, ChartCanvas, CountUp, MessageModule, SelectButtonModule, SkeletonModule, TagModule, TooltipModule, TrafficGlobe],
    templateUrl: './dashboard.html',
    styleUrl: './dashboard.css'
})
export class Dashboard implements OnInit, OnDestroy {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    private readonly layout = inject(LayoutService);
    readonly auth = inject(Auth);

    readonly data = signal<DashboardData | null>(null);
    readonly report = signal<AnalyticsReport | null>(null);
    readonly loading = signal(false);
    readonly days = signal(30);
    readonly periods = [
        { label: '7 dias', value: 7 },
        { label: '30 dias', value: 30 },
        { label: '90 dias', value: 90 },
        { label: '12 meses', value: 365 }
    ];
    /** cores lidas do tema (recalculadas ao trocar claro/escuro ou a cor principal) */
    private readonly palette = signal(this.readPalette());
    private readonly timer = setInterval(() => void this.loadReport(true), LIVE_REFRESH_MS);
    /** muda quando chega um relatório de outro período → gráficos e listas animam de novo */
    readonly replayKey = computed(() => this.report()?.range.days ?? 0);

    readonly cards: { key: CountKey; label: string; link: string; icon: string }[] = [
        { key: 'experiences', label: 'Experiências', link: '/content/experiences', icon: 'pi-briefcase' },
        { key: 'educations', label: 'Cursos', link: '/content/educations', icon: 'pi-book' },
        { key: 'skills', label: 'Skills', link: '/content/skills', icon: 'pi-star' },
        { key: 'projects', label: 'Projetos', link: '/content/projects', icon: 'pi-folder' },
        { key: 'socialLinks', label: 'Links sociais', link: '/content/social-links', icon: 'pi-share-alt' },
        { key: 'media', label: 'Mídia', link: '/media', icon: 'pi-images' },
        { key: 'uiStrings', label: 'Textos', link: '/ui-strings', icon: 'pi-language' },
        { key: 'users', label: 'Usuários', link: '/users', icon: 'pi-users' }
    ];

    constructor() {
        effect(() => {
            this.layout.isDarkTheme();
            this.layout.layoutConfig().primary;
            // espera o tema aplicar as variáveis CSS
            untracked(() => setTimeout(() => this.palette.set(this.readPalette()), 50));
        });
    }

    async ngOnInit(): Promise<void> {
        void this.loadReport();
        try {
            this.data.set(await this.api.get('/api/admin/dashboard'));
        } catch (err) {
            this.notify.error(err);
        }
    }

    ngOnDestroy(): void {
        clearInterval(this.timer);
    }

    async loadReport(silent = false): Promise<void> {
        if (!silent) this.loading.set(true);
        try {
            const report = await this.api.get('/api/admin/analytics', { query: { days: this.days() } });
            this.report.set(report);
        } catch (err) {
            if (!silent) this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    setPeriod(days: number): void {
        if (!days || days === this.days()) return;
        this.days.set(days);
        void this.loadReport();
    }

    // ---- indicadores -----------------------------------------------------------
    readonly kpis = computed(() => {
        const r = this.report();
        const t = r?.totals;
        const p = r?.previous;
        return [
            { label: 'Visitantes', icon: 'pi-users', value: t?.visitors, prev: p?.visitors, hint: 'Visitantes únicos por dia, somados no período (sem cookies)' },
            { label: 'Visualizações', icon: 'pi-eye', value: t?.pageviews, prev: p?.pageviews, hint: 'Aberturas do site' },
            { label: 'Páginas por visita', icon: 'pi-clone', value: t?.pagesPerVisit, prev: p?.pagesPerVisit, hint: 'Visualizações ÷ visitantes', decimals: true },
            { label: 'Cliques', icon: 'pi-bolt', value: t?.clicks, prev: p?.clicks, hint: 'Currículo, redes, contato, menu…' },
            { label: 'Seções vistas', icon: 'pi-th-large', value: t?.sectionViews, prev: p?.sectionViews, hint: 'Seções que apareceram na tela, por visitante' },
            { label: 'Mensagens', icon: 'pi-envelope', value: t?.messages, prev: p?.messages, hint: 'Mensagens do formulário de contato (sem spam)' }
        ];
    });

    /** trocando de período: mantém o conteúdo atual esmaecido com um spinner por cima */
    readonly busy = computed(() => this.loading() && !!this.report());

    delta(value: number, prev: number): number | null {
        if (!prev) return value ? null : 0;
        return Math.round(((value - prev) / prev) * 100);
    }

    readonly empty = computed(() => {
        const r = this.report();
        return !!r && r.totals.pageviews === 0 && r.totals.clicks === 0;
    });

    // ---- listas ranqueadas -----------------------------------------------------
    private rank(items: Count[], label: (k: string) => string, limit = 8): Ranked[] {
        const total = items.reduce((a, i) => a + i.count, 0) || 1;
        return items.slice(0, limit).map((i) => ({ label: label(i.key), count: i.count, pct: Math.round((i.count / total) * 100) }));
    }

    readonly referrers = computed(() => this.rank(this.report()?.referrers ?? [], referrerLabel));
    readonly countries = computed(() => this.rank(this.report()?.countries ?? [], countryLabel));
    readonly clicks = computed(() => this.rank(this.report()?.clicks ?? [], clickLabel, 10));

    // ---- gráficos -----------------------------------------------------------------
    private readPalette() {
        const css = getComputedStyle(document.documentElement);
        const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
        return {
            text: v('--p-text-muted-color', '#64748b'),
            textStrong: v('--p-text-color', '#334155'),
            grid: v('--p-content-border-color', '#e2e8f0'),
            primary: v('--p-primary-500', '#10b981'),
            primaryLight: v('--p-primary-200', '#a7f3d0'),
            series: [v('--p-primary-500', '#10b981'), '#6366f1', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#84cc16', '#ef4444', '#94a3b8']
        };
    }

    private baseOptions(opts: { legend?: boolean; horizontal?: boolean; stacked?: boolean } = {}) {
        const p = this.palette();
        const axis = { ticks: { color: p.text, precision: 0 }, grid: { color: p.grid, drawBorder: false }, border: { display: false } };
        return {
            maintainAspectRatio: false,
            animation: { duration: 900, easing: 'easeOutQuart' },
            indexAxis: opts.horizontal ? 'y' : 'x',
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { display: !!opts.legend, labels: { color: p.textStrong, usePointStyle: true, boxHeight: 6 } } },
            scales: { x: { ...axis, grid: { ...axis.grid, display: !!opts.horizontal } }, y: { ...axis, beginAtZero: true, grid: { ...axis.grid, display: !opts.horizontal } } }
        };
    }

    private doughnutOptions() {
        const p = this.palette();
        return { maintainAspectRatio: false, animation: { duration: 900, easing: 'easeOutQuart' }, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { color: p.textStrong, usePointStyle: true, boxHeight: 6, padding: 14 } } } };
    }

    readonly trafficChart = computed(() => {
        const r = this.report();
        const p = this.palette();
        if (!r) return null;
        const long = r.series.length > 120;
        // 12 meses: agrupa por semana para não virar um borrão
        const points = long ? this.byWeek(r.series) : r.series;
        const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', long ? { day: '2-digit', month: 'short' } : { day: '2-digit', month: '2-digit' });
        return {
            data: {
                labels: points.map((s) => fmt(s.date)),
                datasets: [
                    { label: 'Visitantes', data: points.map((s) => s.visitors), borderColor: p.primary, backgroundColor: p.primary + '22', fill: true, tension: 0.35, pointRadius: 0, pointHoverRadius: 4 },
                    { label: 'Visualizações', data: points.map((s) => s.pageviews), borderColor: '#6366f1', tension: 0.35, pointRadius: 0, pointHoverRadius: 4 },
                    { label: 'Cliques', data: points.map((s) => s.clicks), borderColor: '#f59e0b', borderDash: [5, 4], tension: 0.35, pointRadius: 0, pointHoverRadius: 4 }
                ]
            },
            options: this.baseOptions({ legend: true })
        };
    });

    private byWeek(series: AnalyticsReport['series']) {
        const out: AnalyticsReport['series'] = [];
        for (let i = 0; i < series.length; i += 7) {
            const chunk = series.slice(i, i + 7);
            out.push({ date: chunk[0].date, pageviews: chunk.reduce((a, s) => a + s.pageviews, 0), visitors: chunk.reduce((a, s) => a + s.visitors, 0), clicks: chunk.reduce((a, s) => a + s.clicks, 0) });
        }
        return out;
    }

    private bar(labels: string[], values: number[], label: string, horizontal = false, color?: string) {
        const p = this.palette();
        return {
            data: { labels, datasets: [{ label, data: values, backgroundColor: color ?? p.primary, borderRadius: 6, maxBarThickness: horizontal ? 22 : 28 }] },
            options: this.baseOptions({ horizontal })
        };
    }

    private doughnut(items: Count[], labels: Record<string, string> | ((k: string) => string)) {
        const p = this.palette();
        const label = (k: string) => (typeof labels === 'function' ? labels(k) : (labels[k] ?? (k || 'Outro')));
        return {
            data: { labels: items.map((i) => label(i.key)), datasets: [{ data: items.map((i) => i.count), backgroundColor: p.series, borderWidth: 0, hoverOffset: 6 }] },
            options: this.doughnutOptions()
        };
    }

    readonly sectionsChart = computed(() => {
        const s = this.report()?.sections ?? [];
        return this.bar(
            s.map((i) => SECTION_LABELS[i.key] ?? i.key),
            s.map((i) => i.count),
            'Visitantes que viram',
            true
        );
    });

    readonly hoursChart = computed(() => {
        const h = this.report()?.hours ?? [];
        return this.bar(
            h.map((_, i) => `${String(i).padStart(2, '0')}h`),
            h,
            'Visualizações'
        );
    });

    readonly weekdayChart = computed(() => {
        const totals = Array(7).fill(0) as number[];
        for (const s of this.report()?.series ?? []) totals[new Date(`${s.date}T12:00:00`).getDay()] += s.visitors;
        return this.bar(WEEKDAYS, totals, 'Visitantes', false, '#6366f1');
    });

    readonly devicesChart = computed(() => this.doughnut(this.report()?.devices ?? [], DEVICE_LABELS));
    readonly browsersChart = computed(() => this.doughnut(this.report()?.browsers ?? [], (k) => k || 'Outro'));
    readonly osChart = computed(() => this.doughnut(this.report()?.os ?? [], (k) => k || 'Outro'));
    readonly localesChart = computed(() => this.doughnut(this.report()?.locales ?? [], LOCALE_LABELS));
}
