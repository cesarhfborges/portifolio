import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {NavigationEnd, Router} from '@angular/router';
import {toSignal} from '@angular/core/rxjs-interop';
import {filter, map} from 'rxjs';
import {PortfolioStore} from './core/state/portfolio.store';

const isAdminUrl = (url: string) => url === '/admin' || url.startsWith('/admin/') || url.startsWith('/admin?');

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
  host: {'[class.is-admin]': 'isAdmin()'},
})
export class AppComponent {
  readonly store = inject(PortfolioStore);

  /** /admin tem layout próprio (sem navbar/rodapé/barra de status do site). */
  readonly isAdmin = toSignal(
    inject(Router).events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => isAdminUrl(e.urlAfterRedirects)),
    ),
    {initialValue: isAdminUrl(location.pathname)},
  );

  /** Recursos ligados/desligados no admin (padrão: ligados). */
  readonly paletteEnabled = computed(() =>
    this.store.status() === 'ready' && this.store.features().commandPalette !== false);
  readonly tipEnabled = computed(() => this.paletteEnabled() && this.store.features().tipToast !== false);

  reload(): void {
    location.reload();
  }
}
