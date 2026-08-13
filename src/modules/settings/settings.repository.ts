import { desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import {
  customCommands,
  customOptions,
  settings,
  type CustomCommandRow,
  type CustomOptionRow,
  type SettingRow,
} from '../../db/schema.js';

export type SettingsRepository = {
  getSetting: (key: string) => SettingRow | undefined;
  listSettings: () => SettingRow[];
  upsertSetting: (key: string, value: string) => SettingRow;

  listCustomCommands: () => CustomCommandRow[];
  findCustomCommand: (trigger: string) => CustomCommandRow | undefined;
  createCustomCommand: (
    input: Pick<CustomCommandRow, 'trigger' | 'response' | 'description' | 'enabled'>,
  ) => CustomCommandRow;
  updateCustomCommand: (
    id: number,
    changes: Partial<Pick<CustomCommandRow, 'trigger' | 'response' | 'description' | 'enabled'>>,
  ) => CustomCommandRow | undefined;
  deleteCustomCommand: (id: number) => boolean;

  listCustomOptions: () => CustomOptionRow[];
  createCustomOption: (
    input: Pick<CustomOptionRow, 'name' | 'descriptionRaw' | 'specJson' | 'enabled'>,
  ) => CustomOptionRow;
  updateCustomOption: (
    id: number,
    changes: Partial<Pick<CustomOptionRow, 'name' | 'descriptionRaw' | 'specJson' | 'enabled'>>,
  ) => CustomOptionRow | undefined;
  deleteCustomOption: (id: number) => boolean;
};

export function createSettingsRepository(db: Db): SettingsRepository {
  function requireRow<T>(row: T | undefined, table: string): T {
    if (row === undefined) {
      throw new Error(`SQLite no devolvio la fila insertada de ${table}`);
    }
    return row;
  }

  return {
    getSetting(key) {
      return db.select().from(settings).where(eq(settings.key, key)).get();
    },

    listSettings() {
      return db.select().from(settings).orderBy(settings.key).all();
    },

    upsertSetting(key, value) {
      const [row] = db
        .insert(settings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, updatedAt: new Date() },
        })
        .returning()
        .all();
      return requireRow(row, 'settings');
    },

    listCustomCommands() {
      return db.select().from(customCommands).orderBy(customCommands.trigger).all();
    },

    findCustomCommand(trigger) {
      return db.select().from(customCommands).where(eq(customCommands.trigger, trigger)).get();
    },

    createCustomCommand(input) {
      const [row] = db.insert(customCommands).values(input).returning().all();
      return requireRow(row, 'custom_commands');
    },

    updateCustomCommand(id, changes) {
      const [row] = db
        .update(customCommands)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(customCommands.id, id))
        .returning()
        .all();
      return row;
    },

    deleteCustomCommand(id) {
      return db.delete(customCommands).where(eq(customCommands.id, id)).run().changes > 0;
    },

    listCustomOptions() {
      return db.select().from(customOptions).orderBy(desc(customOptions.createdAt)).all();
    },

    createCustomOption(input) {
      const [row] = db.insert(customOptions).values(input).returning().all();
      return requireRow(row, 'custom_options');
    },

    updateCustomOption(id, changes) {
      const [row] = db
        .update(customOptions)
        .set({ ...changes, updatedAt: new Date() })
        .where(eq(customOptions.id, id))
        .returning()
        .all();
      return row;
    },

    deleteCustomOption(id) {
      return db.delete(customOptions).where(eq(customOptions.id, id)).run().changes > 0;
    },
  };
}
