import {ChangeDetectionStrategy, Component, computed, effect, inject} from '@angular/core';
import {AnalyticsService} from './core/analytics/analytics.service';
import {PortfolioStore} from './core/state/portfolio.store';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AppComponent {
  readonly store = inject(PortfolioStore);
  private readonly analytics = inject(AnalyticsService);

  constructor() {
    // analytics só com o site no ar (nem tela de erro nem manutenção)
    effect(() => {
      if (this.store.status() === 'ready') this.analytics.start();
    });
  }

  /** Recursos ligados/desligados no painel (padrão: ligados). */
  readonly paletteEnabled = computed(() =>
    this.store.status() === 'ready' && this.store.features().commandPalette !== false);
  readonly tipEnabled = computed(() => this.paletteEnabled() && this.store.features().tipToast !== false);

  /** Mensagem de manutenção no idioma atual (com texto padrão se o painel deixou vazio). */
  readonly maintenanceText = computed(() => {
    const msg = this.store.loc(this.store.maintenance()?.message);
    if (msg?.trim()) return msg;
    return this.store.lang() === 'en'
      ? 'The site is under maintenance. Please come back soon.'
      : 'O site está em manutenção. Volte em breve.';
  });

  reload(): void {
    location.reload();
  }
}
