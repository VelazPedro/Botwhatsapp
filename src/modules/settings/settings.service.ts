import { conflict, invalidInput, notFound } from '../../shared/errors.js';
import type { CustomCommandRow, CustomOptionRow } from '../../db/schema.js';
import type { SettingsRepository } from './settings.repository.js';
import {
  customCommandSchema,
  customOptionSchema,
  featureKeySchema,
  featureKeys,
  settingKeySchema,
  updateCustomCommandSchema,
  type FeatureKey,
} from './settings.schema.js';

const FEATURE_PREFIX = 'feature.';

export type SettingsServiceDeps = {
  repository: SettingsRepository;
  /** Nombres y alias ya ocupados por los comandos de codigo. */
  reservedTriggers: () => readonly string[];
};

export type SettingsService = ReturnType<typeof createSettingsService>;

export function createSettingsService(deps: SettingsServiceDeps) {
  const { repository } = deps;

  function readJson(raw: string): unknown {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function isFeatureEnabled(feature: string): boolean {
    const parsed = featureKeySchema.safeParse(feature);
    if (!parsed.success) {
      return true;
    }
    const row = repository.getSetting(`${FEATURE_PREFIX}${parsed.data}`);
    // Sin fila guardada, la funcionalidad esta activa: el panel solo sirve
    // para apagar cosas, no para tener que encenderlas una por una.
    return row === undefined ? true : readJson(row.value) !== false;
  }

  function assertTriggerFree(trigger: string, ignoreId?: number): void {
    if (deps.reservedTriggers().includes(trigger)) {
      throw conflict('TRIGGER_RESERVED', `"${trigger}" ya es un comando del bot`);
    }
    const existing = repository.findCustomCommand(trigger);
    if (existing !== undefined && existing.id !== ignoreId) {
      throw conflict('TRIGGER_TAKEN', `Ya existe un comando "${trigger}"`);
    }
  }

  function parseOrFail<T>(
    result: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } },
    fallback: string,
  ): T {
    if (!result.success) {
      throw invalidInput(result.error.issues[0]?.message ?? fallback, result.error.issues);
    }
    return result.data;
  }

  return {
    isFeatureEnabled,

    listFeatures(): Record<FeatureKey, boolean> {
      const entries = featureKeys.map((key) => [key, isFeatureEnabled(key)] as const);
      return Object.fromEntries(entries) as Record<FeatureKey, boolean>;
    },

    setFeature(feature: unknown, enabled: unknown): { feature: FeatureKey; enabled: boolean } {
      const key = parseOrFail(featureKeySchema.safeParse(feature), 'Funcionalidad desconocida');
      if (typeof enabled !== 'boolean') {
        throw invalidInput('"enabled" tiene que ser true o false');
      }
      repository.upsertSetting(`${FEATURE_PREFIX}${key}`, JSON.stringify(enabled));
      return { feature: key, enabled };
    },

    listSettings(): { key: string; value: unknown; updatedAt: Date }[] {
      return repository
        .listSettings()
        .map((row) => ({ key: row.key, value: readJson(row.value), updatedAt: row.updatedAt }));
    },

    getSetting(key: unknown): unknown {
      const parsed = parseOrFail(settingKeySchema.safeParse(key), 'Clave invalida');
      const row = repository.getSetting(parsed);
      return row === undefined ? null : readJson(row.value);
    },

    setSetting(key: unknown, value: unknown): { key: string; value: unknown } {
      const parsed = parseOrFail(settingKeySchema.safeParse(key), 'Clave invalida');
      repository.upsertSetting(parsed, JSON.stringify(value ?? null));
      return { key: parsed, value: value ?? null };
    },

    listCustomCommands: (): CustomCommandRow[] => repository.listCustomCommands(),

    /** Lo consulta el router cuando el registro no conoce el comando. */
    findEnabledCustomCommand(trigger: string): { response: string } | undefined {
      if (!isFeatureEnabled('custom-commands')) {
        return undefined;
      }
      const row = repository.findCustomCommand(trigger.trim().toLowerCase());
      return row === undefined || !row.enabled ? undefined : { response: row.response };
    },

    createCustomCommand(input: unknown): CustomCommandRow {
      const data = parseOrFail(customCommandSchema.safeParse(input), 'Comando invalido');
      assertTriggerFree(data.trigger);
      return repository.createCustomCommand({
        trigger: data.trigger,
        response: data.response,
        description: data.description ?? null,
        enabled: data.enabled,
      });
    },

    updateCustomCommand(id: number, input: unknown): CustomCommandRow {
      const data = parseOrFail(updateCustomCommandSchema.safeParse(input), 'Comando invalido');
      if (data.trigger !== undefined) {
        assertTriggerFree(data.trigger, id);
      }
      const updated = repository.updateCustomCommand(id, {
        ...(data.trigger === undefined ? {} : { trigger: data.trigger }),
        ...(data.response === undefined ? {} : { response: data.response }),
        ...(data.description === undefined ? {} : { description: data.description }),
        ...(data.enabled === undefined ? {} : { enabled: data.enabled }),
      });
      if (updated === undefined) {
        throw notFound('CUSTOM_COMMAND_NOT_FOUND', `No existe el comando #${id}`);
      }
      return updated;
    },

    deleteCustomCommand(id: number): void {
      if (!repository.deleteCustomCommand(id)) {
        throw notFound('CUSTOM_COMMAND_NOT_FOUND', `No existe el comando #${id}`);
      }
    },

    listCustomOptions: (): CustomOptionRow[] => repository.listCustomOptions(),

    createCustomOption(input: unknown): CustomOptionRow {
      const data = parseOrFail(customOptionSchema.safeParse(input), 'Opcion invalida');
      return repository.createCustomOption({
        name: data.name,
        descriptionRaw: data.descriptionRaw,
        specJson: JSON.stringify(data.spec),
        enabled: data.enabled,
      });
    },

    updateCustomOption(id: number, input: unknown): CustomOptionRow {
      const data = parseOrFail(customOptionSchema.partial().safeParse(input), 'Opcion invalida');
      const updated = repository.updateCustomOption(id, {
        ...(data.name === undefined ? {} : { name: data.name }),
        ...(data.descriptionRaw === undefined ? {} : { descriptionRaw: data.descriptionRaw }),
        ...(data.spec === undefined ? {} : { specJson: JSON.stringify(data.spec) }),
        ...(data.enabled === undefined ? {} : { enabled: data.enabled }),
      });
      if (updated === undefined) {
        throw notFound('CUSTOM_OPTION_NOT_FOUND', `No existe la opcion #${id}`);
      }
      return updated;
    },

    deleteCustomOption(id: number): void {
      if (!repository.deleteCustomOption(id)) {
        throw notFound('CUSTOM_OPTION_NOT_FOUND', `No existe la opcion #${id}`);
      }
    },
  };
}
