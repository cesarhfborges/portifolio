import fp from 'fastify-plugin';
import type { Prisma } from '../generated/prisma/client.js';
import {
  SETTING_KEYS,
  SETTINGS_DEFAULTS,
  SETTINGS_SCHEMAS,
  type SettingKey,
  type SettingValue,
} from '../modules/settings/settings.schemas.js';

type AllSettings = { [K in SettingKey]: SettingValue<K> };

export interface SettingsStore {
  /** Valor atual (cache em memória; sempre válido — cai no padrão se o banco tiver lixo). */
  get<K extends SettingKey>(key: K): SettingValue<K>;
  all(): AllSettings;
  /** Valida, grava e atualiza o cache. Lança ZodError se o valor for inválido. */
  set<K extends SettingKey>(key: K, value: unknown): Promise<SettingValue<K>>;
  reload(): Promise<void>;
}

declare module 'fastify' {
  interface FastifyInstance {
    settings: SettingsStore;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Completa o valor salvo com os padrões (campos novos aparecem sem migração). */
function mergeDefaults(defaults: unknown, value: unknown): unknown {
  if (!isObject(defaults) || !isObject(value)) return value === undefined ? defaults : value;
  const out: Record<string, unknown> = { ...defaults };
  for (const [k, v] of Object.entries(value)) out[k] = k in defaults ? mergeDefaults(defaults[k], v) : v;
  return out;
}

/**
 * Configurações do site (tabela SiteSetting), validadas por chave e mantidas em
 * memória: o rate limit e o login consultam a cada requisição sem ir ao banco.
 * A API roda em uma única instância, então o cache local é a fonte da verdade.
 */
export default fp(
  async (app) => {
    const cache = structuredClone(SETTINGS_DEFAULTS) as AllSettings;

    function parse<K extends SettingKey>(key: K, raw: unknown): SettingValue<K> | null {
      const result = SETTINGS_SCHEMAS[key].safeParse(mergeDefaults(SETTINGS_DEFAULTS[key], raw));
      if (result.success) return result.data as SettingValue<K>;
      app.log.warn({ key, issues: result.error.issues }, 'configuração inválida no banco; usando o padrão');
      return null;
    }

    const store: SettingsStore = {
      get: (key) => cache[key],
      all: () => cache,
      async set(key, value) {
        const parsed = SETTINGS_SCHEMAS[key].parse(value) as SettingValue<typeof key>;
        const json = parsed as unknown as Prisma.InputJsonValue;
        await app.prisma.siteSetting.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
        (cache as Record<SettingKey, unknown>)[key] = parsed;
        return parsed;
      },
      async reload() {
        const rows = await app.prisma.siteSetting.findMany({ where: { key: { in: SETTING_KEYS } } });
        for (const key of SETTING_KEYS) {
          const row = rows.find((r) => r.key === key);
          const value = row ? parse(key, row.value) : null;
          (cache as Record<SettingKey, unknown>)[key] = value ?? structuredClone(SETTINGS_DEFAULTS[key]);
        }
      },
    };

    app.decorate('settings', store);
  },
  { name: 'settings', dependencies: ['prisma'] },
);
