import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Api } from '@/app/core/api/api';
import type { Settings, SitemapPreview, SitemapSettings } from '@/app/core/api/types';
import { SettingsApi } from '@/app/core/api/settings';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput, LocalizedInput } from '@/app/core/ui/fields';
import { MediaField } from '@/app/core/media/media';

type ChangeFreq = SitemapSettings['changefreq'];

@Component({
    selector: 'app-seo',
    standalone: true,
    imports: [DatePipe, FormsModule, ButtonModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, TextareaModule, ToggleSwitchModule, LocalizedInput, ChipsInput, MediaField],
    templateUrl: './seo.html'
})
export class SeoPage implements OnInit {
    private readonly api = inject(Api);
    private readonly settings = inject(SettingsApi);
    private readonly notify = inject(Notify);
    readonly s = signal<Settings | null>(null);
    readonly preview = signal<SitemapPreview | null>(null);
    readonly freqs: { value: ChangeFreq; label: string }[] = [
        { value: 'always', label: 'sempre' },
        { value: 'hourly', label: 'a cada hora' },
        { value: 'daily', label: 'diária' },
        { value: 'weekly', label: 'semanal' },
        { value: 'monthly', label: 'mensal' },
        { value: 'yearly', label: 'anual' },
        { value: 'never', label: 'nunca' }
    ];

    async ngOnInit(): Promise<void> {
        try {
            this.s.set(await this.settings.all());
            await this.refreshPreview();
        } catch (err) {
            this.notify.error(err);
        }
    }

    async refreshPreview(): Promise<void> {
        this.preview.set(await this.api.get('/api/admin/sitemap/preview'));
    }

    addUrl(): void {
        const st = this.s();

        if (!st) return;
        st.sitemap.extraUrls = [...st.sitemap.extraUrls, { path: '/', changefreq: 'monthly', priority: 0.5 }];
        this.s.set({ ...st });
    }

    removeUrl(i: number): void {
        const st = this.s();

        if (!st) return;
        st.sitemap.extraUrls = st.sitemap.extraUrls.filter((_, idx) => idx !== i);
        this.s.set({ ...st });
    }

    async saveSeo(): Promise<void> {
        try {
            await this.settings.save('seo', this.s()!.seo);
            this.notify.success('SEO salvo');
            await this.refreshPreview();
        } catch (err) {
            this.notify.error(err);
        }
    }

    /** Salva e gera de novo: o sitemap é sempre montado a partir do conteúdo atual. */
    async saveSitemap(): Promise<void> {
        try {
            await this.settings.save('sitemap', this.s()!.sitemap);
            await this.refreshPreview();
            this.notify.success('Sitemap e robots.txt atualizados');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async copy(text: string): Promise<void> {
        await navigator.clipboard.writeText(text);
        this.notify.info('Copiado');
    }
}
