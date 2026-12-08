import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Api } from '@/app/core/api/api';
import type { Localized, Profile } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput, LocalizedInput } from '@/app/core/ui/fields';
import { MediaField, MediaPickerService } from '@/app/core/media/media';
import type { CropPreset } from '@/app/core/media/image-cropper';
import { fromIsoDay, toIsoDay } from '@/app/core/ui/dates';

/** Grupo do bloco de código em edição: uma linha de texto por linha do código. */
interface GroupDraft {
    key: string;
    text: string;
}

type PhotoKey = 'avatarUrl' | 'resumePhotoUrl';

type SectionKey = 'personal' | 'photos' | 'resume' | 'code';

interface Token {
    t: string;
    c: string;
}

/** Linha da prévia do bloco de código (recuo em caracteres + trechos coloridos). */
interface CodeLine {
    indent: number;
    tokens: Token[];
}

const tk = (t: string, c = '') => ({ t, c });

@Component({
    selector: 'app-profile',
    standalone: true,
    imports: [FormsModule, NgTemplateOutlet, ButtonModule, DatePickerModule, IconFieldModule, InputIconModule, InputTextModule, TextareaModule, ToggleSwitchModule, LocalizedInput, ChipsInput, MediaField],
    templateUrl: './profile.html',
    styles: `
        :host {
            --pf-border: var(--surface-border);
            --pf-soft: color-mix(in srgb, var(--primary-color) 10%, transparent);
        }
        .avatar-wrap {
            margin-top: -3.75rem;
            align-self: flex-start;
        }
        .profile-cover {
            background:
                radial-gradient(circle at 15% 120%, color-mix(in srgb, var(--primary-color) 55%, transparent), transparent 55%), radial-gradient(circle at 85% -20%, color-mix(in srgb, var(--primary-color) 35%, transparent), transparent 50%),
                linear-gradient(120deg, color-mix(in srgb, var(--primary-color) 22%, var(--surface-card)), var(--surface-card));
            border-bottom: 1px solid var(--pf-border);
        }
        .avatar-ring {
            box-shadow:
                0 0 0 4px var(--surface-card),
                0 0 0 6px color-mix(in srgb, var(--primary-color) 45%, transparent),
                0 12px 28px -10px rgb(0 0 0 / 0.35);
        }
        .status-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            padding: 0.2rem 0.7rem;
            border-radius: 999px;
            font-size: 0.8rem;
            font-weight: 500;
            background: var(--surface-ground);
            color: var(--text-color-secondary);
            border: 1px solid var(--pf-border);
        }
        .status-pill .dot {
            width: 0.5rem;
            height: 0.5rem;
            border-radius: 999px;
            background: currentColor;
            opacity: 0.6;
        }
        .status-pill--on {
            color: #15803d;
            background: color-mix(in srgb, #22c55e 12%, transparent);
            border-color: color-mix(in srgb, #22c55e 35%, transparent);
        }
        .status-pill--on .dot {
            opacity: 1;
            box-shadow: 0 0 0 3px color-mix(in srgb, #22c55e 25%, transparent);
        }
        :host-context(.app-dark) .status-pill--on {
            color: #4ade80;
        }
        .info-pill {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            padding: 0.3rem 0.75rem;
            border-radius: 999px;
            font-size: 0.85rem;
            background: var(--surface-ground);
            border: 1px solid var(--pf-border);
            color: var(--text-color);
            max-width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .info-pill i {
            color: var(--primary-color);
            font-size: 0.8rem;
        }

        .nav-item {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            width: 100%;
            padding: 0.6rem 0.75rem;
            border-radius: var(--content-border-radius, 8px);
            background: transparent;
            border: 0;
            cursor: pointer;
            color: var(--text-color);
            transition:
                background 0.15s,
                color 0.15s;
            white-space: nowrap;
        }
        .nav-item:hover {
            background: var(--surface-hover, var(--surface-ground));
        }
        .nav-item:focus-visible {
            outline: 2px solid var(--primary-color);
            outline-offset: 1px;
        }
        .nav-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 2.1rem;
            height: 2.1rem;
            border-radius: 0.6rem;
            background: var(--surface-ground);
            color: var(--text-color-secondary);
            transition: inherit;
        }
        .nav-item--active {
            background: var(--pf-soft);
            color: var(--primary-color);
        }
        .nav-item--active .nav-icon {
            background: var(--primary-color);
            color: var(--primary-contrast-color);
        }

        .head-icon {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 2.5rem;
            height: 2.5rem;
            border-radius: 0.75rem;
            background: var(--pf-soft);
            color: var(--primary-color);
            font-size: 1.1rem;
        }
        .field-label {
            display: flex;
            align-items: center;
            gap: 0.35rem;
            font-weight: 500;
            flex-wrap: wrap;
        }
        .use {
            font-size: 0.65rem;
            font-weight: 600;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            padding: 0.05rem 0.4rem;
            border-radius: 0.3rem;
            line-height: 1.3;
        }
        .field-label .uses {
            display: inline-flex;
            gap: 0.3rem;
            margin-left: auto;
        }
        .use--site {
            background: color-mix(in srgb, #0ea5e9 14%, transparent);
            color: #0284c7;
        }
        .use--cv {
            background: color-mix(in srgb, #f97316 14%, transparent);
            color: #c2410c;
        }
        :host-context(.app-dark) .use--site {
            color: #7dd3fc;
        }
        :host-context(.app-dark) .use--cv {
            color: #fdba74;
        }

        .toggle-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 1rem;
            padding: 1rem 1.1rem;
            border-radius: 0.75rem;
            cursor: pointer;
            border: 1px solid var(--pf-border);
            background: var(--surface-ground);
        }

        .photo-card {
            display: flex;
            flex-direction: column;
            gap: 1.25rem;
            padding: 1.25rem;
            border-radius: 0.9rem;
            border: 1px solid var(--pf-border);
            background: var(--surface-ground);
        }
        @media (min-width: 640px) {
            .photo-card {
                flex-direction: row;
            }
        }
        .photo-frame {
            border: 1px solid var(--pf-border);
            box-shadow: 0 8px 20px -12px rgb(0 0 0 / 0.4);
        }

        .group-card {
            border: 1px solid var(--pf-border);
            border-radius: 0.75rem;
            overflow: hidden;
            background: var(--surface-card);
            transition: border-color 0.15s;
        }
        .group-card:focus-within {
            border-color: var(--primary-color);
        }
        .group-card__head {
            display: flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.5rem 0.6rem;
            background: var(--surface-ground);
            border-bottom: 1px solid var(--pf-border);
        }
        .group-card__num {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 1.6rem;
            height: 1.6rem;
            border-radius: 0.45rem;
            font-size: 0.75rem;
            font-weight: 600;
            background: var(--pf-soft);
            color: var(--primary-color);
            font-family: ui-monospace, monospace;
        }
        .add-group {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0.5rem;
            padding: 0.75rem;
            border-radius: 0.75rem;
            cursor: pointer;
            font-weight: 500;
            border: 1.5px dashed var(--pf-border);
            background: transparent;
            color: var(--text-color-secondary);
            transition:
                border-color 0.15s,
                color 0.15s,
                background 0.15s;
        }
        .add-group:hover,
        .add-group:focus-visible {
            border-color: var(--primary-color);
            color: var(--primary-color);
            background: var(--pf-soft);
            outline: none;
        }

        .code-window {
            border-radius: 0.9rem;
            overflow: hidden;
            background: #0d1224;
            box-shadow: 0 18px 40px -20px rgb(0 0 0 / 0.6);
            border: 1px solid #1f2740;
        }
        .code-window__bar {
            display: flex;
            align-items: center;
            gap: 0.75rem;
            padding: 0.55rem 0.9rem;
            background: #111833;
            color: #cbd5e1;
            border-bottom: 1px solid #1f2740;
        }
        .code-window__bar .dots {
            display: inline-flex;
            gap: 0.35rem;
        }
        .code-window__bar .dots i {
            width: 0.65rem;
            height: 0.65rem;
            border-radius: 999px;
            background: #ef4444;
        }
        .code-window__bar .dots i:nth-child(2) {
            background: #eab308;
        }
        .code-window__bar .dots i:nth-child(3) {
            background: #22c55e;
        }
        .code-preview {
            background: #0d1224;
            color: #e5e7eb;
            font-family: ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace;
        }
        .code-preview :is(.c-kw) {
            color: #c084fc;
        }
        .code-preview :is(.c-var) {
            color: #f9fafb;
        }
        .code-preview :is(.c-type) {
            color: #4ec9b0;
        }
        .code-preview :is(.c-key) {
            color: #9cdcfe;
        }
        .code-preview :is(.c-str) {
            color: #fbbf24;
        }
        .code-preview :is(.c-num) {
            color: #f472b6;
        }
        .code-preview :is(.c-punct) {
            color: #9ca3af;
        }

        .save-bar {
            box-shadow: 0 10px 30px -12px rgb(0 0 0 / 0.25);
            border: 1px solid var(--pf-border);
            transition:
                border-color 0.2s,
                box-shadow 0.2s;
        }
        .save-bar--dirty {
            border-color: color-mix(in srgb, #f97316 55%, transparent);
            box-shadow: 0 10px 30px -12px color-mix(in srgb, #f97316 45%, transparent);
        }
        .save-bar--invalid {
            border-color: color-mix(in srgb, #ef4444 55%, transparent);
        }
    `
})
export class ProfilePage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    private readonly picker = inject(MediaPickerService);
    private readonly router = inject(Router);

    readonly profile = signal<Profile | null>(null);
    readonly groups = signal<GroupDraft[]>([]);
    readonly saving = signal(false);
    /** cópia do que está salvo, para saber se há alterações */
    private readonly saved = signal('');
    readonly section = signal<SectionKey>('personal');

    readonly sections: { key: SectionKey; icon: string; label: string; hint: string }[] = [
        { key: 'personal', icon: 'pi-user', label: 'Dados pessoais', hint: 'Identificação, contato e disponibilidade' },
        { key: 'photos', icon: 'pi-image', label: 'Fotos', hint: 'Foto do site e do currículo' },
        { key: 'resume', icon: 'pi-file-pdf', label: 'Currículo', hint: 'Textos e arquivo externo' },
        { key: 'code', icon: 'pi-code', label: 'Bloco do topo', hint: 'const person do site' }
    ];

    readonly photos: { key: PhotoKey; title: string; description: string; preset: CropPreset; frame: string }[] = [
        { key: 'avatarUrl', title: 'Foto do site', description: 'Aparece no site. Recorte quadrado (1:1), até 800×800 px.', preset: 'avatar', frame: 'h-40 w-40' },
        {
            key: 'resumePhotoUrl',
            title: 'Foto do currículo',
            description: 'Usada no PDF, no estilo foto de documento (3:4). Sem foto aqui, o currículo usa a do site.',
            preset: 'resumePhoto',
            frame: 'h-40 w-30'
        }
    ];

    /** Date estável para o datepicker (um Date novo a cada ciclo gera loop de detecção). */
    readonly birthDate = computed(() => fromIsoDay(this.profile()?.birthDate));

    readonly age = computed(() => {
        const birth = this.birthDate();

        if (!birth) return null;
        const now = new Date();
        const age = now.getFullYear() - birth.getFullYear();
        const before = now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());

        return before ? age - 1 : age;
    });

    /** +5561991508973 -> (61) 99150-8973; outros formatos ficam como estão */
    readonly phoneLabel = computed(() => {
        const raw = this.profile()?.phone ?? '';
        const m = raw.replace(/\D/g, '').match(/^(?:55)?(\d{2})(\d{4,5})(\d{4})$/);

        return m ? `(${m[1]}) ${m[2]}-${m[3]}` : raw;
    });

    readonly initials = computed(() =>
        (this.profile()?.name ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]!.toUpperCase())
            .join('')
    );

    readonly dirty = computed(() => this.snapshot() !== this.saved());

    /** Grupos já convertidos em linhas/itens (o mesmo que vai para a API). */
    readonly previewGroups = computed(() => this.parseGroups());

    /** Prévia do "const person: Coder = {...}" do topo do site. */
    readonly codeLines = computed<CodeLine[]>(() => {
        const p = this.profile();

        if (!p) return [];
        const str = (v: string) => tk(`'${v}'`, 'c-str');
        const comma = tk(',', 'c-punct');
        const list = (items: string[]) => items.flatMap((it, i) => (i ? [tk(', ', 'c-punct'), str(it)] : [str(it)]));
        const out: CodeLine[] = [{ indent: 0, tokens: [tk('const ', 'c-kw'), tk('person', 'c-var'), tk(': '), tk('Coder', 'c-type'), tk(' = {', 'c-punct')] }];

        out.push({ indent: 2, tokens: [tk('name', 'c-key'), tk(': '), str(p.name), comma] });
        const age = this.age();

        if (age !== null) out.push({ indent: 2, tokens: [tk('age', 'c-key'), tk(': '), tk(String(age), 'c-num'), comma] });

        for (const g of this.previewGroups()) {
            if (g.lines.length === 1) {
                out.push({ indent: 2, tokens: [tk(g.key, 'c-key'), tk(': '), tk('[', 'c-punct'), ...list(g.lines[0]!), tk(']', 'c-punct'), comma] });
                continue;
            }
            out.push({ indent: 2, tokens: [tk(g.key, 'c-key'), tk(': '), tk('[', 'c-punct')] });
            for (const line of g.lines) out.push({ indent: 4, tokens: [...list(line), comma] });
            out.push({ indent: 2, tokens: [tk(']', 'c-punct'), comma] });
        }

        for (const t of p.codeCard.traits) out.push({ indent: 2, tokens: [tk(t, 'c-key'), tk(': '), tk('true', 'c-kw'), comma] });
        out.push({ indent: 0, tokens: [tk('};', 'c-punct')] });

        return out;
    });

    async ngOnInit(): Promise<void> {
        try {
            const p = await this.api.get('/api/admin/profile');

            this.load(p);
        } catch (err) {
            this.notify.error(err);
        }
    }

    private load(p: Profile): void {
        this.profile.set(p);
        this.groups.set(p.codeCard.groups.map((g) => ({ key: g.key, text: g.lines.map((l) => l.join(', ')).join('\n') })));
        this.saved.set(this.snapshot());
    }

    private snapshot(): string {
        const p = this.profile();

        if (!p) return '';
        const { updatedAt: _ignored, ...rest } = p;

        return JSON.stringify([rest, this.groups()]);
    }

    patch(changes: Partial<Profile>): void {
        this.profile.update((p) => (p ? { ...p, ...changes } : p));
    }

    setBirth(date: Date | null): void {
        this.patch({ birthDate: toIsoDay(date) });
    }

    preview(url: string): string {
        return url.startsWith('assets/') ? `/${url}` : url;
    }

    async choosePhoto(key: PhotoKey): Promise<void> {
        const preset = this.photos.find((ph) => ph.key === key)!.preset;
        const item = await this.picker.pick(preset, 'image');

        if (item) this.patch({ [key]: item.url } as Partial<Profile>);
    }

    removePhoto(key: PhotoKey): void {
        this.patch({ [key]: null } as Partial<Profile>);
    }

    goToResume(): void {
        void this.router.navigate(['/resume']);
    }

    openSite(): void {
        window.open('/', '_blank', 'noopener');
    }

    resume(): Localized | null {
        return this.profile()?.resumeUrl ?? null;
    }

    setResume(code: 'pt-BR' | 'en', url: string | null): void {
        const next = { 'pt-BR': '', ...(this.resume() ?? {}), [code]: url ?? '' };

        this.patch({ resumeUrl: next['pt-BR'] || next.en ? next : null });
    }

    updateGroup(index: number, changes: Partial<GroupDraft>): void {
        this.groups.update((list) => list.map((g, i) => (i === index ? { ...g, ...changes } : g)));
    }

    /** altura da caixa = linhas do texto (o autoResize mede errado dentro de aba oculta) */
    rowsOf(text: string): number {
        return Math.max(2, text.split('\n').length + 1);
    }

    addGroup(): void {
        this.groups.update((list) => [...list, { key: 'novoGrupo', text: '' }]);
    }

    removeGroup(index: number): void {
        this.groups.update((list) => list.filter((_, i) => i !== index));
    }

    moveGroup(index: number, delta: number): void {
        this.groups.update((list) => {
            const to = index + delta;

            if (to < 0 || to >= list.length) return list;
            const copy = [...list];

            [copy[index], copy[to]] = [copy[to]!, copy[index]!];

            return copy;
        });
    }

    private parseGroups(): { key: string; lines: string[][] }[] {
        return this.groups()
            .map((g) => ({
                key: g.key.trim(),
                lines: g.text
                    .split('\n')
                    .map((l) =>
                        l
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean)
                    )
                    .filter((l) => l.length)
            }))
            .filter((g) => g.lines.length);
    }

    async save(): Promise<void> {
        const p = this.profile();

        if (!p) return;
        this.saving.set(true);

        try {
            const codeCard = { groups: this.parseGroups(), traits: p.codeCard.traits };
            const { updatedAt: _ignored, ...body } = p;

            this.load(await this.api.put('/api/admin/profile', { ...body, codeCard }));
            this.notify.success('Perfil salvo');
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.saving.set(false);
        }
    }
}
