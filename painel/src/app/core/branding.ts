import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from './api/api';
import type { PublicSite } from './api/types';

/**
 * Identidade do site e aparência do painel (GET /api/public/site, sem login).
 * Carregada uma vez; `reload()` depois de salvar em Configurações.
 */
@Injectable({ providedIn: 'root' })
export class Branding {
    private readonly api = inject(Api);
    private loading: Promise<PublicSite | null> | null = null;

    readonly site = signal<PublicSite | null>(null);
    readonly brand = computed(() => this.site()?.branding ?? null);
    readonly name = computed(() => this.brand()?.siteName ?? 'Portfólio');
    /** logo enviado ou, na falta dele, o ícone do site */
    readonly logo = computed(() => this.brand()?.logoUrl || this.brand()?.iconUrl || null);

    load(): Promise<PublicSite | null> {
        this.loading ??= this.api
            .get('/api/public/site')
            .then((site) => {
                this.site.set(site);
                this.applyIcons(site.branding.iconsVersion);
                return site;
            })
            .catch(() => {
                this.loading = null; // tenta de novo na próxima
                return null;
            });
        return this.loading;
    }

    /** Favicon e ícone do iPhone do painel = os do site (versão na URL para furar o cache). */
    private applyIcons(version: string): void {
        const v = version ? `?v=${encodeURIComponent(version)}` : '';
        const link = (rel: string, href: string, extra: Record<string, string> = {}) => {
            const selector = `link[rel="${rel}"]${extra['sizes'] ? `[sizes="${extra['sizes']}"]` : ''}`;
            let el = document.head.querySelector<HTMLLinkElement>(selector);
            if (!el) {
                el = document.createElement('link');
                el.rel = rel;
                for (const [k, val] of Object.entries(extra)) el.setAttribute(k, val);
                document.head.appendChild(el);
            }
            el.href = href;
        };
        link('icon', `/favicon.ico${v}`, { sizes: '48x48' });
        link('icon', `/icons/icon-32.png${v}`, { sizes: '32x32', type: 'image/png' });
        link('apple-touch-icon', `/icons/apple-touch-icon.png${v}`);
    }

    reload(): Promise<PublicSite | null> {
        this.loading = null;
        return this.load();
    }
}
