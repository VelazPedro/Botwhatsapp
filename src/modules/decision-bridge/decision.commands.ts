import { invalidInput } from '../../shared/errors.js';
import type { DecisionRequestRow } from '../../db/schema.js';
import type { CommandDefinition } from '../../whatsapp/types.js';
import { parseOptions, type DecisionService } from './decision.service.js';

export function shortId(id: string): string {
  return id.slice(0, 8);
}

/** Mensaje que recibe el usuario por WhatsApp cuando alguien pregunta algo. */
export function formatQuestion(row: DecisionRequestRow): string {
  const lines = [`🤔 *${row.source}* pregunta:`, row.question];

  if (row.context !== null && row.context.length > 0) {
    lines.push('', `_${row.context}_`);
  }

  const options = parseOptions(row.optionsJson);
  if (options.length > 0) {
    lines.push('', ...options.map((option, index) => `${index + 1}. ${option}`));
  }

  lines.push('', `Responde este chat o usa /responder ${shortId(row.id)} <respuesta>`);
  return lines.join('\n');
}

export function formatAwaitingList(rows: readonly DecisionRequestRow[]): string {
  if (rows.length === 0) {
    return 'No hay preguntas esperando respuesta.';
  }
  const lines = rows.map((row) => `• [${shortId(row.id)}] ${row.source}: ${row.question}`);
  return `Preguntas abiertas (${rows.length}):\n${lines.join('\n')}`;
}

export function createDecisionCommands(service: DecisionService): CommandDefinition[] {
  const definitions: CommandDefinition[] = [
    {
      name: 'preguntas',
      aliases: ['pend'],
      summary: 'Lista las preguntas que esperan tu respuesta',
      usage: '/preguntas',
      handler: () => Promise.resolve(formatAwaitingList(service.listAwaiting())),
    },
    {
      name: 'responder',
      aliases: ['resp'],
      summary: 'Responde una pregunta puntual por id',
      usage: '/responder a1b2c3d4 si, dale',
      handler: (context) => {
        const [rawId, ...rest] = context.args;
        if (rawId === undefined || rest.length === 0) {
          throw invalidInput('Uso: /responder <id> <respuesta>');
        }
        const id = service.resolveIdPrefix(rawId);
        const updated = service.answer(id, rest.join(' '), context.senderJid);
        return Promise.resolve(`Respondido [${shortId(updated.id)}]: ${updated.answer ?? ''}`);
      },
    },
    {
      name: 'descartar',
      summary: 'Cancela una pregunta sin responderla',
      usage: '/descartar a1b2c3d4',
      handler: (context) => {
        const rawId = context.args[0];
        if (rawId === undefined) {
          throw invalidInput('Uso: /descartar <id>');
        }
        const id = service.resolveIdPrefix(rawId);
        const updated = service.cancel(id);
        return Promise.resolve(`Descartada [${shortId(updated.id)}]`);
      },
    },
  ];

  return definitions.map((definition) => ({ ...definition, feature: 'decision-bridge' }));
}
