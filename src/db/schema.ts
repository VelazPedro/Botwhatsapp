import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = sql`(unixepoch() * 1000)`;

/** Tareas y recordatorios. `kind` distingue: la tarea puede no tener vencimiento. */
export const reminders = sqliteTable(
  'reminders',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    kind: text('kind', { enum: ['task', 'reminder'] })
      .notNull()
      .default('task'),
    title: text('title').notNull(),
    notes: text('notes'),
    dueAt: integer('due_at', { mode: 'timestamp_ms' }),
    status: text('status', { enum: ['pending', 'done', 'cancelled'] })
      .notNull()
      .default('pending'),
    notifiedAt: integer('notified_at', { mode: 'timestamp_ms' }),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(now),
  },
  (table) => [
    // Motiva: el scheduler corre cada 30s -> "pendientes con due_at <= ahora y sin notificar".
    index('reminders_due_idx').on(table.status, table.dueAt),
  ],
);

/**
 * Puente generico "pregunta -> espera respuesta -> output".
 * Cualquier proceso local (Claude Code, un script, un job) inserta una fila
 * pendiente; el bot la manda por WhatsApp y deja la respuesta disponible.
 */
export const decisionRequests = sqliteTable(
  'decision_requests',
  {
    id: text('id').primaryKey(),
    source: text('source').notNull(),
    question: text('question').notNull(),
    context: text('context'),
    /** JSON array de opciones sugeridas. Vacio = respuesta libre. */
    optionsJson: text('options_json').notNull().default('[]'),
    status: text('status', {
      enum: ['pending', 'sent', 'answered', 'expired', 'cancelled'],
    })
      .notNull()
      .default('pending'),
    answer: text('answer'),
    answeredBy: text('answered_by'),
    outputPath: text('output_path'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
    sentAt: integer('sent_at', { mode: 'timestamp_ms' }),
    answeredAt: integer('answered_at', { mode: 'timestamp_ms' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    // Motiva: el poller busca "status = 'pending'" y el matcher de respuestas
    // busca la mas vieja con "status = 'sent'".
    index('decision_status_idx').on(table.status, table.createdAt),
  ],
);

/** Configuracion clave/valor que edita el panel. `value` siempre es JSON. */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(now),
});

/** Comandos con respuesta fija, creados desde el panel sin tocar codigo. */
export const customCommands = sqliteTable(
  'custom_commands',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    trigger: text('trigger').notNull(),
    response: text('response').notNull(),
    description: text('description'),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(now),
  },
  (table) => [
    // Motiva: el router resuelve por trigger exacto en cada mensaje entrante.
    uniqueIndex('custom_commands_trigger_idx').on(table.trigger),
  ],
);

/**
 * Opcion descrita en lenguaje natural desde el panel y guardada ya
 * estructurada. `spec` es el JSON que interpreta el bot.
 */
export const customOptions = sqliteTable('custom_options', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  descriptionRaw: text('description_raw').notNull(),
  specJson: text('spec_json').notNull().default('{}'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(now),
});

/** Bitacora de eventos de dominio que muestra el panel. Sin contenido de mensajes. */
export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    level: text('level', { enum: ['debug', 'info', 'warn', 'error'] })
      .notNull()
      .default('info'),
    type: text('type').notNull(),
    message: text('message').notNull(),
    dataJson: text('data_json'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
  },
  (table) => [
    // Motiva: el panel pide "ultimos N eventos ordenados por fecha desc".
    index('events_created_idx').on(table.createdAt),
  ],
);

export type ReminderRow = typeof reminders.$inferSelect;
export type NewReminderRow = typeof reminders.$inferInsert;
export type DecisionRequestRow = typeof decisionRequests.$inferSelect;
export type NewDecisionRequestRow = typeof decisionRequests.$inferInsert;
export type SettingRow = typeof settings.$inferSelect;
export type CustomCommandRow = typeof customCommands.$inferSelect;
export type CustomOptionRow = typeof customOptions.$inferSelect;
export type EventRow = typeof events.$inferSelect;
