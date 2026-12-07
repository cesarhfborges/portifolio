import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { ColorPickerModule } from 'primeng/colorpicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import type { Settings } from '@/app/core/api/types';
import { SettingsApi, SettingsKey } from '@/app/core/api/settings';
import { Notify } from '@/app/core/ui/notify';
import { LocalizedInput } from '@/app/core/ui/fields';
import { SmtpSettings, TurnstileSettings } from './integrations';
import { BrandingSettingsCard } from './branding';
import { PanelThemeSettings } from './panel-theme';

@Component({
    selector: 'app-settings',
    standalone: true,
    imports: [FormsModule, ButtonModule, ColorPickerModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, ToggleSwitchModule, LocalizedInput, SmtpSettings, TurnstileSettings, BrandingSettingsCard, PanelThemeSettings],
    template: `
        @if (s(); as st) {
            <div class="grid grid-cols-1 xl:grid-cols-2 gap-8">
                <app-branding-settings class="contents" />
                <app-panel-theme-settings />
                <div class="card mb-0! flex flex-col gap-5">
                    <div class="font-semibold text-xl">Recursos do site</div>
                    @for (t of featureToggles; track t.key) {
                        <div class="flex items-center gap-3">
                            <p-toggleswitch [inputId]="'ft-' + t.key" [(ngModel)]="st.features[t.key]" />
                            <label [for]="'ft-' + t.key">{{ t.label }}</label>
                        </div>
                    }
                    @if (st.features.maintenanceMode) {
                        <p-message severity="warn" icon="pi pi-exclamation-triangle" text="Com o modo manutenção ligado, visitantes veem só a mensagem abaixo (e buscadores recebem 503, sem perder posição). Logado no painel, você continua vendo o site, com um aviso no topo." />
                    }
                    <app-localized-input label="Mensagem de manutenção" [multiline]="true" [(value)]="st.features.maintenanceMessage" />
                    <div class="flex justify-end mt-auto"><p-button label="Salvar recursos" icon="pi pi-check" (onClick)="save('features')" /></div>
                </div>

                <div class="card mb-0! flex flex-col gap-5">
                    <div class="font-semibold text-xl">Aparência do site</div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div class="flex flex-col gap-2">
                            <span class="font-medium">Cor principal</span>
                            <div class="flex items-center gap-3">
                                <p-colorpicker [(ngModel)]="st.theme.primaryColor" appendTo="body" />
                                <input pInputText class="font-mono w-32" [(ngModel)]="st.theme.primaryColor" aria-label="Cor principal (hex)" />
                            </div>
                        </div>
                        <div class="flex flex-col gap-2">
                            <span class="font-medium">Cor de destaque</span>
                            <div class="flex items-center gap-3">
                                <p-colorpicker [(ngModel)]="st.theme.accentColor" appendTo="body" />
                                <input pInputText class="font-mono w-32" [(ngModel)]="st.theme.accentColor" aria-label="Cor de destaque (hex)" />
                            </div>
                        </div>
                        <div class="flex flex-col gap-2">
                            <label for="dl" class="font-medium">Idioma padrão</label>
                            <p-select inputId="dl" [options]="locales" optionLabel="label" optionValue="value" [(ngModel)]="st.theme.defaultLocale" [fluid]="true" />
                        </div>
                    </div>
                    <div class="flex justify-end mt-auto"><p-button label="Salvar aparência" icon="pi pi-check" (onClick)="save('theme')" /></div>
                </div>

                <div class="card mb-0! flex flex-col gap-5">
                    <div class="font-semibold text-xl">Contato</div>
                    <div class="flex items-center gap-3">
                        <p-toggleswitch inputId="fe" [(ngModel)]="st.contact.formEnabled" />
                        <label for="fe">Formulário de contato ativo</label>
                    </div>
                    <div class="flex flex-col gap-2">
                        <label for="ne" class="font-medium">E-mail para avisos de nova mensagem</label>
                        <input pInputText id="ne" type="email" [(ngModel)]="st.contact.notifyEmail" />
                        <small class="text-muted-color">Só é usado se o e-mail (SMTP) abaixo estiver ativo.</small>
                    </div>
                    <div class="flex justify-end mt-auto"><p-button label="Salvar contato" icon="pi pi-check" (onClick)="save('contact')" /></div>
                </div>

                <div class="card mb-0! flex flex-col gap-5">
                    <div class="font-semibold text-xl">Métricas</div>
                    <div class="flex items-center gap-3">
                        <p-toggleswitch inputId="ae" [(ngModel)]="st.analytics.enabled" />
                        <label for="ae">Coletar métricas anônimas</label>
                    </div>
                    <div class="flex items-center gap-3">
                        <p-toggleswitch inputId="dnt" [(ngModel)]="st.analytics.respectDoNotTrack" />
                        <label for="dnt">Respeitar "Do Not Track"</label>
                    </div>
                    <div class="flex flex-col gap-2">
                        <label for="rd" class="font-medium">Guardar eventos por</label>
                        <p-inputnumber inputId="rd" [(ngModel)]="st.analytics.retentionDays" [min]="1" [max]="3650" suffix=" dias" [showButtons]="true" />
                    </div>
                    <div class="flex justify-end mt-auto"><p-button label="Salvar métricas" icon="pi pi-check" (onClick)="save('analytics')" /></div>
                </div>

                <app-smtp-settings />
                <app-turnstile-settings />
            </div>
        } @else {
            <div class="card"><i class="pi pi-spin pi-spinner mr-2"></i>Carregando…</div>
        }
    `
})
export class SettingsPage implements OnInit {
    private readonly settings = inject(SettingsApi);
    private readonly notify = inject(Notify);
    readonly s = signal<Settings | null>(null);
    readonly locales = [
        { label: 'Português', value: 'pt-BR' },
        { label: 'English', value: 'en' }
    ];
    readonly featureToggles: { key: 'commandPalette' | 'tipToast' | 'maintenanceMode'; label: string }[] = [
        { key: 'commandPalette', label: 'Paleta de comandos (Ctrl+K)' },
        { key: 'tipToast', label: 'Dica de atalho para novos visitantes' },
        { key: 'maintenanceMode', label: 'Modo manutenção' }
    ];

    async ngOnInit(): Promise<void> {
        try {
            this.s.set(await this.settings.all());
        } catch (err) {
            this.notify.error(err);
        }
    }

    async save(key: Extract<SettingsKey, 'features' | 'theme' | 'contact' | 'analytics'>): Promise<void> {
        const st = this.s();

        if (!st) return;

        try {
            await this.settings.save(key, st[key]);
            this.notify.success('Configuração salva');
        } catch (err) {
            this.notify.error(err);
        }
    }
}
