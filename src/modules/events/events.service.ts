import { childLogger } from '../../shared/logger.js';
import type { EventRow } from '../../db/schema.js';
import type { EventsRepository } from './events.repository.js';

const log = childLogger('events');

export type EventsService = ReturnType<typeof createEventsService>;

/**
 * Bitacora de dominio que consume el panel. Duplica a Pino a proposito: Pino
 * es para la terminal, la tabla es para la pestaña "ultimos eventos".
 */
export function createEventsService(repository: EventsRepository) {
  function record(
    level: EventRow['level'],
    type: string,
    message: string,
    data?: Record<string, unknown>,
  ): void {
    const dataJson = data === undefined ? null : JSON.stringify(data);
    try {
      repository.insert({ level, type, message, dataJson });
    } catch (error) {
      // La bitacora nunca puede tumbar el flujo que la invoca.
      log.warn({ err: error, type }, 'No se pudo guardar el evento');
    }
    log[level]({ type, ...data }, message);
  }

  return {
    info: (type: string, message: string, data?: Record<string, unknown>) =>
      record('info', type, message, data),
    warn: (type: string, message: string, data?: Record<string, unknown>) =>
      record('warn', type, message, data),
    error: (type: string, message: string, data?: Record<string, unknown>) =>
      record('error', type, message, data),
    debug: (type: string, message: string, data?: Record<string, unknown>) =>
      record('debug', type, message, data),
    listRecent: (limit = 100) => repository.listRecent(Math.min(Math.max(limit, 1), 500)),
    purgeOlderThanDays: (days: number) =>
      repository.deleteOlderThan(new Date(Date.now() - days * 24 * 60 * 60 * 1000)),
  };
}
