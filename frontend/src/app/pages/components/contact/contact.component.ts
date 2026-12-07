import {AfterViewInit, Component, ElementRef, inject, OnDestroy, signal, ChangeDetectionStrategy, viewChild} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {firstValueFrom} from 'rxjs';
import {TurnstileComponent} from '../../../shared/components/turnstile/turnstile.component';
import {PortfolioStore} from '../../../core/state/portfolio.store';
import {faArrowRight, faCheck, faCopy, faEnvelope, faLocationDot, faPaperPlane} from '@fortawesome/free-solid-svg-icons';
import {faGithub, faLinkedin, faStackOverflow, faTelegram, faWhatsapp} from '@fortawesome/free-brands-svg-icons';

type FormState = 'idle' | 'sending' | 'sent' | 'error' | 'invalid' | 'captcha';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-contact',
  standalone: false,
  templateUrl: './contact.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './contact.component.css',
})
export class ContactComponent implements AfterViewInit, OnDestroy {
  protected readonly store = inject(PortfolioStore);
  private readonly http = inject(HttpClient);

  // ---- formulário de contato (POST /api/public/contact) ----
  readonly form = {name: '', email: '', subject: '', message: '', website: ''};
  readonly formState = signal<FormState>('idle');
  readonly captcha = signal<string | null>(null);
  private readonly turnstile = viewChild(TurnstileComponent);
  faPaperPlane = faPaperPlane;

  messageClass(): string {
    const state = this.formState();
    if (state === 'sent') return 'text-[#16f2b3]';
    if (state === 'error') return 'text-red-400';
    return state === 'idle' || state === 'sending' ? '' : 'text-amber-300';
  }

  /** Turnstile usa "pt-br"/"en" */
  get turnstileLang(): string {
    return this.store.lang() === 'en' ? 'en' : 'pt-br';
  }

  field(name: 'name' | 'email' | 'subject' | 'message' | 'website', event: Event): void {
    this.form[name] = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    if (this.formState() !== 'sending') this.formState.set('idle');
  }

  async send(event: Event): Promise<void> {
    event.preventDefault();
    if (this.formState() === 'sending') return;
    const {name, email, subject, message, website} = this.form;
    if (name.trim().length < 2 || !EMAIL.test(email.trim()) || message.trim().length < 10) {
      this.formState.set('invalid');
      return;
    }
    const ts = this.store.contactTurnstile();
    if (ts && !this.captcha()) {
      this.formState.set('captcha');
      return;
    }
    this.formState.set('sending');
    try {
      await firstValueFrom(this.http.post('/api/public/contact', {
        name: name.trim(),
        email: email.trim(),
        message: message.trim(),
        locale: this.store.lang(),
        ...(subject.trim() ? {subject: subject.trim()} : {}),
        ...(website ? {website} : {}),
        ...(this.captcha() ? {turnstileToken: this.captcha()} : {}),
      }));
      this.form.name = this.form.email = this.form.subject = this.form.message = '';
      (event.target as HTMLFormElement).reset();
      this.formState.set('sent');
    } catch {
      this.formState.set('error');
    } finally {
      this.turnstile()?.reset(); // token é de uso único
    }
  }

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
