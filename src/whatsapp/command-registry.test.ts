import { describe, expect, it, vi } from 'vitest';
import { createCommandRegistry, parseCommand } from './command-registry.js';
import type { CommandDefinition } from './types.js';

function definition(name: string, aliases: string[] = []): CommandDefinition {
  return {
    name,
    aliases,
    summary: 'test',
    usage: `/${name}`,
    handler: vi.fn(() => Promise.resolve('ok')),
  };
}

describe('parseCommand', () => {
  it('separa nombre y argumentos', () => {
    expect(parseCommand('/tarea comprar pan', '/')).toEqual({
      name: 'tarea',
      argsText: 'comprar pan',
      args: ['comprar', 'pan'],
    });
  });

  it('acepta comando sin argumentos', () => {
    expect(parseCommand('/ping', '/')).toEqual({ name: 'ping', argsText: '', args: [] });
  });

  it('normaliza mayusculas y espacios de sobra', () => {
    expect(parseCommand('   /PING   ', '/')).toEqual({ name: 'ping', argsText: '', args: [] });
  });

  it('conserva los saltos de linea en los argumentos', () => {
    const parsed = parseCommand('/tarea linea uno\nlinea dos', '/');
    expect(parsed?.argsText).toBe('linea uno\nlinea dos');
  });

  it('devuelve null si no hay prefijo', () => {
    expect(parseCommand('hola', '/')).toBeNull();
  });

  it('devuelve null si solo esta el prefijo', () => {
    expect(parseCommand('/', '/')).toBeNull();
    expect(parseCommand('/   ', '/')).toBeNull();
  });

  it('respeta un prefijo distinto', () => {
    expect(parseCommand('!ping', '!')?.name).toBe('ping');
    expect(parseCommand('!ping', '/')).toBeNull();
  });
});

describe('createCommandRegistry', () => {
  it('resuelve por nombre y por alias, sin distinguir mayusculas', () => {
    const registry = createCommandRegistry();
    registry.register(definition('pendientes', ['lista']));

    expect(registry.resolve('pendientes')?.name).toBe('pendientes');
    expect(registry.resolve('LISTA')?.name).toBe('pendientes');
    expect(registry.resolve('otro')).toBeUndefined();
  });

  it('rechaza registrar dos veces el mismo nombre', () => {
    const registry = createCommandRegistry();
    registry.register(definition('ping'));

    expect(() => registry.register(definition('ping'))).toThrow(/ya esta registrado/);
  });

  it('rechaza un alias que pisa otro comando', () => {
    const registry = createCommandRegistry();
    registry.register(definition('pendientes', ['lista']));

    expect(() => registry.register(definition('tareas', ['lista']))).toThrow(/ya esta registrado/);
  });

  it('lista cada comando una sola vez, no por alias', () => {
    const registry = createCommandRegistry();
    registry.registerAll([definition('ping'), definition('ayuda', ['help', 'comandos'])]);

    expect(registry.list().map((item) => item.name)).toEqual(['ping', 'ayuda']);
  });
});
