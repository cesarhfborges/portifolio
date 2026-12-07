import {ChangeDetectionStrategy, Component, inject, Injectable, signal} from '@angular/core';

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

/** Diálogo de confirmação (substitui o window.confirm). */
@Injectable({providedIn: 'root'})
export class ConfirmService {
  readonly current = signal<ConfirmRequest | null>(null);

  ask(message: string, opts: {title?: string; confirmLabel?: string; danger?: boolean} = {}): Promise<boolean> {
    return new Promise(resolve => {
      this.current.set({
        title: opts.title ?? 'Confirmar',
        message,
        confirmLabel: opts.confirmLabel ?? 'Confirmar',
        danger: opts.danger ?? true,
        resolve,
      });
    });
  }

  close(ok: boolean): void {
    this.current()?.resolve(ok);
    this.current.set(null);
  }
}

@Component({
  selector: 'app-admin-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirm.current(); as c) {
      <div class="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" tabindex="-1"
           (keydown.escape)="confirm.close(false)">
        <div class="adm-card w-full max-w-md shadow-2xl" role="alertdialog" aria-modal="true"
             aria-labelledby="confirm-title">
          <h2 id="confirm-title" class="mb-2 text-lg font-semibold text-white">{{ c.title }}</h2>
          <p class="mb-5 text-sm whitespace-pre-line text-slate-300">{{ c.message }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="adm-btn" (click)="confirm.close(false)">Cancelar</button>
            <button type="button" class="adm-btn" [class.adm-btn-danger]="c.danger"
                    [class.adm-btn-primary]="!c.danger" (click)="confirm.close(true)">
              {{ c.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);
}
