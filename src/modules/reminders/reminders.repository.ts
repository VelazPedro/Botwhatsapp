import { and, asc, desc, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { reminders, type NewReminderRow, type ReminderRow } from '../../db/schema.js';
import type { ReminderStatus } from './reminders.schema.js';

export type RemindersRepository = {
  create: (input: NewReminderRow) => ReminderRow;
  findById: (id: number) => ReminderRow | undefined;
  listByStatus: (status: ReminderStatus, limit: number) => ReminderRow[];
  listAll: (limit: number) => ReminderRow[];
  /** Recordatorios vencidos, pendientes y todavia no avisados. */
  listDueForNotification: (now: Date) => ReminderRow[];
  setStatus: (id: number, status: ReminderStatus, at: Date) => ReminderRow | undefined;
  markNotified: (id: number, at: Date) => void;
};

export function createRemindersRepository(db: Db): RemindersRepository {
  return {
    create(input) {
      const [row] = db.insert(reminders).values(input).returning().all();
      if (row === undefined) {
        throw new Error('SQLite no devolvio la fila insertada de reminders');
      }
      return row;
    },

    findById(id) {
      return db.select().from(reminders).where(eq(reminders.id, id)).get();
    },

    listByStatus(status, limit) {
      return db
        .select()
        .from(reminders)
        .where(eq(reminders.status, status))
        .orderBy(asc(reminders.dueAt), desc(reminders.createdAt))
        .limit(limit)
        .all();
    },

    listAll(limit) {
      return db
        .select()
        .from(reminders)
        .orderBy(desc(reminders.createdAt))
        .limit(limit)
        .all();
    },

    listDueForNotification(now) {
      return db
        .select()
        .from(reminders)
        .where(
          and(
            eq(reminders.status, 'pending'),
            isNotNull(reminders.dueAt),
            lte(reminders.dueAt, now),
            isNull(reminders.notifiedAt),
          ),
        )
        .orderBy(asc(reminders.dueAt))
        .all();
    },

    setStatus(id, status, at) {
      const [row] = db
        .update(reminders)
        .set({
          status,
          updatedAt: at,
          completedAt: status === 'done' ? at : null,
        })
        .where(eq(reminders.id, id))
        .returning()
        .all();
      return row;
    },

    markNotified(id, at) {
      db.update(reminders).set({ notifiedAt: at, updatedAt: at }).where(eq(reminders.id, id)).run();
    },
  };
}
