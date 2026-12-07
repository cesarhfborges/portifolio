import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToolbarModule } from 'primeng/toolbar';
import { Api } from '@/app/core/api/api';
import type { UserRow } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';

@Component({
    selector: 'app-users',
    standalone: true,
    imports: [DatePipe, FormsModule, RouterLink, TableModule, ButtonModule, DialogModule, InputTextModule, PasswordModule, TagModule, ToolbarModule],
    template: `
        <div class="card">
            <p-toolbar styleClass="mb-6">
                <ng-template #start>
                    <div>
                        <div class="font-semibold text-xl">Usuários e sessões</div>
                        <small class="text-muted-color">Todos os usuários têm acesso completo ao painel. Abra um usuário para ver e encerrar as sessões ativas.</small>
                    </div>
                </ng-template>
                <ng-template #end>
                    <p-button label="Novo usuário" icon="pi pi-plus" (onClick)="creating.set(true)" />
                </ng-template>
            </p-toolbar>

            <p-table [value]="users()" dataKey="id" [rowHover]="true" [loading]="loading()" [tableStyle]="{ 'min-width': '48rem' }">
                <ng-template #header>
                    <tr>
                        <th>Usuário</th>
                        <th>Último login</th>
                        <th>Sessões ativas</th>
                        <th>Situação</th>
                        <th style="width: 6rem"></th>
                    </tr>
                </ng-template>
                <ng-template #body let-u>
                    <tr>
                        <td>
                            <a [routerLink]="['/users', u.id]" class="font-medium text-color hover:text-primary">{{ u.name }}</a>
                            @if (u.isCurrentUser) {
                                <p-tag value="você" severity="info" styleClass="ml-2" />
                            }
                            <div class="text-sm text-muted-color">{{ u.email }}</div>
                        </td>
                        <td>{{ u.lastLoginAt ? (u.lastLoginAt | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                        <td>{{ u.activeSessions }}</td>
                        <td>
                            @if (u.lockedUntil) {
                                <p-tag severity="warn" [value]="'bloqueado até ' + (u.lockedUntil | date: 'HH:mm')" />
                            } @else {
                                <p-tag severity="success" value="ativo" />
                            }
                        </td>
                        <td class="text-right"><p-button icon="pi pi-chevron-right" [rounded]="true" [text]="true" [routerLink]="['/users', u.id]" ariaLabel="Abrir" /></td>
                    </tr>
                </ng-template>
            </p-table>
        </div>

        <p-dialog [(visible)]="creatingModel" [modal]="true" header="Novo usuário" [style]="{ width: 'min(30rem, 96vw)' }">
            <form id="new-user" class="flex flex-col gap-5" (ngSubmit)="create()" #f="ngForm">
                <div class="flex flex-col gap-2">
                    <label for="nu-name" class="font-medium">Nome</label>
                    <input pInputText id="nu-name" name="name" required [(ngModel)]="draft.name" />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="nu-email" class="font-medium">E-mail (login)</label>
                    <input pInputText id="nu-email" type="email" name="email" required email [(ngModel)]="draft.email" />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="nu-pass" class="font-medium">Senha inicial</label>
                    <p-password inputId="nu-pass" name="password" required [minlength]="8" autocomplete="new-password" [(ngModel)]="draft.password" [toggleMask]="true" [fluid]="true" appendTo="body" />
                    <small class="text-muted-color">Mínimo de 8 caracteres.</small>
                </div>
            </form>
            <ng-template #footer>
                <p-button label="Cancelar" severity="secondary" [text]="true" (onClick)="creating.set(false)" />
                <p-button label="Criar" icon="pi pi-check" type="submit" form="new-user" [disabled]="!!f.invalid || draft.password.length < 8" />
            </ng-template>
        </p-dialog>
    `
})
export class UsersPage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly users = signal<UserRow[]>([]);
    readonly loading = signal(true);
    readonly creating = signal(false);
    draft = { name: '', email: '', password: '' };

    get creatingModel(): boolean {
        return this.creating();
    }

    set creatingModel(v: boolean) {
        this.creating.set(v);
    }

    async ngOnInit(): Promise<void> {
        await this.load();
    }

    private async load(): Promise<void> {
        try {
            this.users.set(await this.api.get('/api/admin/users'));
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.loading.set(false);
        }
    }

    async create(): Promise<void> {
        try {
            await this.api.post('/api/admin/users', { ...this.draft, email: this.draft.email.trim() });
            this.notify.success('Usuário criado');
            this.draft = { name: '', email: '', password: '' };
            this.creating.set(false);
            await this.load();
        } catch (err) {
            this.notify.error(err);
        }
    }
}
