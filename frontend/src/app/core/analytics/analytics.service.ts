import {DestroyRef, inject, Injectable} from '@angular/core';
import {DOCUMENT} from '@angular/common';
import {PortfolioStore} from '../state/portfolio.store';

type EventType = 'PAGEVIEW' | 'SECTION_VIEW' | 'CLICK';

const ENDPOINT = '/api/public/events';
/** seções da home acompanhadas (ids no HTML) */
const SECTIONS = ['about', 'experience', 'academic', 'skills', 'education', 'projects', 'contact'];
const KNOWN_HOSTS: [RegExp, string][] = [
  [/(^|\.)github\.com$/, 'github'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)stackoverflow\.com$/, 'stackoverflow'],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
  [/(^|\.)(t\.me|telegram\.me)$/, 'telegram'],
];

/**
 * Analytics próprio (sem cookies): visualização da página, seções vistas e cliques.
 * O servidor descarta robôs, Do Not Track (se configurado) e quem está logado no painel.
 * Cliques: `data-track="nome"` explícito ou classificação automática de links
 * (e-mail, WhatsApp, GitHub, currículo, âncoras…), prefixada pela área da página.
 */
@Injectable({providedIn: 'root'})
export class AnalyticsService {
  private readonly document = inject(DOCUMENT);
  private readonly store = inject(PortfolioStore);
  private started = false;
  private observer?: IntersectionObserver;
  private readonly seen = new Set<string>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  /** Chamado uma vez, com o conteúdo carregado (status "ready"). */
  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    const {pathname, search} = window.location;
    this.send('PAGEVIEW', undefined, {path: pathname + search, referrer: this.document.referrer || undefined});
    this.document.addEventListener('click', e => this.onClick(e), {capture: true, passive: true});
    // seções renderizam depois do primeiro ciclo
    setTimeout(() => this.observeSections(), 1500);
  }

  /** Clique/uso explícito (ex.: troca de idioma, paleta). */
  track(target: string): void {
    this.send('CLICK', target);
  }

  private observeSections(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).id;
        if (e.isIntersecting && !this.seen.has(id)) {
          this.seen.add(id);
          this.send('SECTION_VIEW', id);
          this.observer?.unobserve(e.target);
        }
      }
    }, {threshold: 0.35});
    for (const id of SECTIONS) {
      const el = this.document.getElementById(id);
      if (el) this.observer.observe(el);
    }
  }

  private onClick(event: MouseEvent): void {
    const el = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-track], a[href]');
    if (!el) return;
    const name = el.dataset['track'] || this.classifyLink(el as HTMLAnchorElement);
    if (name) this.send('CLICK', `${this.areaOf(el)}:${name}`.slice(0, 60));
  }

  private classifyLink(a: HTMLAnchorElement): string | null {
    const href = a.getAttribute('href') ?? '';
    if (href.startsWith('mailto:')) return 'email';
    if (href.startsWith('tel:')) return 'phone';
    if (href.startsWith('#') || href.startsWith('/#')) return `nav-${href.split('#')[1] || 'top'}`;
    if (href && href === this.store.personal().resume) return 'resume';
    let url: URL;
    try {
      url = new URL(href, window.location.href);
    } catch {
      return null;
    }
    if (url.origin === window.location.origin) return null;
    const host = url.hostname.replace(/^www\./, '');
    return KNOWN_HOSTS.find(([re]) => re.test(host))?.[1] ?? `link-${host}`;
  }

  /** hero, about, projects… (seção mais próxima) ou navbar/footer/statusbar. */
  private areaOf(el: HTMLElement): string {
    if (el.closest('app-navbar')) return 'navbar';
    if (el.closest('app-status-bar')) return 'statusbar';
    if (el.closest('app-command-palette')) return 'palette';
    if (el.closest('app-footer')) return 'footer';
    if (el.closest('app-hero-section')) return 'hero';
    const section = el.closest<HTMLElement>(SECTIONS.map(id => `#${id}`).join(','));
    return section?.id ?? 'page';
  }

  private send(type: EventType, target?: string, extra: {path?: string; referrer?: string} = {}): void {
    const body = JSON.stringify({
      type,
      path: extra.path ?? window.location.pathname,
      ...(target ? {target: target.replace(/[^\w:.-]/g, '-')} : {}),
      ...(extra.referrer ? {referrer: extra.referrer} : {}),
      locale: this.store.lang(),
    });
    try {
      const blob = new Blob([body], {type: 'application/json'});
      if (navigator.sendBeacon?.(ENDPOINT, blob)) return;
    } catch {
      // segue para o fetch
    }
    void fetch(ENDPOINT, {method: 'POST', body, headers: {'Content-Type': 'application/json'}, keepalive: true}).catch(() => undefined);
  }
}
