import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {PortfolioStore} from './core/state/portfolio.store';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AppComponent {
  readonly store = inject(PortfolioStore);

  /** Recursos ligados/desligados no painel (padrão: ligados). */
  readonly paletteEnabled = computed(() =>
    this.store.status() === 'ready' && this.store.features().commandPalette !== false);
  readonly tipEnabled = computed(() => this.paletteEnabled() && this.store.features().tipToast !== false);

  reload(): void {
    location.reload();
  }
}
