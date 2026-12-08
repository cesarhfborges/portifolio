import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DividerModule } from 'primeng/divider';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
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
    imports: [
        FormsModule,
        RouterLink,
        ButtonModule,
        DatePickerModule,
        DividerModule,
        IconFieldModule,
        InputIconModule,
        InputTextModule,
        MessageModule,
        TabsModule,
        TagModule,
        TextareaModule,
        ToggleSwitchModule,
        LocalizedInput,
        ChipsInput,
        MediaField
    ],
    templateUrl: './profile.html',
    styles: `
        .code-preview {
            background: #0d1224;
            color: #e5e7eb;
            font-family: ui-monospace, 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace;
        }
        .code-preview :is(.c-kw) { color: #c084fc; }
        .code-preview :is(.c-var) { color: #f9fafb; }
        .code-preview :is(.c-type) { color: #4ec9b0; }
        .code-preview :is(.c-key) { color: #9cdcfe; }
        .code-preview :is(.c-str) { color: #fbbf24; }
        .code-preview :is(.c-num) { color: #f472b6; }
        .code-preview :is(.c-punct) { color: #9ca3af; }
        .save-bar { box-shadow: 0 10px 30px -12px rgb(0 0 0 / 0.25); }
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
    tab = 'personal';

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
