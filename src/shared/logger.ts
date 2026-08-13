import pino from 'pino';
import { env } from '../config/env.js';

/**
 * Logger unico del proceso. Regla del proyecto: nunca se loguea el contenido
 * de mensajes de terceros ni material de la sesion de Baileys. Los campos
 * sensibles que igual puedan colarse se redactan aca.
 */
export const logger = pino({
  level: env.LOG_LEVEL,
  base: null,
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'creds',
      'keys',
      'authState',
      'token',
      '*.token',
      'password',
      '*.password',
      'message',
      '*.message.conversation',
    ],
    censor: '[redactado]',
  },
});

export type Logger = pino.Logger;

export function childLogger(module: string): Logger {
  return logger.child({ module });
}
