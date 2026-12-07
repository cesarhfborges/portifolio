import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {errorMessage} from '../core/api';
import {Settings} from '../core/models';
import {SettingsApi} from '../core/settings';
import {ToastService} from '../ui/toast';
import {LocalizedInputComponent} from '../ui/fields';

@Component({
  selector: 'app-admin-settings',
  imports: [FormsModule, LocalizedInputComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-6 text-2xl font-semibold text-white">Configurações</h1>
    @if (s(); as st) {
      <div class="space-y-6">
        <section class="adm-card space-y-4">
          <h2 class="font-semibold text-white">Recursos do site</h2>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="cp"
            [(ngModel)]="st.features.commandPalette" /> Paleta de comandos (Ctrl+K)</label>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="tt"
            [(ngModel)]="st.features.tipToast" /> Dica de atalho para novos visitantes</label>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="mm"
            [(ngModel)]="st.features.maintenanceMode" /> Modo manutenção</label>
          <app-localized-input label="Mensagem de manutenção" [multiline]="true" [required]="false"
                               [(value)]="st.features.maintenanceMessage" />
          <div class="flex justify-end">
            <button type="button" class="adm-btn adm-btn-primary" (click)="save('features')">Salvar recursos</button>
          </div>
        </section>

        <section class="adm-card grid gap-4 md:grid-cols-3">
          <h2 class="font-semibold text-white md:col-span-3">Aparência</h2>
          <label class="block"><span class="adm-label">Cor principal</span>
            <input type="color" class="h-10 w-full rounded border border-[#25366f] bg-transparent" name="pc"
                   [(ngModel)]="st.theme.primaryColor" /></label>
          <label class="block"><span class="adm-label">Cor de destaque</span>
            <input type="color" class="h-10 w-full rounded border border-[#25366f] bg-transparent" name="ac"
                   [(ngModel)]="st.theme.accentColor" /></label>
          <label class="block"><span class="adm-label">Idioma padrão</span>
            <select class="adm-input" name="dl" [(ngModel)]="st.theme.defaultLocale">
              <option value="pt-BR">Português</option><option value="en">English</option>
            </select></label>
          <div class="flex justify-end md:col-span-3">
            <button type="button" class="adm-btn adm-btn-primary" (click)="save('theme')">Salvar aparência</button>
          </div>
        </section>

        <section class="adm-card grid gap-4 md:grid-cols-2">
          <h2 class="font-semibold text-white md:col-span-2">Contato</h2>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="fe"
            [(ngModel)]="st.contact.formEnabled" /> Formulário de contato ativo</label>
          <label class="block"><span class="adm-label">E-mail para avisos de nova mensagem</span>
            <input class="adm-input" type="email" name="ne" [(ngModel)]="st.contact.notifyEmail" /></label>
          <div class="flex justify-end md:col-span-2">
            <button type="button" class="adm-btn adm-btn-primary" (click)="save('contact')">Salvar contato</button>
          </div>
        </section>

        <section class="adm-card grid gap-4 md:grid-cols-3">
          <h2 class="font-semibold text-white md:col-span-3">Métricas</h2>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="ae"
            [(ngModel)]="st.analytics.enabled" /> Coletar métricas anônimas</label>
          <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="accent-pink-500" name="dnt"
            [(ngModel)]="st.analytics.respectDoNotTrack" /> Respeitar "Do Not Track"</label>
          <label class="block"><span class="adm-label">Guardar eventos por (dias)</span>
            <input class="adm-input" type="number" min="1" max="3650" name="rd"
              [(ngModel)]="st.analytics.retentionDays" />
          </label>
          <div class="flex justify-end md:col-span-3">
            <button type="button" class="adm-btn adm-btn-primary" (click)="save('analytics')">Salvar métricas</button>
          </div>
        </section>
      </div>
    } @else {
      <p class="text-slate-400">Carregando…</p>
    }
  `,
})
export class SettingsComponent implements OnInit {
  private readonly settings = inject(SettingsApi);
  private readonly toast = inject(ToastService);
  readonly s = signal<Settings | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      this.s.set(await this.settings.all());
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  async save(key: 'features' | 'theme' | 'contact' | 'analytics'): Promise<void> {
    const st = this.s();
    if (!st) return;
    try {
      await this.settings.save(key, st[key]);
      this.toast.success('Configuração salva');
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }
}
