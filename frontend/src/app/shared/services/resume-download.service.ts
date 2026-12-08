import {inject, Injectable, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {firstValueFrom} from 'rxjs';

export type ResumeStep = 'collecting' | 'generating' | 'error';

/** Tempo mínimo do modal: dá tempo de ler as etapas mesmo com o PDF em cache. */
const MIN_DURATION_MS = 1600;
/** Quando a etapa troca de "coletando dados" para "gerando PDF". */
const GENERATING_AT_MS = 700;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** "attachment; filename*=UTF-8''Curr%C3%ADculo.pdf" → "Currículo.pdf" */
function fileNameOf(disposition: string | null): string {
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition ?? '');
  if (utf8) return decodeURIComponent(utf8[1]!);
  return /filename="?([^";]+)"?/i.exec(disposition ?? '')?.[1] ?? 'curriculo.pdf';
}

/**
 * Download do currículo gerado pela API com modal de progresso
 * ("coletando dados" → "gerando PDF"), sem sair da página.
 */
@Injectable({providedIn: 'root'})
export class ResumeDownloadService {
  private readonly http = inject(HttpClient);

  readonly open = signal(false);
  readonly step = signal<ResumeStep>('collecting');
  /** 0–100 (a linha anima por transição CSS) */
  readonly progress = signal(0);
  private running = false;

  async download(url: string): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.step.set('collecting');
    this.progress.set(0);
    this.open.set(true);
    const started = Date.now();
    setTimeout(() => this.progress.set(40), 30);

    const request = firstValueFrom(this.http.get(url, {responseType: 'blob', observe: 'response'}));
    try {
      await sleep(GENERATING_AT_MS);
      this.step.set('generating');
      this.progress.set(80);

      const [response] = await Promise.all([request, sleep(Math.max(0, MIN_DURATION_MS - (Date.now() - started)))]);
      this.progress.set(100);
      await sleep(300);

      const href = URL.createObjectURL(response.body!);
      const a = document.createElement('a');
      a.href = href;
      a.download = fileNameOf(response.headers.get('Content-Disposition'));
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
      this.close();
    } catch {
      request.catch(() => undefined);
      this.step.set('error');
      this.running = false;
    }
  }

  close(): void {
    this.open.set(false);
    this.running = false;
  }
}
