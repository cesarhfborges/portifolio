import {ChangeDetectionStrategy, Component, inject, OnInit, signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {AdminApi, errorMessage} from '../core/api';
import {Localized, Profile} from '../core/models';
import {ToastService} from '../ui/toast';
import {ChipsInputComponent, LocalizedInputComponent} from '../ui/fields';
import {MediaFieldComponent} from '../ui/media';

/** Grupo do bloco de código no formato de edição: uma linha de texto por linha do código. */
interface GroupDraft {
  key: string;
  text: string;
}

@Component({
  selector: 'app-admin-profile',
  imports: [FormsModule, LocalizedInputComponent, ChipsInputComponent, MediaFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.html',
})
export class ProfileComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly profile = signal<Profile | null>(null);
  readonly groups = signal<GroupDraft[]>([]);
  readonly saving = signal(false);

  async ngOnInit(): Promise<void> {
    try {
      const p = await this.api.get<Profile>('/admin/profile');
      this.profile.set(p);
      this.groups.set(p.codeCard.groups.map(g => ({key: g.key, text: g.lines.map(l => l.join(', ')).join('\n')})));
    } catch (err) {
      this.toast.error(errorMessage(err));
    }
  }

  patch(changes: Partial<Profile>): void {
    this.profile.update(p => (p ? {...p, ...changes} : p));
  }

  resume(): Localized | null {
    return this.profile()?.resumeUrl ?? null;
  }

  setResume(code: 'pt-BR' | 'en', url: string | null): void {
    const cur = this.resume() ?? {'pt-BR': ''};
    const next = {...cur, [code]: url ?? ''};
    this.patch({resumeUrl: next['pt-BR'] || next.en ? next : null});
  }

  updateGroup(index: number, changes: Partial<GroupDraft>): void {
    this.groups.update(list => list.map((g, i) => (i === index ? {...g, ...changes} : g)));
  }

  addGroup(): void {
    this.groups.update(list => [...list, {key: 'novoGrupo', text: ''}]);
  }

  removeGroup(index: number): void {
    this.groups.update(list => list.filter((_, i) => i !== index));
  }

  moveGroup(index: number, delta: number): void {
    this.groups.update(list => {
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
        groups: this.groups().map(g => ({
          key: g.key.trim(),
          lines: g.text.split('\n').map(l => l.split(',').map(s => s.trim()).filter(Boolean)).filter(l => l.length),
        })).filter(g => g.lines.length),
        traits: p.codeCard.traits,
      };
      const body: Partial<Profile> = {...p, codeCard};
      delete body.updatedAt;
      this.profile.set(await this.api.put<Profile>('/admin/profile', body));
      this.toast.success('Perfil salvo');
    } catch (err) {
      this.toast.error(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
