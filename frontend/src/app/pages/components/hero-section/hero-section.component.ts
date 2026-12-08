import {ResumeDownloadService} from '../../../shared/services/resume-download.service';
import {Component, computed, inject, OnDestroy, OnInit, signal, ChangeDetectionStrategy} from '@angular/core';
import type {HLJSApi} from 'highlight.js';
import {faFileDownload} from '@fortawesome/free-solid-svg-icons';
import {faGithub, faLinkedin, faTelegram, faWhatsapp} from '@fortawesome/free-brands-svg-icons';
import {faEnvelope} from '@fortawesome/free-regular-svg-icons';
import {PortfolioStore} from '../../../core/state/portfolio.store';
import {CodeCard} from '../../../core/models/public-content';
import {TranslateService} from '@ngx-translate/core';
import animations from '../../../shared/animations/animations';

/** Carrega o highlight.js sob demanda (fora do bundle inicial). */
async function loadHighlighter(): Promise<HLJSApi> {
  const [{default: hljs}, {default: typescript}] = await Promise.all([
    import('highlight.js/lib/core'),
    import('highlight.js/lib/languages/typescript'),
  ]);
  hljs.registerLanguage('typescript', typescript);
  return hljs;
}

const quote = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * Monta o bloco "const person: Coder = {...}" a partir do perfil cadastrado.
 * Cada grupo vem com as linhas já definidas (quebras escolhidas no admin);
 * grupo de uma linha só fica inline, como "cache: ['Redis', 'Memcached']".
 */
export function buildPersonCode(name: string, age: number | null, card: CodeCard): string {
  const out = ['const person: Coder = {', `  name: ${quote(name)},`];
  if (age !== null) out.push(`  age: ${age},`);
  for (const group of card.groups) {
    const lines = group.lines.filter(l => l.length);
    if (lines.length <= 1) {
      out.push(`  ${group.key}: [${(lines[0] ?? []).map(quote).join(', ')}],`);
      continue;
    }
    out.push(`  ${group.key}: [`);
    lines.forEach((line, i) => out.push(`    ${line.map(quote).join(', ')}${i < lines.length - 1 ? ',' : ''}`));
    out.push('  ],');
  }
  for (const trait of card.traits) out.push(`  ${trait}: true,`);
  out.push(
    '  hireable: function () {',
    '    return (',
    '      this.hardWorker &&',
    '      this.problemSolver &&',
    '      this.coding.length >= 5',
    '    );',
    '  },',
    '};',
  );
  return out.join('\n');
}

/** Caracteres digitados por "tecla" e intervalo entre teclas (ms). */
const CHARS_PER_TICK = 3;
const TICK_MS = 18;
const TERMINAL_COMMAND = 'person.hireable()';

@Component({
  selector: 'app-hero-section',
  standalone: false,
  templateUrl: './hero-section.component.html',
  styleUrl: './hero-section.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  animations: animations
})
export class HeroSectionComponent implements OnInit, OnDestroy {

  private readonly store = inject(PortfolioStore);

  get personalData() {
    return this.store.personal();
  }

  private readonly resumeDownload = inject(ResumeDownloadService);

  /** PDF gerado: baixa com o modal de progresso; link externo segue normal (nova aba). */
  downloadResume(event: MouseEvent): void {
    const {resume, resumeDownload} = this.personalData;
    if (!resumeDownload || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    void this.resumeDownload.download(resume);
  }
  faGithub = faGithub;
  faLinkedin = faLinkedin;
  faDownload = faFileDownload;
  faEnvelope = faEnvelope;
  faWhatsapp = faWhatsapp;
  faTelegram = faTelegram;

  private readonly _service = inject(TranslateService);
  private timer?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  /** Código completo — calculado uma vez (a idade muda no máximo por dia). */
  readonly fullCode = buildPersonCode(this.store.profile().name, this.store.age(), this.store.profile().codeCard);
  readonly lineNumbers = this.fullCode.split('\n').map((_, i) => i + 1);

  private readonly hljs = signal<HLJSApi | null>(null);
  private readonly typedLength = signal(0);
  readonly terminalTyped = signal('');
  readonly showResult = signal(false);
  readonly codeDone = computed(() => this.typedLength() >= this.fullCode.length);

  /** HTML destacado do trecho já digitado + cursor piscando no final. */
  readonly typedHtml = computed(() => {
    const code = this.fullCode.slice(0, this.typedLength());
    const hljs = this.hljs();
    const html = hljs ? hljs.highlight(code, {language: 'typescript'}).value : escapeHtml(code);
    return this.codeDone() ? html : html + '<span class="type-caret"></span>';
  });

  readonly terminalCommand = TERMINAL_COMMAND;

  ngOnInit(): void {
    const ready = loadHighlighter()
      .then(hljs => this.hljs.set(hljs))
      .catch(() => undefined); // sem destaque, o código aparece em texto puro

    const reduceMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      this.typedLength.set(this.fullCode.length);
      this.terminalTyped.set(TERMINAL_COMMAND);
      this.showResult.set(true);
      return;
    }
    // espera o highlighter e a animação de entrada da janela antes de digitar
    const minDelay = new Promise(resolve => setTimeout(resolve, 550));
    Promise.all([ready, minDelay]).then(() => {
      if (!this.destroyed) this.typeCode();
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.timer);
  }

  private typeCode(): void {
    let next = this.typedLength() + CHARS_PER_TICK;
    // pula a indentação de uma vez, como um editor faria
    while (this.fullCode[next] === ' ' && this.fullCode[next - 1] === ' ') next++;
    this.typedLength.set(Math.min(next, this.fullCode.length));

    if (this.codeDone()) {
      this.timer = setTimeout(() => this.typeTerminal(), 400);
    } else {
      this.timer = setTimeout(() => this.typeCode(), TICK_MS);
    }
  }

  private typeTerminal(): void {
    const current = this.terminalTyped();
    if (current.length < TERMINAL_COMMAND.length) {
      this.terminalTyped.set(TERMINAL_COMMAND.slice(0, current.length + 1));
      this.timer = setTimeout(() => this.typeTerminal(), 45);
    } else {
      this.timer = setTimeout(() => this.showResult.set(true), 350);
    }
  }

  get whatsappLink(): string {
    return this.personalData.whatsappUrl;
  }

  get telegramLink(): string {
    return this.personalData.telegramUrl;
  }

  getInstantTranslation() {
    let text: string = this._service.instant('app.heroSection.text');
    const nameSpan = `<span class="text-pink-500">${this.personalData.name}</span>`;
    const txt = this._service.instant('app.heroSection.designation');
    const designationSpan = `<span class="text-[#16f2b3]">${txt}</span>`;
    text = text.replace('%USERNAME%', nameSpan);
    text = text.replace('%USERNAME%', nameSpan);
    text = text.replace('%DESIGNATION%', designationSpan);
    text = text.replaceAll('\n', '<br>');
    return text;
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
