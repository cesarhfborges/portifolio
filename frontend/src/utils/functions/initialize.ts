import {inject} from '@angular/core';
import {TranslationService} from '../../app/shared/services/translation.service';
import {PortfolioStore} from '../../app/core/state/portfolio.store';

export async function initializeAppConfig(): Promise<void> {
  // o store precisa existir antes da troca de idioma para acompanhar o onLangChange
  const store = inject(PortfolioStore);
  const translationService = inject(TranslationService);
  store.lang.set(translationService.detect());

  // conteúdo do portfólio antes da primeira renderização (em caso de erro o app mostra a tela de falha)
  await store.load();
}
