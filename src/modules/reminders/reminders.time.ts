import { env } from '../../config/env.js';

export type ParsedSchedule = {
  dueAt: Date;
  /** Lo que queda del texto una vez sacado el horario: el titulo. */
  rest: string;
};

const RELATIVE = /^en\s+(\d{1,4})\s*(m|min|mins|minuto|minutos|h|hs|hora|horas|d|dia|dias|día|días)\b/i;
const DAY_WORD_WITH_TIME =
  /^(hoy|mañana|manana|pasado\s+mañana|pasado\s+manana)\s+(?:a\s+las\s+)?(\d{1,2})[:.](\d{2})\b/i;
const DAY_WORD_ONLY = /^(hoy|mañana|manana|pasado\s+mañana|pasado\s+manana)\b/i;
const DATE_WITH_TIME =
  /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\s+(?:a\s+las\s+)?(\d{1,2})[:.](\d{2})\b/;
const TIME_ONLY = /^(?:a\s+las\s+)?(\d{1,2})[:.](\d{2})\b/i;

const DEFAULT_HOUR = 9;
const DEFAULT_MINUTE = 0;

function dayOffset(word: string): number {
  const normalized = word.toLowerCase().replace(/\s+/g, ' ');
  if (normalized === 'hoy') return 0;
  if (normalized.startsWith('pasado')) return 2;
  return 1;
}

function atTime(base: Date, days: number, hour: number, minute: number): Date {
  const result = new Date(base);
  result.setDate(result.getDate() + days);
  result.setHours(hour, minute, 0, 0);
  return result;
}

function isValidTime(hour: number, minute: number): boolean {
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

function toNumber(value: string | undefined): number {
  return Number.parseInt(value ?? '', 10);
}

/**
 * Interpreta el horario al principio del texto y devuelve el resto como titulo.
 * Las fechas se resuelven en la zona horaria del proceso (BOT_TIMEZONE se
 * aplica a `process.env.TZ` al arrancar el bot).
 */
export function parseSchedule(input: string, now: Date = new Date()): ParsedSchedule | null {
  const text = input.trim();
  if (text.length === 0) {
    return null;
  }

  const relative = RELATIVE.exec(text);
  if (relative !== null) {
    const amount = toNumber(relative[1]);
    const unit = (relative[2] ?? '').toLowerCase();
    const minutes = unit.startsWith('m') ? amount : unit.startsWith('h') ? amount * 60 : amount * 1440;
    if (minutes <= 0) {
      return null;
    }
    return {
      dueAt: new Date(now.getTime() + minutes * 60_000),
      rest: text.slice(relative[0].length).trim(),
    };
  }

  const dayWithTime = DAY_WORD_WITH_TIME.exec(text);
  if (dayWithTime !== null) {
    const hour = toNumber(dayWithTime[2]);
    const minute = toNumber(dayWithTime[3]);
    if (!isValidTime(hour, minute)) {
      return null;
    }
    return {
      dueAt: atTime(now, dayOffset(dayWithTime[1] ?? ''), hour, minute),
      rest: text.slice(dayWithTime[0].length).trim(),
    };
  }

  const dateWithTime = DATE_WITH_TIME.exec(text);
  if (dateWithTime !== null) {
    const day = toNumber(dateWithTime[1]);
    const month = toNumber(dateWithTime[2]);
    const rawYear = dateWithTime[3];
    const hour = toNumber(dateWithTime[4]);
    const minute = toNumber(dateWithTime[5]);

    if (!isValidTime(hour, minute) || day < 1 || day > 31 || month < 1 || month > 12) {
      return null;
    }

    const year =
      rawYear === undefined
        ? now.getFullYear()
        : rawYear.length === 2
          ? 2000 + Number.parseInt(rawYear, 10)
          : Number.parseInt(rawYear, 10);

    const dueAt = new Date(year, month - 1, day, hour, minute, 0, 0);
    // Rechaza 31/02 y similares: Date normaliza en silencio hacia el mes siguiente.
    if (dueAt.getDate() !== day || dueAt.getMonth() !== month - 1) {
      return null;
    }
    // Sin año explicito y ya pasado: se asume el año que viene.
    if (rawYear === undefined && dueAt.getTime() < now.getTime()) {
      dueAt.setFullYear(year + 1);
    }
    return { dueAt, rest: text.slice(dateWithTime[0].length).trim() };
  }

  const timeOnly = TIME_ONLY.exec(text);
  if (timeOnly !== null) {
    const hour = toNumber(timeOnly[1]);
    const minute = toNumber(timeOnly[2]);
    if (!isValidTime(hour, minute)) {
      return null;
    }
    const today = atTime(now, 0, hour, minute);
    const dueAt = today.getTime() <= now.getTime() ? atTime(now, 1, hour, minute) : today;
    return { dueAt, rest: text.slice(timeOnly[0].length).trim() };
  }

  const dayOnly = DAY_WORD_ONLY.exec(text);
  if (dayOnly !== null) {
    return {
      dueAt: atTime(now, dayOffset(dayOnly[1] ?? ''), DEFAULT_HOUR, DEFAULT_MINUTE),
      rest: text.slice(dayOnly[0].length).trim(),
    };
  }

  return null;
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-AR', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: env.BOT_TIMEZONE,
});

export function formatDueDate(date: Date): string {
  return DATE_FORMAT.format(date);
}
