import { conflict } from '../shared/errors.js';
import type { CommandDefinition, ParsedCommand } from './types.js';

export type CommandRegistry = ReturnType<typeof createCommandRegistry>;

/**
 * Registro declarativo: cada modulo aporta sus comandos al arrancar, el router
 * nunca se toca para sumar uno nuevo.
 */
export function createCommandRegistry() {
  const byName = new Map<string, CommandDefinition>();
  const definitions: CommandDefinition[] = [];

  function normalize(name: string): string {
    return name.trim().toLowerCase();
  }

  function register(definition: CommandDefinition): void {
    const keys = [definition.name, ...(definition.aliases ?? [])].map(normalize);
    for (const key of keys) {
      const existing = byName.get(key);
      if (existing !== undefined) {
        throw conflict(
          'COMMAND_ALREADY_REGISTERED',
          `El comando "${key}" ya esta registrado por "${existing.name}"`,
        );
      }
    }
    for (const key of keys) {
      byName.set(key, definition);
    }
    definitions.push(definition);
  }

  function registerAll(items: CommandDefinition[]): void {
    for (const item of items) {
      register(item);
    }
  }

  function resolve(name: string): CommandDefinition | undefined {
    return byName.get(normalize(name));
  }

  function list(): readonly CommandDefinition[] {
    return definitions;
  }

  return { register, registerAll, resolve, list };
}

/**
 * Parsea `"/tarea comprar pan"` con prefijo `/`.
 * Devuelve null si el texto no empieza con el prefijo o no trae nombre.
 */
export function parseCommand(text: string, prefix: string): ParsedCommand | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(prefix)) {
    return null;
  }

  const withoutPrefix = trimmed.slice(prefix.length).trimStart();
  if (withoutPrefix.length === 0) {
    return null;
  }

  const match = /^(\S+)\s*([\s\S]*)$/.exec(withoutPrefix);
  if (match === null) {
    return null;
  }

  const name = (match[1] ?? '').toLowerCase();
  if (name.length === 0) {
    return null;
  }

  const argsText = (match[2] ?? '').trim();
  const args = argsText.length === 0 ? [] : argsText.split(/\s+/);

  return { name, argsText, args };
}
