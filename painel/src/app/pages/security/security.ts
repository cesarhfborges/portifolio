import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import { Api } from '@/app/core/api/api';
import type { RateLimitEntry, SecuritySettings } from '@/app/core/api/types';
import { SettingsApi } from '@/app/core/api/settings';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput } from '@/app/core/ui/fields';

type Bucket = keyof SecuritySettings['rateLimit']['rules'];

const REFRESH_MS = 5000;

@Component({
    selector: 'app-security',
    standalone: true,
    imports: [DatePipe, FormsModule, ButtonModule, InputNumberModule, MessageModule, ProgressBarModule, SelectModule, TableModule, TagModule, ToggleSwitchModule, TooltipModule, ChipsInput],
    templateUrl: './security.html'
})
export class SecurityPage implements OnInit, OnDestroy {
    private readonly api = inject(Api);
    private readonly settings = inject(SettingsApi);
    private readonly notify = inject(Notify);
    readonly sec = signal<SecuritySettings | null>(null);
    readonly entries = signal<RateLimitEntry[]>([]);
    private timer: ReturnType<typeof setInterval> | undefined;

    readonly buckets: { key: Bucket; label: string; hint: string }[] = [
        { key: 'global', label: 'Geral', hint: 'Toda requisição à API, por IP.' },
        { key: 'login', label: 'Login', hint: 'Tentativas de login (certas ou erradas), por IP.' },
        { key: 'contact', label: 'Formulário de contato', hint: 'Envios de mensagem, por IP.' },
        { key: 'admin', label: 'Painel', hint: 'Chamadas do painel e da conta, por IP.' },
        { key: 'upload', label: 'Uploads', hint: 'Envio de arquivos, por IP.' },
        { key: 'resume', label: 'Currículo (PDF)', hint: 'Downloads do currículo gerado, por IP.' }
    ];
    private readonly presetWindows = [
        { value: 60, label: 'por minuto' },
        { value: 300, label: 'a cada 5 min' },
        { value: 900, label: 'a cada 15 min' },
        { value: 3600, label: 'por hora' },
        { value: 86400, label: 'por dia' }
    ];

    async ngOnInit(): Promise<void> {
        try {
            this.sec.set((await this.settings.all()).security);
            await this.loadEntries();
            this.timer = setInterval(() => void this.loadEntries(), REFRESH_MS);
        } catch (err) {
            this.notify.error(err);
        }
    }

    ngOnDestroy(): void {
        clearInterval(this.timer);
    }

    /** Janelas oferecidas; inclui a atual caso tenha sido gravada com um valor fora da lista. */
    windowsFor(seconds: number): { value: number; label: string }[] {
        return this.presetWindows.some((w) => w.value === seconds) ? this.presetWindows : [...this.presetWindows, { value: seconds, label: seconds % 60 === 0 ? `a cada ${seconds / 60} min` : `a cada ${seconds} s` }];
    }

    usage(e: RateLimitEntry): number {
        return Math.min(100, Math.round((e.count / e.max) * 100));
    }

    async loadEntries(): Promise<void> {
        try {
            this.entries.set(await this.api.get('/api/admin/security/rate-limit'));
        } catch {
            /* silencioso no polling */
        }
    }

    async save(): Promise<void> {
        const s = this.sec();

        if (!s) return;

        try {
            this.sec.set(await this.settings.save('security', s));
            this.notify.success('Regras salvas — já estão valendo');
        } catch (err) {
            this.notify.error(err);
        }
    }

    async clear(ip?: string): Promise<void> {
        if (!ip && !(await this.notify.confirm('Zerar todos os contadores? Todos os IPs bloqueados são liberados.', { accept: 'Zerar', danger: false }))) return;

        try {
            const { cleared } = await this.api.delete('/api/admin/security/rate-limit', { query: ip ? { ip } : {} });

            this.notify.success(`${cleared} contador(es) zerado(s)`);
            await this.loadEntries();
        } catch (err) {
            this.notify.error(err);
        }
    }

    allow(ip: string): void {
        const s = this.sec();

        if (!s) return;
        if (!s.rateLimit.allowList.includes(ip)) s.rateLimit.allowList = [...s.rateLimit.allowList, ip];
        this.sec.set({ ...s });
        this.notify.info(`${ip} entrou na lista de liberados — clique em "Salvar regras"`);
    }
}
