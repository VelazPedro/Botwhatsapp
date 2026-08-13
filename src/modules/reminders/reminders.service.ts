import { invalidInput, notFound } from '../../shared/errors.js';
import type { ReminderRow } from '../../db/schema.js';
import type { RemindersRepository } from './reminders.repository.js';
import {
  createReminderSchema,
  createTaskSchema,
  reminderIdSchema,
  type ReminderStatus,
} from './reminders.schema.js';
import { parseSchedule } from './reminders.time.js';

const LIST_LIMIT = 50;

export type RemindersService = ReturnType<typeof createRemindersService>;

export function createRemindersService(repository: RemindersRepository) {
  function addTask(input: unknown): ReminderRow {
    const parsed = createTaskSchema.safeParse(input);
    if (!parsed.success) {
      throw invalidInput(parsed.error.issues[0]?.message ?? 'Tarea invalida', parsed.error.issues);
    }
    return repository.create({
      kind: 'task',
      title: parsed.data.title,
      notes: parsed.data.notes ?? null,
    });
  }

  function addReminder(input: unknown, now: Date = new Date()): ReminderRow {
    const parsed = createReminderSchema.safeParse(input);
    if (!parsed.success) {
      throw invalidInput(
        parsed.error.issues[0]?.message ?? 'Recordatorio invalido',
        parsed.error.issues,
      );
    }
    if (parsed.data.dueAt.getTime() < now.getTime() - 60_000) {
      throw invalidInput('Ese horario ya paso');
    }
    return repository.create({
      kind: 'reminder',
      title: parsed.data.title,
      notes: parsed.data.notes ?? null,
      dueAt: parsed.data.dueAt,
    });
  }

  /** Toma el texto crudo del comando: primero el horario, despues el titulo. */
  function addReminderFromText(text: string, now: Date = new Date()): ReminderRow {
    const schedule = parseSchedule(text, now);
    if (schedule === null) {
      throw invalidInput(
        'No entendi el horario. Ejemplos: "18:30 sacar la basura", "manana 9:00 llamar al banco", "en 45m estirar", "25/12 10:00 saludar".',
      );
    }
    if (schedule.rest.length === 0) {
      throw invalidInput('Falta que me digas de que es el recordatorio');
    }
    return addReminder({ title: schedule.rest, dueAt: schedule.dueAt }, now);
  }

  function listPending(limit: number = LIST_LIMIT): ReminderRow[] {
    return repository.listByStatus('pending', limit);
  }

  function listAll(limit: number = LIST_LIMIT): ReminderRow[] {
    return repository.listAll(limit);
  }

  function changeStatus(rawId: unknown, status: ReminderStatus): ReminderRow {
    const parsed = reminderIdSchema.safeParse(rawId);
    if (!parsed.success) {
      throw invalidInput(parsed.error.issues[0]?.message ?? 'Id invalido');
    }

    const existing = repository.findById(parsed.data);
    if (existing === undefined) {
      throw notFound('REMINDER_NOT_FOUND', `No existe el item #${parsed.data}`);
    }
    if (existing.status === status) {
      return existing;
    }

    const updated = repository.setStatus(parsed.data, status, new Date());
    if (updated === undefined) {
      throw notFound('REMINDER_NOT_FOUND', `No existe el item #${parsed.data}`);
    }
    return updated;
  }

  return {
    addTask,
    addReminder,
    addReminderFromText,
    listPending,
    listAll,
    complete: (rawId: unknown) => changeStatus(rawId, 'done'),
    cancel: (rawId: unknown) => changeStatus(rawId, 'cancelled'),

    /**
     * Devuelve los recordatorios vencidos y los marca como avisados en el
     * mismo paso, para que un tick lento no los mande dos veces.
     */
    takeDue(now: Date = new Date()): ReminderRow[] {
      const due = repository.listDueForNotification(now);
      for (const item of due) {
        repository.markNotified(item.id, now);
      }
      return due;
    },
  };
}
