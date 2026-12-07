import { inject, Injectable } from '@angular/core';
import { Api, ApiBody } from './api';
import type { Settings } from './types';

export type SettingsKey = keyof Settings;

/** Leitura/gravação das configurações do site, por chave. */
@Injectable({ providedIn: 'root' })
export class SettingsApi {
    private readonly api = inject(Api);

    all(): Promise<Settings> {
        return this.api.get('/api/admin/settings');
    }

    async save<K extends SettingsKey>(key: K, value: Settings[K]): Promise<Settings[K]> {
        const body = value as ApiBody<'/api/admin/settings/{key}', 'put'>;

        return (await this.api.put('/api/admin/settings/{key}', body, { path: { key } })) as Settings[K];
    }
}
