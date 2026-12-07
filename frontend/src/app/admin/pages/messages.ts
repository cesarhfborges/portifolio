import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {AdminApi, errorMessage} from '../core/api';
import {ContactMessage, MessageStatus} from '../core/models';
import {ToastService} from '../ui/toast';
import {ConfirmService} from '../ui/confirm';

@Component({
  selector: 'app-admin-messages',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-1 text-2xl font-semibold text-white">Mensagens</h1>
    <p class="mb-4 text-sm text-slate-400">Recebidas pelo formulário de contato do site.</p>
    <div class="mb-4 flex flex-wrap gap-2">
      @for (f of filters; track f.label) {
        <button type="button" class="adm-btn adm-btn-sm" [class.adm-btn-primary]="status() === f.value"
                (click)="setStatus(f.value)">{{ f.label }}</button>
      }
      <span class="ml-auto self-center text-sm text-slate-400">{{ total() }} mensagem(ns) · {{ unread() }}
        nova(s)</span>
    </div>
    <div class="space-y-3">
      @for (m of items(); track m.id) {
        <article class="adm-card p-4" [class.border-pink-500/60]="m.status === 'NEW'">
          <header class="mb-2 flex flex-wrap items-center gap-2">
            <strong class="text-white">{{ m.name }}</strong>
            <a class="text-sm text-sky-300 hover:underline" [href]="'mailto:' + m.email">{{ m.email }}</a>
            <span class="adm-badge" [class]="badge[m.status]">{{ labels[m.status] }}</span>
            <span class="ml-auto text-xs text-slate-500">{{ m.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
          </header>
          @if (m.subject) {
            <p class="mb-1 text-sm font-medium text-slate-200">{{ m.subject }}</p>
          }
          <p class="text-sm whitespace-pre-line text-slate-300">{{ m.message }}</p>
          <footer class="mt-3 flex flex-wrap gap-2">
            @if (m.status !== 'READ') {
              <button type="button" class="adm-btn adm-btn-sm" (click)="setMessage(m, 'READ')">Marcar como lida</button>
            }
            @if (m.status !== 'ARCHIVED') {
              <button type="button" class="adm-btn adm-btn-sm" (click)="setMessage(m, 'ARCHIVED')">Arquivar</button>
            }
            @if (m.status !== 'SPAM') {
              <button type="button" class="adm-btn adm-btn-sm" (click)="setMessage(m, 'SPAM')">Spam</button>
            }
            <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" (click)="remove(m)">Excluir</button>
          </footer>
        </article>
      } @empty {
        <p class="adm-card py-10 text-center text-slate-400">Nenhuma mensagem.</p>
      }
    </div>
    @if (total() > pageSize) {
      <div class="mt-4 flex justify-center gap-2">
        <button type="button" class="adm-btn adm-btn-sm" [disabled]="page() === 1" (click)="go(page() - 1)">←</button>
        <span class="self-center text-sm text-slate-400">página {{ page() }}</span>
        <button type="button" class="adm-btn adm-btn-sm" [disabled]="page() * pageSize >= total()"
                (click)="go(page() + 1)">→</button>
      </div>
    }
  `,
})
export class MessagesComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  readonly pageSize = 20;
  readonly items = signal<ContactMessage[]>([]);
  readonly total = signal(0);
  readonly unread = signal(0);
  readonly page = signal(1);
  readonly status = signal<MessageStatus | undefined>(undefined);
  readonly filters: {label: string; value: MessageStatus | undefined}[] = [
    {label: 'Caixa de entrada', value: undefined}, {label: 'Novas', value: 'NEW'}, {label: 'Lidas', value: 'READ'},
    {label: 'Arquivadas', value: 'ARCHIVED'}, {label: 'Spam', value: 'SPAM'},
  ];
  readonly labels: Record<MessageStatus, string> = {NEW: 'nova', READ: 'lida', ARCHIVED: 'arquivada', SPAM: 'spam'};
  readonly badge: Record<MessageStatus, string> = {
    NEW: 'border-pink-500/60 text-pink-300', READ: 'border-slate-600 text-slate-400',
    ARCHIVED: 'border-sky-600/60 text-sky-300', SPAM: 'border-amber-600/60 text-amber-300',
  };

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    try {
      const res = await this.api.get<{items: ContactMessage[]; total: number; unread: number}>('/admin/messages',
        {status: this.status(), page: this.page(), pageSize: this.pageSize});
      this.items.set(res.items);
      this.total.set(res.total);
      this.unread.set(res.unread);
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  setStatus(s: MessageStatus | undefined): void {
    this.status.set(s);
    this.page.set(1);
    void this.load();
  }

  go(page: number): void {
    this.page.set(page);
    void this.load();
  }

  async setMessage(m: ContactMessage, status: MessageStatus): Promise<void> {
    try {
      await this.api.patch(`/admin/messages/${m.id}`, {status});
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async remove(m: ContactMessage): Promise<void> {
    if (!(await this.confirm.ask(`Excluir a mensagem de ${m.name}?`, {confirmLabel: 'Excluir'}))) return;
    try {
      await this.api.delete(`/admin/messages/${m.id}`);
      await this.load();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
