import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { Api } from '@/app/core/api/api';
import type { ContactMessage, MessageStatus } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';

type Severity = 'danger' | 'secondary' | 'info' | 'warn';

@Component({
    selector: 'app-messages',
    standalone: true,
    imports: [DatePipe, FormsModule, ButtonModule, SelectButtonModule, TagModule, PaginatorModule],
    template: `
        <div class="card">
            <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div>
                    <div class="font-semibold text-xl">Mensagens</div>
                    <small class="text-muted-color">Recebidas pelo formulário de contato do site · {{ total() }} mensagem(ns), {{ unread() }} nova(s)</small>
                </div>
                <p-selectbutton [options]="filters" optionLabel="label" optionValue="value" [ngModel]="status()" (ngModelChange)="setStatus($event)" [allowEmpty]="false" size="small" ariaLabel="Filtro" />
            </div>

            <div class="flex flex-col gap-4">
                @for (m of items(); track m.id) {
                    <article class="border rounded-border p-4" [class]="m.status === 'NEW' ? 'border-primary' : 'border-surface'">
                        <header class="flex flex-wrap items-center gap-3 mb-2">
                            <strong>{{ m.name }}</strong>
                            <a class="text-primary hover:underline" [href]="'mailto:' + m.email">{{ m.email }}</a>
                            <p-tag [value]="labels[m.status]" [severity]="severity[m.status]" />
                            <span class="ml-auto text-sm text-muted-color">{{ m.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
                        </header>
                        @if (m.subject) {
                            <p class="font-medium mb-1 mt-0">{{ m.subject }}</p>
                        }
                        <p class="whitespace-pre-line m-0">{{ m.message }}</p>
                        <footer class="flex flex-wrap gap-2 mt-4">
                            @if (m.status !== 'READ') {
                                <p-button label="Marcar como lida" icon="pi pi-check" size="small" [outlined]="true" (onClick)="setMessage(m, 'READ')" />
                            }
                            @if (m.status !== 'ARCHIVED') {
                                <p-button label="Arquivar" icon="pi pi-inbox" size="small" severity="secondary" [outlined]="true" (onClick)="setMessage(m, 'ARCHIVED')" />
                            }
                            @if (m.status !== 'SPAM') {
                                <p-button label="Spam" icon="pi pi-ban" size="small" severity="warn" [outlined]="true" (onClick)="setMessage(m, 'SPAM')" />
                            }
                            <p-button label="Excluir" icon="pi pi-trash" size="small" severity="danger" [text]="true" (onClick)="remove(m)" />
                        </footer>
                    </article>
                } @empty {
                    <p class="py-10 text-center text-muted-color">Nenhuma mensagem.</p>
                }
            </div>

            @if (total() > pageSize) {
                <p-paginator [first]="(page() - 1) * pageSize" [rows]="pageSize" [totalRecords]="total()" (onPageChange)="go($event)" styleClass="mt-4" />
            }
        </div>
    `
})
export class MessagesPage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly pageSize = 20;
    readonly items = signal<ContactMessage[]>([]);
    readonly total = signal(0);
    readonly unread = signal(0);
    readonly page = signal(1);
    readonly status = signal<MessageStatus | 'ALL'>('ALL');
    readonly filters: { label: string; value: MessageStatus | 'ALL' }[] = [
        { label: 'Entrada', value: 'ALL' },
        { label: 'Novas', value: 'NEW' },
        { label: 'Lidas', value: 'READ' },
        { label: 'Arquivadas', value: 'ARCHIVED' },
        { label: 'Spam', value: 'SPAM' }
    ];
    readonly labels: Record<MessageStatus, string> = { NEW: 'nova', READ: 'lida', ARCHIVED: 'arquivada', SPAM: 'spam' };
    readonly severity: Record<MessageStatus, Severity> = { NEW: 'danger', READ: 'secondary', ARCHIVED: 'info', SPAM: 'warn' };

    async ngOnInit(): Promise<void> {
        await this.load();
    }

    async load(): Promise<void> {
        try {
            const s = this.status();
            const res = await this.api.get('/api/admin/messages', { query: { status: s === 'ALL' ? undefined : s, page: this.page(), pageSize: this.pageSize } });

            this.items.set(res.items);
            this.total.set(res.total);
            this.unread.set(res.unread);
        } catch (err) {
            this.notify.error(err);
        }
    }

    setStatus(s: MessageStatus | 'ALL'): void {
        this.status.set(s);
        this.page.set(1);
        void this.load();
    }

    go(e: PaginatorState): void {
        this.page.set((e.page ?? 0) + 1);
        void this.load();
    }

    async setMessage(m: ContactMessage, status: MessageStatus): Promise<void> {
        try {
            await this.api.patch('/api/admin/messages/{id}', { status }, { path: { id: m.id } });
            await this.load();
        } catch (err) {
            this.notify.error(err);
        }
    }

    async remove(m: ContactMessage): Promise<void> {
        if (!(await this.notify.confirm(`Excluir a mensagem de ${m.name}?`, { accept: 'Excluir' }))) return;

        try {
            await this.api.delete('/api/admin/messages/{id}', { path: { id: m.id } });
            await this.load();
        } catch (err) {
            this.notify.error(err);
        }
    }
}
