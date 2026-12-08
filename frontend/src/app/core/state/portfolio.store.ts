import {computed, DestroyRef, inject, Injectable, signal} from '@angular/core';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslateService} from '@ngx-translate/core';
import {firstValueFrom, timeout} from 'rxjs';
import {differenceInYears, min, parseISO} from 'date-fns';
import {
  Localized,
  LocaleCode,
  MaintenanceState,
  PublicContent,
  PublicSection,
  PublicSocialLink,
  SocialNetwork,
} from '../models/public-content';
import {Experience} from '../../shared/models/experience.interface';
import {Education} from '../../shared/models/education.interface';

const BOOTSTRAP_URL = '/api/public/bootstrap';
const LOAD_TIMEOUT_MS = 10_000;

export type LoadStatus = 'loading' | 'ready' | 'error' | 'maintenance';

/** Dados pessoais no mesmo formato do antigo personal.data.ts (templates inalterados). */
export interface PersonalView {
  name: string;
  profile: string;
  email: string;
  phone: string;
  address: string;
  /** link do botão "currículo" */
  resume: string;
  /** true = PDF gerado pelo sistema (baixa direto); false = link externo (nova aba) */
  resumeDownload: boolean;
  github: string;
  linkedIn: string;
  stackOverflow: string;
  telegram: string;
  telegramUrl: string;
  whatsappUrl: string;
}

export interface SkillView {
  name: string;
  iconUrl: string | null;
}

export interface ProjectView {
  id: string;
  name: string;
  description: string;
  role: string;
  tools: string[];
  code: string;
  demo: string;
  image: string;
}

/** "yyyy-MM-dd" → data local (sem deslocamento de fuso). */
const localDate = (value: string) => parseISO(value);

/**
 * Conteúdo do portfólio vindo da API (GET /api/public/bootstrap).
 * Carregado uma vez antes da primeira renderização (app initializer); as visões
 * localizadas são signals recalculados automaticamente ao trocar de idioma.
 */
@Injectable({providedIn: 'root'})
export class PortfolioStore {
  private readonly http = inject(HttpClient);
  private readonly translate = inject(TranslateService);

  readonly status = signal<LoadStatus>('loading');
  readonly content = signal<PublicContent | null>(null);
  readonly lang = signal<LocaleCode>('pt-BR');
  /** Modo manutenção: mensagem para visitantes ou faixa de prévia para quem está logado no painel. */
  readonly maintenance = signal<MaintenanceState | null>(null);

  constructor() {
    this.translate.onLangChange
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(e => this.lang.set(e.lang === 'en' ? 'en' : 'pt-BR'));
  }

  async load(): Promise<void> {
    this.status.set('loading');
    try {
      const content = await firstValueFrom(this.http.get<PublicContent>(BOOTSTRAP_URL).pipe(timeout(LOAD_TIMEOUT_MS)));
      this.content.set(content);
      this.maintenance.set(content.maintenance?.active ? content.maintenance : null);
      this.status.set('ready');
    } catch (err) {
      const maintenance = err instanceof HttpErrorResponse && err.status === 503
        ? (err.error as {maintenance?: MaintenanceState} | null)?.maintenance
        : undefined;
      if (maintenance?.active) {
        this.maintenance.set(maintenance);
        this.status.set('maintenance');
        return;
      }
      console.error('[portfolio] falha ao carregar o conteúdo', err);
      this.status.set('error');
    }
  }

  /** Resolve um campo localizado no idioma atual (fallback pt-BR). */
  loc<T>(value: Localized<T> | null | undefined): T | undefined {
    if (!value) return undefined;
    const v = value[this.lang()];
    const empty = v === undefined || v === null || (v as unknown) === '' || (Array.isArray(v) && v.length === 0);
    return empty ? value['pt-BR'] : v;
  }

  // ---------------------------------------------------------------------------
  // Visões
  // ---------------------------------------------------------------------------

  private readonly data = computed(() => {
    const c = this.content();
    if (!c) throw new Error('PortfolioStore: conteúdo lido antes de carregar');
    return c;
  });

  readonly profile = computed(() => this.data().profile);
  readonly features = computed(() => this.data().settings.features ?? {});
  readonly contactFormEnabled = computed(() => this.data().settings.contact?.formEnabled === true);
  readonly contactTurnstile = computed(() => this.data().settings.turnstile ?? null);
  /** Logo da navbar: o enviado no painel ou o ícone do site (gerado em /icons). */
  readonly brandLogo = computed(() => {
    const b = this.data().settings.branding;
    return b?.logoUrl || b?.iconUrl || 'assets/icons/android-chrome-192x192.png';
  });
  readonly sections = computed<PublicSection[]>(() => this.data().sections);
  readonly socialLinks = computed<PublicSocialLink[]>(() => this.data().socialLinks);

  link(network: SocialNetwork): PublicSocialLink | undefined {
    return this.socialLinks().find(l => l.network === network);
  }

  readonly personal = computed<PersonalView>(() => {
    const p = this.profile();
    const telegram = this.link('TELEGRAM');
    return {
      name: p.name,
      profile: p.avatarUrl ?? '',
      email: p.email,
      phone: p.phone ?? '',
      address: this.loc(p.location) ?? '',
      ...this.resumeLink(),
      github: this.link('GITHUB')?.url ?? '',
      linkedIn: this.link('LINKEDIN')?.url ?? '',
      stackOverflow: this.link('STACKOVERFLOW')?.url ?? '',
      telegram: telegram?.handle ?? '',
      telegramUrl: telegram?.url ?? '',
      whatsappUrl: this.link('WHATSAPP')?.url ?? '',
    };
  });

  /** Currículo: PDF gerado no idioma atual, ou o link externo quando configurado no painel. */
  private resumeLink(): {resume: string; resumeDownload: boolean} {
    const external = this.data().settings.resume?.mode === 'external' ? this.loc(this.profile().resumeUrl) : undefined;
    return external
      ? {resume: external, resumeDownload: false}
      : {resume: `/api/public/resume/${this.lang()}`, resumeDownload: true};
  }

  readonly experiences = computed<Experience[]>(() =>
    this.data().experiences.map(e => ({
      id: e.id,
      company: e.company,
      title: this.loc(e.title) ?? '',
      duration: {from: localDate(e.startDate), to: e.endDate ? localDate(e.endDate) : undefined},
    })),
  );

  /** Cursos complementares (cursos, certificações e outras capacitações). */
  readonly educations = computed<Education[]>(() =>
    this.data().educations.filter(e => e.kind !== 'ACADEMIC').map(e => ({
      id: e.id,
      title: this.loc(e.title) ?? '',
      institution: e.institution,
      duration: e.period,
      topics: this.loc(e.topics) ?? [],
    })),
  );

  /** Formação acadêmica (ensino médio, graduação, pós…), na ordem do painel. */
  readonly degrees = computed<Education[]>(() =>
    this.data().educations.filter(e => e.kind === 'ACADEMIC').map(e => ({
      id: e.id,
      title: this.loc(e.title) ?? '',
      institution: e.institution,
      duration: e.period,
      topics: this.loc(e.topics) ?? [],
    })),
  );

  readonly skills = computed<SkillView[]>(() => this.data().skills.map(s => ({name: s.name, iconUrl: s.iconUrl})));

  readonly projects = computed<ProjectView[]>(() =>
    this.data().projects.map(p => ({
      id: p.id,
      name: this.loc(p.name) ?? '',
      description: this.loc(p.description) ?? '',
      role: this.loc(p.role) ?? '',
      tools: p.tools,
      code: p.codeUrl ?? '',
      demo: p.demoUrl ?? '',
      image: p.coverUrl ?? '',
    })),
  );

  /** Anos desde a primeira experiência. */
  readonly careerYears = computed(() => {
    const starts = this.experiences().map(e => e.duration.from);
    return starts.length ? differenceInYears(new Date(), min(starts)) : 0;
  });

  /** Emprego atual = experiência sem data de fim. */
  readonly currentExperience = computed(() => this.experiences().find(e => !e.duration.to));

  /** Idade para o bloco de código do hero. */
  readonly age = computed(() => {
    const birth = this.profile().birthDate;
    return birth ? differenceInYears(new Date(), localDate(birth)) : null;
  });
}
