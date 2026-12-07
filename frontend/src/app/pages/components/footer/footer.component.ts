import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import type {IconDefinition} from '@fortawesome/fontawesome-svg-core';
import {
  faGithub, faInstagram, faLinkedin, faStackOverflow, faTelegram, faXTwitter, faYoutube
} from '@fortawesome/free-brands-svg-icons';
import {faGlobe} from '@fortawesome/free-solid-svg-icons';
import {PortfolioStore} from '../../../core/state/portfolio.store';
import {WorkspaceService} from '../../../shared/services/workspace.service';
import {SocialNetwork} from '../../../core/models/public-content';

/** Redes exibidas no rodapé (e-mail e WhatsApp ficam na seção de contato). */
const FOOTER_NETWORKS: Partial<Record<SocialNetwork, {icon: IconDefinition; label: string}>> = {
  GITHUB: {icon: faGithub, label: 'GitHub'},
  LINKEDIN: {icon: faLinkedin, label: 'LinkedIn'},
  STACKOVERFLOW: {icon: faStackOverflow, label: 'Stack Overflow'},
  TELEGRAM: {icon: faTelegram, label: 'Telegram'},
  TWITTER: {icon: faXTwitter, label: 'X'},
  INSTAGRAM: {icon: faInstagram, label: 'Instagram'},
  YOUTUBE: {icon: faYoutube, label: 'YouTube'},
  WEBSITE: {icon: faGlobe, label: 'Website'},
};

@Component({
  selector: 'app-footer',
  standalone: false,
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './footer.component.css'
})
export class FooterComponent {

  readonly now: Date = new Date();
  private readonly store = inject(PortfolioStore);

  get personalData() {
    return this.store.personal();
  }

  /** Mesma ordem e numeração do menu e dos títulos de seção. */
  readonly sections = inject(WorkspaceService).files.map(f => ({path: `/#${f.id}`, label: f.label}));

  readonly socials = this.store.socialLinks()
    .filter(l => FOOTER_NETWORKS[l.network])
    .map(l => ({...FOOTER_NETWORKS[l.network]!, url: l.url, label: l.label || FOOTER_NETWORKS[l.network]!.label}));

  readonly stack = ['Angular 22', 'TypeScript', 'Tailwind CSS', 'highlight.js'];

  indexLabel(i: number): string {
    return String(i + 1).padStart(2, '0') + '.';
  }
}
