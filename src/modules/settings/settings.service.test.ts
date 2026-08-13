import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../shared/errors.js';
import type { CustomCommandRow, SettingRow } from '../../db/schema.js';
import type { SettingsRepository } from './settings.repository.js';
import { createSettingsService } from './settings.service.js';

type CustomCommandFields = Pick<
  CustomCommandRow,
  'trigger' | 'response' | 'description' | 'enabled'
>;

function commandRow(overrides: Partial<CustomCommandRow> = {}): CustomCommandRow {
  return {
    id: 1,
    trigger: 'clima',
    response: 'hace frio',
    description: null,
    enabled: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function settingRow(key: string, value: string): SettingRow {
  return { key, value, updatedAt: new Date() };
}

function setup(
  repositoryOverrides: Partial<SettingsRepository> = {},
  reserved: string[] = ['ping', 'ayuda'],
) {
  const repository: SettingsRepository = {
    getSetting: vi.fn(() => undefined),
    listSettings: vi.fn(() => []),
    upsertSetting: vi.fn((key: string, value: string) => settingRow(key, value)),
    listCustomCommands: vi.fn(() => []),
    findCustomCommand: vi.fn(() => undefined),
    createCustomCommand: vi.fn((input: CustomCommandFields) => commandRow(input)),
    updateCustomCommand: vi.fn((id: number, changes: Partial<CustomCommandFields>) =>
      commandRow({ id, ...changes }),
    ),
    deleteCustomCommand: vi.fn(() => true),
    listCustomOptions: vi.fn(() => []),
    createCustomOption: vi.fn(),
    updateCustomOption: vi.fn(),
    deleteCustomOption: vi.fn(() => true),
    ...repositoryOverrides,
  };

  const service = createSettingsService({ repository, reservedTriggers: () => reserved });
  return { service, repository };
}

describe('createSettingsService', () => {
  it('considera activa una funcionalidad sin fila guardada', () => {
    const { service } = setup();

    expect(service.isFeatureEnabled('reminders')).toBe(true);
  });

  it('respeta el apagado guardado por el panel', () => {
    const { service } = setup({
      getSetting: vi.fn(() => settingRow('feature.reminders', 'false')),
    });

    expect(service.isFeatureEnabled('reminders')).toBe(false);
  });

  it('ignora funcionalidades desconocidas en vez de bloquear el comando', () => {
    const { service } = setup();

    expect(service.isFeatureEnabled('inventada')).toBe(true);
  });

  it('guarda el interruptor como JSON', () => {
    const { service, repository } = setup();

    expect(service.setFeature('reminders', false)).toEqual({
      feature: 'reminders',
      enabled: false,
    });
    expect(repository.upsertSetting).toHaveBeenCalledWith('feature.reminders', 'false');
  });

  it('rechaza un interruptor que no es booleano', () => {
    const { service } = setup();

    expect(() => service.setFeature('reminders', 'si')).toThrow(AppError);
  });

  it('normaliza el trigger y saca la barra', () => {
    const { service, repository } = setup();

    service.createCustomCommand({ trigger: '/Clima', response: 'hace frio' });

    expect(repository.createCustomCommand).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: 'clima', enabled: true }),
    );
  });

  it('no deja pisar un comando del bot', () => {
    const { service } = setup();

    expect(() => service.createCustomCommand({ trigger: 'ping', response: 'x' })).toThrow(
      /ya es un comando del bot/,
    );
  });

  it('no deja duplicar un comando del panel', () => {
    const { service } = setup({ findCustomCommand: vi.fn(() => commandRow()) });

    expect(() => service.createCustomCommand({ trigger: 'clima', response: 'x' })).toThrow(
      /Ya existe un comando/,
    );
  });

  it('rechaza una respuesta vacia', () => {
    const { service } = setup();

    expect(() => service.createCustomCommand({ trigger: 'clima', response: '  ' })).toThrow(
      AppError,
    );
  });

  it('resuelve un comando del panel para el router', () => {
    const { service } = setup({ findCustomCommand: vi.fn(() => commandRow()) });

    expect(service.findEnabledCustomCommand('CLIMA')).toEqual({ response: 'hace frio' });
  });

  it('no resuelve un comando desactivado', () => {
    const { service } = setup({ findCustomCommand: vi.fn(() => commandRow({ enabled: false })) });

    expect(service.findEnabledCustomCommand('clima')).toBeUndefined();
  });

  it('no resuelve nada si la funcionalidad de comandos propios esta apagada', () => {
    const { service } = setup({
      getSetting: vi.fn(() => settingRow('feature.custom-commands', 'false')),
      findCustomCommand: vi.fn(() => commandRow()),
    });

    expect(service.findEnabledCustomCommand('clima')).toBeUndefined();
  });

  it('falla al actualizar un comando inexistente', () => {
    const { service } = setup({ updateCustomCommand: vi.fn(() => undefined) });

    expect(() => service.updateCustomCommand(42, { response: 'otra' })).toThrow(
      /No existe el comando #42/,
    );
  });

  it('falla al borrar un comando inexistente', () => {
    const { service } = setup({ deleteCustomCommand: vi.fn(() => false) });

    expect(() => service.deleteCustomCommand(42)).toThrow(AppError);
  });
});
