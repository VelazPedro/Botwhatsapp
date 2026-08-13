import { z } from 'zod';

export const reminderKindSchema = z.enum(['task', 'reminder']);
export const reminderStatusSchema = z.enum(['pending', 'done', 'cancelled']);

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'La tarea necesita un titulo').max(500),
  notes: z.string().trim().max(2000).optional(),
});

export const createReminderSchema = createTaskSchema.extend({
  dueAt: z.date(),
});

export const reminderIdSchema = z.coerce
  .number()
  .int()
  .positive('El id tiene que ser un numero positivo');

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type CreateReminderInput = z.infer<typeof createReminderSchema>;
export type ReminderKind = z.infer<typeof reminderKindSchema>;
export type ReminderStatus = z.infer<typeof reminderStatusSchema>;
