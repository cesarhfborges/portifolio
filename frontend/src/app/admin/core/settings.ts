import {inject, Injectable} from '@angular/core';
import {AdminApi} from './api';
import {Settings} from './models';

/** Leitura/gravação das configurações por chave. */
@Injectable({providedIn: 'root'})
export class SettingsApi {
  private readonly api = inject(AdminApi);

  all(): Promise<Settings> {
    return this.api.get<Settings>('/admin/settings');
  }

  save<K extends keyof Settings>(key: K, value: Settings[K]): Promise<Settings[K]> {
    return this.api.put<Settings[K]>(`/admin/settings/${key}`, value);
  }
}
