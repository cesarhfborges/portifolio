import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { DatePickerModule } from 'primeng/datepicker';
import { Api } from '@/app/core/api/api';
import type { Localized, Profile } from '@/app/core/api/types';
import { Notify } from '@/app/core/ui/notify';
import { ChipsInput, LocalizedInput } from '@/app/core/ui/fields';
import { MediaField } from '@/app/core/media/media';
import { fromIsoDay, toIsoDay } from '@/app/core/ui/dates';

/** Grupo do bloco de código em edição: uma linha de texto por linha do código. */
interface GroupDraft {
    key: string;
    text: string;
}

@Component({
    selector: 'app-profile',
    standalone: true,
    imports: [FormsModule, ButtonModule, InputTextModule, TextareaModule, ToggleSwitchModule, DatePickerModule, LocalizedInput, ChipsInput, MediaField],
    templateUrl: './profile.html'
})
export class ProfilePage implements OnInit {
    private readonly api = inject(Api);
    private readonly notify = inject(Notify);
    readonly profile = signal<Profile | null>(null);
    readonly groups = signal<GroupDraft[]>([]);
    readonly saving = signal(false);
    /** Date estável para o datepicker (um Date novo a cada ciclo gera loop de detecção). */
    readonly birthDate = computed(() => fromIsoDay(this.profile()?.birthDate));

    async ngOnInit(): Promise<void> {
        try {
            const p = await this.api.get('/api/admin/profile');

            this.profile.set(p);
            this.groups.set(p.codeCard.groups.map((g) => ({ key: g.key, text: g.lines.map((l) => l.join(', ')).join('\n') })));
        } catch (err) {
            this.notify.error(err);
        }
    }

    patch(changes: Partial<Profile>): void {
        this.profile.update((p) => (p ? { ...p, ...changes } : p));
    }

    setBirth(date: Date | null): void {
        this.patch({ birthDate: toIsoDay(date) });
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

    async save(): Promise<void> {
        const p = this.profile();

        if (!p) return;
        this.saving.set(true);

        try {
            const codeCard = {
                groups: this.groups()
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
                    .filter((g) => g.lines.length),
                traits: p.codeCard.traits
            };
            const { updatedAt: _ignored, ...body } = p;

            this.profile.set(await this.api.put('/api/admin/profile', { ...body, codeCard }));
            this.notify.success('Perfil salvo');
        } catch (err) {
            this.notify.error(err);
        } finally {
            this.saving.set(false);
        }
    }
}
