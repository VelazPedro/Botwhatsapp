import type { CustomCommandRow } from '../../db/schema.js';
import type { CommandDefinition } from '../../whatsapp/types.js';

export type CoreCommandsDeps = {
  prefix: string;
  listCommands: () => readonly CommandDefinition[];
  listCustomCommands: () => CustomCommandRow[];
  /** Estado de la conexion, para responder /estado sin acoplar a Baileys. */
  describeStatus: () => string;
};

export function formatHelp(deps: CoreCommandsDeps): string {
  const builtIn = deps
    .listCommands()
    .filter((definition) => definition.hidden !== true)
    .map((definition) => `${deps.prefix}${definition.name} — ${definition.summary}`);

  const custom = deps
    .listCustomCommands()
    .filter((row) => row.enabled)
    .map((row) => `${deps.prefix}${row.trigger} — ${row.description ?? 'comando del panel'}`);

  const sections = [`Comandos:`, ...builtIn];
  if (custom.length > 0) {
    sections.push('', 'Tuyos (panel):', ...custom);
  }
  return sections.join('\n');
}

export function createCoreCommands(deps: CoreCommandsDeps): CommandDefinition[] {
  return [
    {
      name: 'ping',
      summary: 'Responde pong si el bot esta vivo',
      usage: '/ping',
      handler: () => Promise.resolve('pong'),
    },
    {
      name: 'ayuda',
      aliases: ['help', 'comandos'],
      summary: 'Lista los comandos disponibles',
      usage: '/ayuda',
      handler: () => Promise.resolve(formatHelp(deps)),
    },
    {
      name: 'estado',
      summary: 'Muestra el estado de la conexion y los jobs',
      usage: '/estado',
      handler: () => Promise.resolve(deps.describeStatus()),
    },
  ];
}
