import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {ChangeFreq, Settings, SitemapPreview} from '../core/models';
import {SettingsApi} from '../core/settings';
import {ToastService} from '../ui/toast';
import {ChipsInputComponent, LocalizedInputComponent} from '../ui/fields';
import {MediaFieldComponent} from '../ui/media';

@Component({
  selector: 'app-admin-seo',
  imports: [DatePipe, FormsModule, LocalizedInputComponent, ChipsInputComponent, MediaFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './seo.html',
})
export class SeoComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly settings = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  readonly s = signal<Settings | null>(null);
  readonly preview = signal<SitemapPreview | null>(null);
  readonly freqs: ChangeFreq[] = ['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never'];

  async ngOnInit(): Promise<void> {
    try {
      this.s.set(await this.settings.all());
      await this.refreshPreview();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async refreshPreview(): Promise<void> {
    this.preview.set(await this.api.get<SitemapPreview>('/admin/sitemap/preview'));
  }

  addUrl(): void {
    this.s()!.sitemap.extraUrls.push({path: '/', changefreq: 'monthly', priority: 0.5});
    this.s.set({...this.s()!});
  }

  removeUrl(i: number): void {
    this.s()!.sitemap.extraUrls.splice(i, 1);
    this.s.set({...this.s()!});
  }

  async saveSeo(): Promise<void> {
    try {
      await this.settings.save('seo', this.s()!.seo);
      this.toast.success('SEO salvo');
      await this.refreshPreview();
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  /** Salva e gera de novo: o sitemap é sempre montado a partir do conteúdo atual. */
  async saveSitemap(): Promise<void> {
    const sm = this.s()!.sitemap;
    sm.priority = Number(sm.priority);
    sm.extraUrls.forEach(u => (u.priority = Number(u.priority)));
    try {
      await this.settings.save('sitemap', sm);
      await this.refreshPreview();
      this.toast.success('Sitemap e robots.txt atualizados');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast.info('Copiado');
  }
}
