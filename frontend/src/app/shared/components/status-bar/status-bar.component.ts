import {ChangeDetectionStrategy, Component, Input, computed, inject} from '@angular/core';
import {PortfolioStore} from '../../../core/state/portfolio.store';
import {
  faArrowUp, faBell, faCircleXmark, faCodeBranch, faTerminal,
  faScrewdriverWrench, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import {WorkspaceService} from '../../services/workspace.service';
import {TranslationService} from '../../services/translation.service';

/** Barra de status fixa na base da tela, no estilo de uma IDE. */
@Component({
  selector: 'app-status-bar',
  standalone: false,
  templateUrl: './status-bar.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './status-bar.component.css',
})
export class StatusBarComponent {
  /** Botão da paleta de comandos (desligável no admin). */
  @Input() paletteEnabled = true;

  readonly workspace = inject(WorkspaceService);
  readonly translation = inject(TranslationService);
  private readonly store = inject(PortfolioStore);
  /** manutenção ligada e o visitante é o admin logado (prévia) */
  readonly maintenancePreview = computed(() => !!this.store.maintenance()?.preview);
  readonly faScrewdriverWrench = faScrewdriverWrench;

  readonly faCodeBranch = faCodeBranch;
  readonly faCircleXmark = faCircleXmark;
  readonly faTriangleExclamation = faTriangleExclamation;
  readonly faArrowUp = faArrowUp;
  readonly faBell = faBell;
  readonly faTerminal = faTerminal;

  /** Alterna para o próximo idioma da lista. */
  toggleLang(): void {
    const langs = this.translation.langs;
    const i = langs.findIndex(l => l.value === this.translation.currentLang);
    this.translation.currentLang = langs[(i + 1) % langs.length].value;
  }

  scrollTop(): void {
    window.scrollTo({top: 0, behavior: 'smooth'});
  }
}
