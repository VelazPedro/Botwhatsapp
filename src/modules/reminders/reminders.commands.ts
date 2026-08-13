import type { ReminderRow } from '../../db/schema.js';
import type { CommandDefinition } from '../../whatsapp/types.js';
import type { RemindersService } from './reminders.service.js';
import { formatDueDate } from './reminders.time.js';

function formatItem(item: ReminderRow): string {
  const icon = item.kind === 'reminder' ? '⏰' : '•';
  const due = item.dueAt === null ? '' : ` (${formatDueDate(item.dueAt)})`;
  return `${icon} #${item.id} ${item.title}${due}`;
}

export function formatList(items: readonly ReminderRow[]): string {
  if (items.length === 0) {
    return 'No tenes nada pendiente.';
  }
  const lines = items.map(formatItem).join('\n');
  return `Pendientes (${items.length}):\n${lines}`;
}

export function createRemindersCommands(service: RemindersService): CommandDefinition[] {
  const definitions: CommandDefinition[] = [
    {
      name: 'tarea',
      aliases: ['t'],
      summary: 'Anota una tarea sin horario',
      usage: '/tarea comprar pan',
      handler: (context) => {
        const created = service.addTask({ title: context.argsText });
        return Promise.resolve(`Anotada #${created.id}: ${created.title}`);
      },
    },
    {
      name: 'recordatorio',
      aliases: ['rec', 'r'],
      summary: 'Programa un aviso por WhatsApp',
      usage: '/recordatorio manana 9:00 llamar al banco',
      handler: (context) => {
        const created = service.addReminderFromText(context.argsText);
        const due = created.dueAt === null ? '' : ` para el ${formatDueDate(created.dueAt)}`;
        return Promise.resolve(`Listo #${created.id}${due}: ${created.title}`);
      },
    },
    {
      name: 'pendientes',
      aliases: ['lista', 'p'],
      summary: 'Muestra tareas y recordatorios pendientes',
      usage: '/pendientes',
      handler: () => Promise.resolve(formatList(service.listPending())),
    },
    {
      name: 'hecho',
      aliases: ['listo', 'ok'],
      summary: 'Marca un item como hecho',
      usage: '/hecho 12',
      handler: (context) => {
        const updated = service.complete(context.args[0]);
        return Promise.resolve(`Hecho #${updated.id}: ${updated.title}`);
      },
    },
    {
      name: 'cancelar',
      summary: 'Cancela un item pendiente',
      usage: '/cancelar 12',
      handler: (context) => {
        const updated = service.cancel(context.args[0]);
        return Promise.resolve(`Cancelado #${updated.id}: ${updated.title}`);
      },
    },
  ];

  return definitions.map((definition) => ({ ...definition, feature: 'reminders' }));
}
