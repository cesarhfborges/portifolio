import {ChangeDetectionStrategy, Component, inject, Injectable, signal} from '@angular/core';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

/** Avisos rápidos do painel (substitui o ngx-toastr removido na atualização do Angular). */
@Injectable({providedIn: 'root'})
export class ToastService {
  readonly items = signal<Toast[]>([]);
  private seq = 0;

  success(text: string): void {
    this.push('success', text);
  }

  error(text: string): void {
    this.push('error', text, 7000);
  }

  info(text: string): void {
    this.push('info', text);
  }

  dismiss(id: number): void {
    this.items.update(list => list.filter(t => t.id !== id));
  }

  private push(kind: Toast['kind'], text: string, ms = 4000): void {
    const id = ++this.seq;
    this.items.update(list => [...list.slice(-4), {id, kind, text}]);
    setTimeout(() => this.dismiss(id), ms);
  }
}

@Component({
  selector: 'app-admin-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-80 flex-col gap-2" aria-live="polite">
      @for (t of toast.items(); track t.id) {
        <div class="pointer-events-auto flex items-start gap-3 rounded-md border px-4 py-3 text-sm shadow-xl"
             [class]="styles[t.kind]" role="status">
          <span class="flex-1 break-words">{{ t.text }}</span>
          <button type="button" class="opacity-70 hover:opacity-100" aria-label="Fechar"
                  (click)="toast.dismiss(t.id)">✕</button>
        </div>
      }
    </div>
  `,
})
export class ToastsComponent {
  readonly toast = inject(ToastService);
  readonly styles: Record<Toast['kind'], string> = {
    success: 'border-emerald-500/60 bg-emerald-950/95 text-emerald-100',
    error: 'border-red-500/60 bg-red-950/95 text-red-100',
    info: 'border-sky-500/60 bg-slate-900/95 text-sky-100',
  };
}
