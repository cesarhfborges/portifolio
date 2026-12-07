import {inject, Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {TranslateLoader, TranslationObject} from '@ngx-translate/core';
import {catchError, Observable, timeout} from 'rxjs';

/**
 * Textos de interface vindos da API (editáveis no admin). Se a API estiver fora do
 * ar, usa os JSON empacotados no build (assets/i18n) para o site nunca ficar sem texto.
 */
@Injectable()
export class ApiTranslateLoader implements TranslateLoader {
  private readonly http = inject(HttpClient);

  getTranslation(lang: string): Observable<TranslationObject> {
    return this.http.get<TranslationObject>(`/api/public/i18n/${encodeURIComponent(lang)}`).pipe(
      timeout(8_000),
      catchError(() => this.http.get<TranslationObject>(`assets/i18n/${encodeURIComponent(lang)}.json`)),
    );
  }
}
