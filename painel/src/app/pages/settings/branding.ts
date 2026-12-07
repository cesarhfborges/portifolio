import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { InputTextModule } from 'primeng/inputtext';
import { Api } from '@/app/core/api/api';
import type { BrandingSettings } from '@/app/core/api/types';
import { Branding } from '@/app/core/branding';
import { MediaField } from '@/app/core/media/media';
import { Notify } from '@/app/core/ui/notify';

type BrandingForm = Omit<BrandingSettings, 'iconsVersion'>;

/** Identidade do site (nome, logo, ícones/manifest) e aparência do painel. */
@Component({
    selector: 'app-branding-settings',
    standalone: true,
    imports: [FormsModule, ButtonModule, ColorPickerModule, InputTextModule, MediaField],
    template: `
        @if (form(); as f) {
            <div class="card mb-0! flex flex-col gap-5">
                <div class="font-semibold text-xl">Identidade do site</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div class="flex flex-col gap-2">
                        <label for="br-name" class="font-medium">Nome do site</label>
                        <input pInputText id="br-name" [(ngModel)]="f.siteName" maxlength="60" [placeholder]="defaultName()" />
                        <small class="text-muted-color">Painel e instalação como app. Vazio = nome do SEO.</small>
                    </div>
                    <div class="flex flex-col gap-2">
                        <label for="br-short" class="font-medium">Nome curto</label>
                        <input pInputText id="br-short" [(ngModel)]="f.shortName" maxlength="30" placeholder="Ex.: César" />
                        <small class="text-muted-color">Aparece embaixo do ícone na tela do celular (até ~12 letras).</small>
                    </div>
                </div>
                <app-media-field label="Logo" preset="brandLogo" hint="Navbar do site, login e topo do painel. Vazio = usa o ícone." [(value)]="logo" />
                <app-media-field label="Ícone do site (quadrado, mín. 512×512)" preset="favicon"
                    hint="Gera favicon.ico, ícones para iPhone/Android e o manifest. PNG com transparência ou SVG." [(value)]="icon" />
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div class="flex flex-col gap-2">
                        <span class="font-medium">Cor da barra do navegador</span>
                        <div class="flex items-center gap-3">
                            <p-colorpicker [(ngModel)]="f.themeColor" appendTo="body" />
                            <input pInputText class="font-mono w-32" [(ngModel)]="f.themeColor" aria-label="Cor da barra (hex)" />
                        </div>
                    </div>
                    <div class="flex flex-col gap-2">
                        <span class="font-medium">Fundo do ícone e da abertura</span>
                        <div class="flex items-center gap-3">
                            <p-colorpicker [(ngModel)]="f.backgroundColor" appendTo="body" />
                            <input pInputText class="font-mono w-32" [(ngModel)]="f.backgroundColor" aria-label="Cor de fundo (hex)" />
                        </div>
                    </div>
                </div>
                <div class="flex flex-col gap-2 border-t border-surface pt-4">
                    <span class="font-medium">Ícones gerados</span>
                    <div class="flex flex-wrap items-end gap-5">
                        @for (i of previews; track i.file) {
                            <figure class="flex flex-col items-center gap-1 m-0">
                                <img [src]="'/icons/' + i.file + '?v=' + version()" [width]="i.show" [height]="i.show" [alt]="i.label" class="checker" [class.rounded-full]="i.round" [class.rounded-xl]="i.file === 'apple-touch-icon.png'" />
                                <figcaption class="text-xs text-muted-color">{{ i.label }}</figcaption>
                            </figure>
                        }
                        <figure class="flex flex-col items-center gap-1 m-0">
                            <img [src]="'/favicon.ico?v=' + version()" width="32" height="32" alt="favicon.ico" class="checker" />
                            <figcaption class="text-xs text-muted-color">favicon.ico</figcaption>
                        </figure>
                    </div>
                    <small class="text-muted-color">Manifest em <a href="/manifest.webmanifest" target="_blank" rel="noopener" class="text-primary">/manifest.webmanifest</a>.</small>
                </div>
                <div class="flex justify-end mt-auto"><p-button label="Salvar identidade" icon="pi pi-check" [loading]="busy()" (onClick)="save()" /></div>
            </div>

            <div class="card mb-0! flex flex-col gap-5">
                <div class="font-semibold text-xl">Aparência do painel</div>
                <small class="text-muted-color -mt-3">Tudo opcional: vazio mantém o padrão.</small>
                <app-media-field label="Imagem de fundo do login" preset="background" [(value)]="loginBackground" />
                <div class="flex flex-col gap-2">
                    <label for="br-lt" class="font-medium">Título do login</label>
                    <input pInputText id="br-lt" [(ngModel)]="f.admin.loginTitle" maxlength="80" [placeholder]="f.siteName || defaultName()" />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="br-ls" class="font-medium">Subtítulo do login</label>
                    <input pInputText id="br-ls" [(ngModel)]="f.admin.loginSubtitle" maxlength="160" placeholder="Entre para continuar" />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="br-ft" class="font-medium">Texto do rodapé</label>
                    <input pInputText id="br-ft" [(ngModel)]="f.admin.footerText" maxlength="160" [placeholder]="'Painel · ' + (f.siteName || defaultName())" />
                </div>
                <div class="flex justify-end mt-auto"><p-button label="Salvar aparência do painel" icon="pi pi-check" [loading]="busy()" (onClick)="save()" /></div>
            </div>
        }
    `
})
export class BrandingSettingsCard implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    private readonly branding = inject(Branding);

    readonly form = signal<BrandingForm | null>(null);
    readonly version = signal('');
    readonly defaultName = signal('');
    readonly busy = signal(false);
    readonly previews = [
        { file: 'icon-32.png', label: '32 px', show: 32, round: false },
        { file: 'apple-touch-icon.png', label: 'iPhone', show: 60, round: false },
        { file: 'icon-192.png', label: 'Android', show: 64, round: false },
        { file: 'icon-maskable-512.png', label: 'Maskable', show: 64, round: true }
    ];

    // MediaField trabalha com string | null; o backend usa '' para "vazio"
    get logo(): string | null {
        return this.form()?.logoUrl || null;
    }
    set logo(v: string | null) {
        this.form()!.logoUrl = v ?? '';
    }
    get icon(): string | null {
        return this.form()?.iconUrl || null;
    }
    set icon(v: string | null) {
        this.form()!.iconUrl = v ?? '';
    }
    get loginBackground(): string | null {
        return this.form()?.admin.loginBackgroundUrl || null;
    }
    set loginBackground(v: string | null) {
        this.form()!.admin.loginBackgroundUrl = v ?? '';
    }

    async ngOnInit(): Promise<void> {
        try {
            const [settings] = await Promise.all([this.api.get('/api/admin/settings'), this.branding.load()]);
            this.apply(settings.branding);
            this.defaultName.set(settings.seo.siteName['pt-BR'] || 'Portfólio');
        } catch (err) {
            this.notify.error(err);
        }
    }

    private apply(b: BrandingSettings): void {
        const { iconsVersion, ...form } = b;
        this.version.set(iconsVersion);
        this.form.set({ ...form, admin: { ...form.admin } });
    }

    async save(): Promise<void> {
        const f = this.form();
        if (!f) return;
        this.busy.set(true);
        try {
            this.apply(await this.api.put('/api/admin/branding', f));
            await this.branding.reload();
            this.notify.success('Identidade salva');
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.busy.set(false);
        }
    }
}
