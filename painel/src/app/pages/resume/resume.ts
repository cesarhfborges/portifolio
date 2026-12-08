import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { TooltipModule } from 'primeng/tooltip';
import type { Settings } from '@/app/core/api/types';
import { SettingsApi } from '@/app/core/api/settings';
import { ApiError } from '@/app/core/api/api';
import { Notify } from '@/app/core/ui/notify';
import { LocalizedInput } from '@/app/core/ui/fields';

type ResumeSettings = Settings['resume'];
type SectionKey = ResumeSettings['sections'][number];
type Locale = 'pt-BR' | 'en';

/** Rótulo e onde editar cada bloco do currículo. */
const SECTIONS: Record<SectionKey, { label: string; hint: string; link?: string }> = {
    summary: { label: 'Apresentação', hint: 'Parágrafo do perfil', link: '/profile' },
    academic: { label: 'Formação acadêmica', hint: 'Menu Formação acadêmica', link: '/content/academic' },
    courses: { label: 'Cursos complementares', hint: 'Cursos do tipo "Curso"', link: '/content/educations' },
    certifications: { label: 'Certificações', hint: 'Cursos do tipo "Certificação"', link: '/content/educations' },
    other: { label: 'Outras capacitações', hint: 'Cursos do tipo "Outra capacitação"', link: '/content/educations' },
    extra: { label: 'Outros conhecimentos', hint: 'Texto do perfil', link: '/profile' },
    experience: { label: 'Experiência profissional', hint: 'Experiências + tópicos do currículo', link: '/content/experiences' }
};

interface SectionRow {
    key: SectionKey;
    enabled: boolean;
}

@Component({
    selector: 'app-resume',
    standalone: true,
    imports: [FormsModule, RouterLink, ButtonModule, CheckboxModule, MessageModule, SelectButtonModule, ToggleSwitchModule, TooltipModule, LocalizedInput],
    template: `
        @if (s(); as st) {
            <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,30rem)_1fr] gap-8 items-start">
                <div class="flex flex-col gap-8">
                    <div class="card mb-0! flex flex-col gap-5">
                        <div>
                            <div class="font-semibold text-xl">Currículo (PDF)</div>
                            <p class="text-muted-color mt-1 mb-0">Gerado na hora a partir do conteúdo: qualquer alteração em perfil, experiências e formação já sai no próximo download.</p>
                        </div>
                        <div class="flex flex-col gap-2">
                            <span class="font-medium">Origem do arquivo</span>
                            <p-selectbutton [options]="modes" optionLabel="label" optionValue="value" [(ngModel)]="st.mode" (ngModelChange)="changed()" [allowEmpty]="false" aria-label="Origem do currículo" />
                            @if (st.mode === 'external') {
                                <p-message severity="info" icon="pi pi-info-circle">
                                    O botão do site abre o arquivo/link cadastrado em <a routerLink="/profile" class="font-medium underline">Perfil → Arquivo externo</a>. Sem arquivo no idioma, o PDF gerado é usado.
                                </p-message>
                            }
                        </div>

                        <div class="flex flex-col gap-3">
                            <span class="font-medium">Informações pessoais</span>
                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                @for (t of personal; track t.key) {
                                    <div class="flex items-center gap-3">
                                        <p-toggleswitch [inputId]="'rs-' + t.key" [(ngModel)]="st.show[t.key]" (ngModelChange)="changed()" />
                                        <label [for]="'rs-' + t.key">{{ t.label }}</label>
                                    </div>
                                }
                            </div>
                            <small class="text-muted-color">Nome, foto e textos em <a routerLink="/profile" class="text-primary">Perfil</a>; links marcados "Mostrar no currículo" em <a routerLink="/content/social-links" class="text-primary">Links sociais</a>.</small>
                        </div>

                        <div class="flex flex-col gap-3">
                            <span class="font-medium">Blocos e ordem</span>
                            <ul class="list-none p-0 m-0 flex flex-col gap-2">
                                @for (row of sections(); track row.key; let i = $index; let first = $first; let last = $last) {
                                    <li class="flex items-center gap-3 border border-surface rounded-border px-3 py-2" [class.opacity-60]="!row.enabled">
                                        <p-checkbox [inputId]="'sec-' + row.key" [binary]="true" [ngModel]="row.enabled" (ngModelChange)="toggleSection(i, $event)" />
                                        <label [for]="'sec-' + row.key" class="flex-1 min-w-0">
                                            <span class="font-medium">{{ meta[row.key].label }}</span>
                                            <small class="block text-muted-color truncate">{{ meta[row.key].hint }}</small>
                                        </label>
                                        @if (meta[row.key].link; as link) {
                                            <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary" size="small" [routerLink]="link" pTooltip="Editar conteúdo" [ariaLabel]="'Editar ' + meta[row.key].label" />
                                        }
                                        <p-button icon="pi pi-arrow-up" [text]="true" [rounded]="true" severity="secondary" size="small" [disabled]="first" (onClick)="move(i, -1)" [ariaLabel]="'Subir ' + meta[row.key].label" />
                                        <p-button icon="pi pi-arrow-down" [text]="true" [rounded]="true" severity="secondary" size="small" [disabled]="last" (onClick)="move(i, 1)" [ariaLabel]="'Descer ' + meta[row.key].label" />
                                    </li>
                                }
                            </ul>
                            <div class="flex items-center gap-3">
                                <p-toggleswitch inputId="rs-topics" [(ngModel)]="st.courseTopics" (ngModelChange)="changed()" />
                                <label for="rs-topics">Tópicos dos cursos complementares como sub-itens</label>
                            </div>
                        </div>

                        <div class="flex flex-col gap-3">
                            <span class="font-medium">Rodapé e arquivo</span>
                            <div class="flex items-center gap-3">
                                <p-toggleswitch inputId="rs-date" [(ngModel)]="st.footerDate" (ngModelChange)="changed()" />
                                <label for="rs-date">Data da última alteração + local</label>
                            </div>
                            <div class="flex items-center gap-3">
                                <p-toggleswitch inputId="rs-link" [(ngModel)]="st.downloadLink" (ngModelChange)="changed()" />
                                <label for="rs-link">Link "Baixar versão atualizada"</label>
                            </div>
                            <app-localized-input label="Local do rodapé" hint="Vazio = localização do perfil." [(value)]="st.footerLocation" (valueChange)="changed()" />
                            <app-localized-input label="Nome do arquivo" hint="Sem .pdf. Vazio = nome completo + cargo atual." [(value)]="st.fileName" (valueChange)="changed()" />
                        </div>

                        <div class="flex flex-wrap justify-end gap-2">
                            @if (dirty()) {
                                <p-button label="Descartar" icon="pi pi-undo" severity="secondary" [text]="true" (onClick)="load()" />
                            }
                            <p-button label="Salvar" icon="pi pi-check" [loading]="saving()" [disabled]="!dirty()" (onClick)="save()" />
                        </div>
                    </div>
                </div>

                <div class="card mb-0! flex flex-col gap-4 xl:sticky xl:top-24">
                    <div class="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <div class="font-semibold text-xl">Pré-visualização</div>
                            <small class="text-muted-color">{{ dirty() ? 'Com as alterações ainda não salvas.' : 'Igual ao que o site entrega.' }}</small>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <p-selectbutton [options]="locales" optionLabel="label" optionValue="value" [(ngModel)]="locale" (ngModelChange)="refresh()" [allowEmpty]="false" size="small" aria-label="Idioma da prévia" />
                            <p-button icon="pi pi-refresh" [text]="true" [rounded]="true" [loading]="rendering()" (onClick)="refresh()" pTooltip="Atualizar prévia" ariaLabel="Atualizar prévia" />
                            <p-button icon="pi pi-download" label="Baixar" [outlined]="true" size="small" (onClick)="download()" [disabled]="!pdfUrl()" />
                            <p-button icon="pi pi-external-link" [text]="true" [rounded]="true" pTooltip="Link público do site" (onClick)="openPublic()" ariaLabel="Abrir link público" />
                        </div>
                    </div>
                    @if (error(); as e) {
                        <p-message severity="error" icon="pi pi-times-circle" [text]="e" />
                    }
                    <div class="relative rounded-border border border-surface overflow-hidden bg-surface-100 dark:bg-surface-800" style="height: min(80vh, 1100px)">
                        @if (frameUrl(); as url) {
                            <iframe [src]="url" title="Pré-visualização do currículo" class="w-full h-full border-0"></iframe>
                        }
                        @if (rendering()) {
                            <div class="absolute inset-0 flex items-center justify-center bg-surface-0/60 dark:bg-surface-900/60"><i class="pi pi-spin pi-spinner text-2xl"></i></div>
                        }
                    </div>
                    <small class="text-muted-color">Link do botão do site: <code class="text-primary">{{ publicPath() }}</code></small>
                </div>
            </div>
        } @else {
            <div class="card"><i class="pi pi-spin pi-spinner mr-2"></i>Carregando…</div>
        }
    `
})
export class ResumePage implements OnInit, OnDestroy {
    private readonly settings = inject(SettingsApi);
    private readonly http = inject(HttpClient);
    private readonly sanitizer = inject(DomSanitizer);
    private readonly notify = inject(Notify);

    readonly meta = SECTIONS;
    readonly modes = [
        { label: 'Gerado pelo sistema', value: 'generated' },
        { label: 'Arquivo/link externo', value: 'external' }
    ];
    readonly locales = [
        { label: 'PT', value: 'pt-BR' },
        { label: 'EN', value: 'en' }
    ];
    readonly personal: { key: keyof ResumeSettings['show']; label: string }[] = [
        { key: 'photo', label: 'Foto' },
        { key: 'gender', label: 'Sexo' },
        { key: 'birthDate', label: 'Data de nascimento' },
        { key: 'phone', label: 'Telefone' },
        { key: 'email', label: 'E-mail' },
        { key: 'socials', label: 'Links (GitHub, LinkedIn…)' }
    ];

    readonly s = signal<ResumeSettings | null>(null);
    /** todos os blocos, na ordem; desmarcados ficam no fim */
    readonly sections = signal<SectionRow[]>([]);
    readonly dirty = signal(false);
    readonly saving = signal(false);
    readonly rendering = signal(false);
    readonly error = signal<string | null>(null);
    readonly pdfUrl = signal<string | null>(null);
    readonly frameUrl = computed<SafeResourceUrl | null>(() => {
        const url = this.pdfUrl();

        return url ? this.sanitizer.bypassSecurityTrustResourceUrl(`${url}#view=FitH`) : null;
    });
    readonly publicPath = computed(() => `/api/public/resume/${this.localeSig()}`);
    private readonly localeSig = signal<Locale>('pt-BR');
    private fileName = 'curriculo.pdf';
    private debounce: ReturnType<typeof setTimeout> | undefined;

    get locale(): Locale {
        return this.localeSig();
    }

    set locale(v: Locale) {
        this.localeSig.set(v);
    }

    async ngOnInit(): Promise<void> {
        await this.load();
    }

    ngOnDestroy(): void {
        clearTimeout(this.debounce);
        this.revoke();
    }

    async load(): Promise<void> {
        try {
            const all = await this.settings.all();
            const st = structuredClone(all.resume);

            this.s.set(st);
            const keys = Object.keys(SECTIONS) as SectionKey[];

            this.sections.set([...st.sections.map((key) => ({ key, enabled: true })), ...keys.filter((k) => !st.sections.includes(k)).map((key) => ({ key, enabled: false }))]);
            this.dirty.set(false);
            await this.refresh();
        } catch (err) {
            this.notify.error(err);
        }
    }

    /** Marca alteração e atualiza a prévia (com pequena espera para digitação). */
    changed(): void {
        this.dirty.set(true);
        clearTimeout(this.debounce);
        this.debounce = setTimeout(() => void this.refresh(), 600);
    }

    toggleSection(index: number, enabled: boolean): void {
        this.sections.update((list) => list.map((r, i) => (i === index ? { ...r, enabled } : r)));
        this.syncSections();
    }

    move(index: number, delta: number): void {
        this.sections.update((list) => {
            const to = index + delta;

            if (to < 0 || to >= list.length) return list;
            const copy = [...list];

            [copy[index], copy[to]] = [copy[to]!, copy[index]!];

            return copy;
        });
        this.syncSections();
    }

    private syncSections(): void {
        this.s.update((st) => (st ? { ...st, sections: this.sections().filter((r) => r.enabled).map((r) => r.key) } : st));
        this.changed();
    }

    async save(): Promise<void> {
        const st = this.s();

        if (!st) return;
        this.saving.set(true);

        try {
            this.s.set(await this.settings.save('resume', st));
            this.dirty.set(false);
            this.notify.success('Currículo salvo');
            await this.refresh();
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.saving.set(false);
        }
    }

    async refresh(): Promise<void> {
        const st = this.s();

        if (!st) return;
        clearTimeout(this.debounce);
        this.rendering.set(true);

        try {
            const res = await firstValueFrom(this.http.post('/api/admin/resume/preview', { locale: this.locale, settings: st }, { responseType: 'blob', observe: 'response' }));
            const name = res.headers.get('X-File-Name');

            this.fileName = name ? decodeURIComponent(name) : 'curriculo.pdf';
            this.revoke();
            this.pdfUrl.set(URL.createObjectURL(res.body!));
            this.error.set(null);
        } catch (err) {
            this.error.set(await this.messageOf(err));
        } finally {
            this.rendering.set(false);
        }
    }

    download(): void {
        const url = this.pdfUrl();

        if (!url) return;
        const a = document.createElement('a');

        a.href = url;
        a.download = this.fileName;
        a.click();
    }

    openPublic(): void {
        window.open(`${this.publicPath()}?inline=1`, '_blank', 'noopener');
    }

    private revoke(): void {
        const url = this.pdfUrl();

        if (url) URL.revokeObjectURL(url);
        this.pdfUrl.set(null);
    }

    /** Erros de resposta "blob" chegam como Blob: lê o JSON de erro da API. */
    private async messageOf(err: unknown): Promise<string> {
        if (err instanceof HttpErrorResponse && err.error instanceof Blob) {
            try {
                const body = JSON.parse(await err.error.text()) as { message?: string; issues?: { path: string; message: string }[] };
                const issues = body.issues?.map((i) => `${i.path}: ${i.message}`).join('; ');

                return [body.message, issues].filter(Boolean).join(' — ') || `Erro ${err.status}`;
            } catch {
                return `Erro ${err.status}`;
            }
        }

        return err instanceof ApiError || err instanceof Error ? err.message : 'Não foi possível gerar a prévia';
    }
}
