import {inject, Injectable, Renderer2, RendererFactory2} from '@angular/core';
import {TranslateService} from '@ngx-translate/core';
import {BehaviorSubject} from 'rxjs';
import {DOCUMENT} from '@angular/common';

export type Language = 'en' | 'pt-BR';

/** Escolha manual do visitante (vale mais que o idioma do navegador nas próximas visitas). */
const STORAGE_KEY = 'portfolio.lang';

/** 'pt', 'pt-PT', 'pt-BR' → pt-BR; 'en', 'en-US'… → en; outros → null. */
function toLanguage(tag: string | null | undefined): Language | null {
  const t = (tag ?? '').trim().toLowerCase();
  if (t.startsWith('pt')) return 'pt-BR';
  if (t.startsWith('en')) return 'en';
  return null;
}

interface Translation {
  icon: string;
  label: string;
  code: string;
  value: Language;
}

@Injectable({
  providedIn: 'root'
})
export class TranslationService {

  private readonly _translations: Translation[] = [
    {
      label: 'English',
      code: 'en',
      value: 'en',
      icon: 'https://flagsapi.com/US/shiny/64.png',
    },
    {
      label: 'Português',
      code: 'pt',
      value: 'pt-BR',
      icon: 'https://flagsapi.com/BR/shiny/64.png',
    }
  ];


  private readonly _language = new BehaviorSubject<Language>('en');
  private readonly _translate = inject(TranslateService);
  private readonly _rendererFactory = inject(RendererFactory2);
  private readonly _document = inject(DOCUMENT);
  private readonly _renderer: Renderer2;

  constructor() {
    this._renderer = this._rendererFactory.createRenderer(null, null);
  }

  get langs(): Translation[] {
    return this._translations;
  }

  get currentLang(): Language {
    return this._language.value;
  }

  /** Troca feita pelo visitante (menu, paleta, barra de status): fica salva para as próximas visitas. */
  set currentLang(value: string | undefined) {
    const lang = toLanguage(value) ?? this._translations[0].value;
    this._setLanguage(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* armazenamento indisponível (modo privado etc.) */
    }
  }

  /**
   * Idioma inicial, nesta ordem:
   *  1. ?lang=en|pt na URL (links compartilhados);
   *  2. escolha salva do visitante;
   *  3. idiomas preferidos do navegador (navigator.languages, em ordem);
   *  4. inglês para os demais idiomas.
   * Não salva nada: só uma troca manual vira preferência.
   */
  detect(): Language {
    const fromUrl = toLanguage(new URLSearchParams(location.search).get('lang'));
    let saved: Language | null = null;
    try {
      saved = toLanguage(localStorage.getItem(STORAGE_KEY));
    } catch {
      /* sem armazenamento */
    }
    const browser = [...(navigator.languages ?? []), navigator.language].map(toLanguage).find(l => l !== null) ?? null;
    const lang = fromUrl ?? saved ?? browser ?? 'en';
    this._setLanguage(lang);
    return lang;
  }

  private _setLanguage(value: Language) {
    this._translate.use(value);
    this._renderer.setAttribute(this._document.documentElement, 'lang', value);
    this._language.next(value);
  }
}
