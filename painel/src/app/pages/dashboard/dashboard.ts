import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { Api } from '@/app/core/api/api';
import type { Dashboard as DashboardData } from '@/app/core/api/types';
import { Auth } from '@/app/core/auth/auth';
import { Notify } from '@/app/core/ui/notify';

type CountKey = keyof DashboardData['counts'];

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [RouterLink, DatePipe, TagModule, SkeletonModule],
    template: `
        <div class="grid grid-cols-12 gap-8">
            <div class="col-span-12">
                <h1 class="text-2xl font-semibold m-0">Olá, {{ auth.user()?.name }}</h1>
                <p class="text-muted-color mt-1">Resumo do conteúdo do portfólio.</p>
            </div>

            @for (c of cards; track c.key) {
                <a [routerLink]="c.link" class="col-span-12 sm:col-span-6 xl:col-span-3 card mb-0! hover:shadow-md transition-shadow no-underline">
                    <div class="flex justify-between">
                        <div>
                            <span class="block text-muted-color font-medium mb-3">{{ c.label }}</span>
                            @if (data(); as d) {
                                <div class="text-surface-900 dark:text-surface-0 font-medium text-2xl">{{ d.counts[c.key] || 0 }}</div>
                            } @else {
                                <p-skeleton width="3rem" height="2rem" />
                            }
                        </div>
                        <div class="flex items-center justify-center rounded-border" [class]="c.bg" style="width: 2.5rem; height: 2.5rem">
                            <i class="pi text-xl!" [class]="c.icon + ' ' + c.fg"></i>
                        </div>
                    </div>
                </a>
            }

            <a routerLink="/messages" class="col-span-12 md:col-span-6 card mb-0! flex items-center justify-between no-underline hover:shadow-md transition-shadow">
                <span class="font-medium">Mensagens não lidas</span>
                <p-tag [value]="'' + (data()?.unreadMessages ?? '…')" [severity]="data()?.unreadMessages ? 'danger' : 'secondary'" [rounded]="true" />
            </a>
            <a routerLink="/security" class="col-span-12 md:col-span-6 card mb-0! flex items-center justify-between no-underline hover:shadow-md transition-shadow">
                <span class="font-medium">IPs bloqueados pelo rate limit agora</span>
                <p-tag [value]="'' + (data()?.blockedIps ?? '…')" [severity]="data()?.blockedIps ? 'warn' : 'secondary'" [rounded]="true" />
            </a>

            <div class="col-span-12 card">
                <div class="flex items-center justify-between mb-4">
                    <div class="font-semibold text-xl">Atividade recente</div>
                    <a routerLink="/audit" class="text-primary font-medium">Ver tudo</a>
                </div>
                <ul class="list-none p-0 m-0">
                    @for (a of data()?.recentActivity ?? []; track a.id) {
                        <li class="flex flex-wrap items-center gap-3 py-3 border-b border-surface last:border-0">
                            <p-tag [value]="a.action" severity="secondary" styleClass="font-mono" />
                            <span>{{ a.entity }}</span>
                            <span class="text-muted-color">por {{ a.user?.name ?? 'sistema' }}</span>
                            <span class="ml-auto text-sm text-muted-color">{{ a.createdAt | date: 'dd/MM HH:mm' }}</span>
                        </li>
                    } @empty {
                        <li class="py-3 text-muted-color">{{ data() ? 'Nada ainda.' : 'Carregando…' }}</li>
                    }
                </ul>
            </div>
        </div>
    `
})
export class Dashboard implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly auth = inject(Auth);
    readonly data = signal<DashboardData | null>(null);
    readonly cards: { key: CountKey; label: string; link: string; icon: string; bg: string; fg: string }[] = [
        { key: 'experiences', label: 'Experiências', link: '/content/experiences', icon: 'pi-briefcase', bg: 'bg-blue-100 dark:bg-blue-400/10', fg: 'text-blue-500' },
        { key: 'educations', label: 'Cursos', link: '/content/educations', icon: 'pi-book', bg: 'bg-orange-100 dark:bg-orange-400/10', fg: 'text-orange-500' },
        { key: 'skills', label: 'Skills', link: '/content/skills', icon: 'pi-star', bg: 'bg-cyan-100 dark:bg-cyan-400/10', fg: 'text-cyan-500' },
        { key: 'projects', label: 'Projetos', link: '/content/projects', icon: 'pi-folder', bg: 'bg-purple-100 dark:bg-purple-400/10', fg: 'text-purple-500' },
        { key: 'socialLinks', label: 'Links sociais', link: '/content/social-links', icon: 'pi-share-alt', bg: 'bg-green-100 dark:bg-green-400/10', fg: 'text-green-500' },
        { key: 'media', label: 'Arquivos de mídia', link: '/media', icon: 'pi-images', bg: 'bg-pink-100 dark:bg-pink-400/10', fg: 'text-pink-500' },
        { key: 'uiStrings', label: 'Textos (por idioma)', link: '/ui-strings', icon: 'pi-language', bg: 'bg-yellow-100 dark:bg-yellow-400/10', fg: 'text-yellow-600' },
        { key: 'users', label: 'Usuários', link: '/users', icon: 'pi-users', bg: 'bg-slate-100 dark:bg-slate-400/10', fg: 'text-slate-500' }
    ];

    async ngOnInit(): Promise<void> {
        try {
            this.data.set(await this.api.get('/api/admin/dashboard'));
        } catch (err) {
            this.notify.error(err);
        }
    }
}
