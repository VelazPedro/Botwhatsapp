import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { z } from 'zod';

/**
 * Host fijo de todo servidor del proyecto. No se lee de una variable a
 * proposito: el panel y cualquier futuro endpoint son locales por diseño y
 * bindear a otra interfaz expondria la sesion de WhatsApp a la red.
 */
export const LOOPBACK_HOST = '127.0.0.1';

const envFile = path.resolve(process.cwd(), '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
  // Notepad y PowerShell guardan el .env con BOM: sin esto la primera clave
  // del archivo queda como "﻿OWNER_PHONE" y parece faltar.
  for (const [key, value] of Object.entries(process.env)) {
    if (key.startsWith('﻿')) {
      process.env[key.slice(1)] = value;
    }
  }
}

const phoneDigits = /^[0-9]{8,15}$/;

const csvList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

const envSchema = z.object({
  OWNER_PHONE: z
    .string()
    .regex(phoneDigits, 'OWNER_PHONE debe ser el numero internacional, solo digitos (sin +)'),
  EXTRA_ALLOWED_SENDERS: csvList.pipe(
    z.array(z.string().regex(phoneDigits, 'Cada remitente extra debe ser solo digitos')),
  ),
  SETTINGS_PANEL_TOKEN: z
    .string()
    .min(24, 'SETTINGS_PANEL_TOKEN debe tener al menos 24 caracteres'),
  PANEL_PORT: z.coerce.number().int().min(1024).max(65535).default(4785),
  DATA_DIR: z.string().min(1).default('./data'),
  COMMAND_PREFIX: z.string().min(1).max(2).default('/'),
  BOT_TIMEZONE: z.string().min(1).default('America/Argentina/Buenos_Aires'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),
  DECISION_TIMEOUT_MINUTES: z.coerce.number().int().min(1).max(60 * 24 * 7).default(60),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

function toJid(phone: string): string {
  return `${phone}@s.whatsapp.net`;
}

function buildEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Configuracion invalida en .env:\n${detail}\n\nCopiar .env.example a .env y completarlo.`,
    );
  }

  const raw = parsed.data;
  const dataDir = path.resolve(process.cwd(), raw.DATA_DIR);

  return Object.freeze({
    ...raw,
    PANEL_HOST: LOOPBACK_HOST,
    OWNER_JID: toJid(raw.OWNER_PHONE),
    ALLOWED_JIDS: Object.freeze([
      toJid(raw.OWNER_PHONE),
      ...raw.EXTRA_ALLOWED_SENDERS.map(toJid),
    ]),
    DATA_DIR: dataDir,
    DB_PATH: path.join(dataDir, 'assistant.sqlite'),
    WA_AUTH_DIR: path.join(dataDir, 'wa-auth'),
    DECISION_OUTPUT_DIR: path.join(dataDir, 'decision-outputs'),
    BACKUP_DIR: path.join(dataDir, 'backups'),
  });
}

export type Env = ReturnType<typeof buildEnv>;

export const env: Env = buildEnv();

// Los horarios ("18:30", "manana 9:00") se resuelven con la hora local del
// proceso. Fijar TZ aca, antes de que cualquier modulo construya un Date,
// evita que el bot avise a destiempo si el sistema esta en otra zona.
process.env.TZ = env.BOT_TIMEZONE;
