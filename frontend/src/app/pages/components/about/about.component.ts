import {PortfolioStore} from '../../../core/state/portfolio.store';
import {AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, ChangeDetectionStrategy} from '@angular/core';

interface Stat {
  value: number;
  suffix: string;
  label: string;
}

const COUNT_DURATION_MS = 1400;

@Component({
  selector: 'app-about',
  standalone: false,
  templateUrl: './about.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './about.component.css',
})
export class AboutComponent implements AfterViewInit, OnDestroy {
  private readonly store = inject(PortfolioStore);

  get personalData() {
    return this.store.personal();
  }

  /** Anos desde a primeira experiência — nunca fica desatualizado como um número fixo no texto. */
  readonly years = this.store.careerYears();

  /** Emprego atual = experiência sem data de fim. */
  get current() {
    return this.store.currentExperience();
  }

  /** Números calculados a partir dos dados do próprio portfólio. */
  readonly stats: Stat[] = [
    {value: this.years, suffix: '+', label: 'app.about.stat_years'},
    {value: this.store.experiences().length, suffix: '', label: 'app.about.stat_companies'},
    {value: new Set(this.store.skills().map(s => s.name)).size, suffix: '+', label: 'app.about.stat_techs'},
    {value: this.store.educations().length, suffix: '', label: 'app.about.stat_courses'},
  ];

  /** Valor exibido em cada contador (anima de 0 até o valor real). */
  readonly displayed = signal<number[]>(this.stats.map(() => 0));

  private observer?: IntersectionObserver;
  private frame?: number;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      this.displayed.set(this.stats.map(s => s.value));
      return;
    }
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        this.observer?.disconnect();
        this.countUp();
      }
    }, {threshold: 0.3});
    const target = this.host.nativeElement.querySelector('.about-stats') ?? this.host.nativeElement;
    this.observer.observe(target);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
  }

  /** Substitui o %YEARS% dos textos traduzidos. */
  withYears(text: string): string {
    return text.replace('%YEARS%', String(this.years));
  }

  private countUp(): void {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_DURATION_MS);
      const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
      this.displayed.set(this.stats.map(s => Math.round(s.value * eased)));
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}
