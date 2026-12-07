import { inject, Injectable } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { errorMessage } from '../api/api';

/** Avisos (p-toast) e confirmações (p-confirmdialog) com o mesmo jeito em todas as telas. */
@Injectable({ providedIn: 'root' })
export class Notify {
    private readonly messages = inject(MessageService);
    private readonly confirmation = inject(ConfirmationService);

    success(detail: string, summary = 'Pronto'): void {
        this.messages.add({ severity: 'success', summary, detail, life: 3500 });
    }

    info(detail: string, summary = 'Aviso'): void {
        this.messages.add({ severity: 'info', summary, detail, life: 4000 });
    }

    error(err: unknown, summary = 'Erro'): void {
        this.messages.add({ severity: 'error', summary, detail: errorMessage(err), life: 7000 });
    }

    /** Pergunta antes de uma ação; resolve true ao confirmar. */
    confirm(message: string, opts: { header?: string; accept?: string; danger?: boolean } = {}): Promise<boolean> {
        return new Promise((resolve) => {
            this.confirmation.confirm({
                message,
                header: opts.header ?? 'Confirmar',
                icon: opts.danger === false ? 'pi pi-question-circle' : 'pi pi-exclamation-triangle',
                acceptLabel: opts.accept ?? 'Confirmar',
                rejectLabel: 'Cancelar',
                acceptButtonProps: { severity: opts.danger === false ? 'primary' : 'danger' },
                rejectButtonProps: { severity: 'secondary', outlined: true },
                accept: () => resolve(true),
                reject: () => resolve(false)
            });
        });
    }
}
