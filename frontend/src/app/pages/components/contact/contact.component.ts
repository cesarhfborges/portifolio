import {AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, ChangeDetectionStrategy} from '@angular/core';
import {PortfolioStore} from '../../../core/state/portfolio.store';
import {faArrowRight, faCheck, faCopy, faEnvelope, faLocationDot} from '@fortawesome/free-solid-svg-icons';
import {faGithub, faLinkedin, faStackOverflow, faTelegram, faWhatsapp} from '@fortawesome/free-brands-svg-icons';

@Component({
  selector: 'app-contact',
  standalone: false,
  templateUrl: './contact.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './contact.component.css',
})
export class ContactComponent implements AfterViewInit, OnDestroy {
  private readonly store = inject(PortfolioStore);

  get personalData() {
    return this.store.personal();
  }

  faEnvelope = faEnvelope;
  faLocationDot = faLocationDot;
  faWhatsapp = faWhatsapp;
  faTelegram = faTelegram;
  faGithub = faGithub;
  faLinkedin = faLinkedin;
  faStackOverflow = faStackOverflow;
  faCopy = faCopy;
  faCheck = faCheck;
  faArrowRight = faArrowRight;

  /** Liga a revelação das linhas do terminal quando a seção entra na tela. */
  readonly visible = signal(false);
  readonly copied = signal(false);

  private observer?: IntersectionObserver;
  private copiedTimer?: ReturnType<typeof setTimeout>;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  get whatsappLink(): string {
    return this.personalData.whatsappUrl;
  }

  get telegramLink(): string {
    return this.personalData.telegramUrl;
  }

  /** "+5561991508973" → "+55 61 99150-8973" */
  get phoneFormatted(): string {
    const m = this.personalData.phone.replace(/\D/g, '').match(/^(\d{2})(\d{2})(\d{4,5})(\d{4})$/);
    return m ? `+${m[1]} ${m[2]} ${m[3]}-${m[4]}` : this.personalData.phone;
  }

  ngAfterViewInit(): void {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      this.visible.set(true);
      return;
    }
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        this.visible.set(true);
        this.observer?.disconnect();
      }
    }, {threshold: 0.25});
    this.observer.observe(this.host.nativeElement);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    clearTimeout(this.copiedTimer);
  }

  async copyEmail(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.personalData.email);
      this.copied.set(true);
      clearTimeout(this.copiedTimer);
      this.copiedTimer = setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // sem permissão de clipboard: abre o cliente de e-mail como alternativa
      window.location.href = `mailto:${this.personalData.email}`;
    }
  }
}
