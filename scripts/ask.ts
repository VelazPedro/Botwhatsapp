import { parseArgs } from 'node:util';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { createContainer } from '../src/container.js';
import { closeDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';

/**
 * Puente para procesos locales (Claude Code u otros): deja una pregunta,
 * espera la respuesta que el usuario manda por WhatsApp y la imprime.
 *
 *   pnpm ask --question "¿Sigo con el refactor?" --options "si,no"
 *
 * Sale con 0 si hubo respuesta, 1 si vencio o se cancelo.
 */
const argsSchema = z.object({
  question: z.string().trim().min(1, 'Falta --question'),
  source: z.string().trim().min(1).default('claude-code'),
  context: z.string().trim().optional(),
  options: z.string().optional(),
  timeout: z.coerce.number().int().min(1).optional(),
  json: z.boolean().default(false),
});

const POLL_MS = 2_000;

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      question: { type: 'string' },
      source: { type: 'string' },
      context: { type: 'string' },
      options: { type: 'string' },
      timeout: { type: 'string' },
      json: { type: 'boolean' },
    },
  });

  const parsed = argsSchema.safeParse(values);
  if (!parsed.success) {
    process.stderr.write(`${parsed.error.issues[0]?.message ?? 'Argumentos invalidos'}\n`);
    return 2;
  }
  const args = parsed.data;

  runMigrations();
  const { decisions } = createContainer();

  const created = decisions.create({
    source: args.source,
    question: args.question,
    ...(args.context === undefined ? {} : { context: args.context }),
    options:
      args.options === undefined
        ? []
        : args.options
            .split(',')
            .map((option) => option.trim())
            .filter((option) => option.length > 0),
    ...(args.timeout === undefined ? {} : { timeoutMinutes: args.timeout }),
  });

  process.stderr.write(`Pregunta enviada (${created.id}). Esperando respuesta por WhatsApp…\n`);

  for (;;) {
    const current = decisions.get(created.id);

    if (current.status === 'answered') {
      const answer = current.answer ?? '';
      process.stdout.write(
        args.json
          ? `${JSON.stringify({ id: current.id, answer, outputPath: current.outputPath })}\n`
          : `${answer}\n`,
      );
      return 0;
    }

    if (current.status === 'expired' || current.status === 'cancelled') {
      process.stderr.write(`La pregunta quedo ${current.status}.\n`);
      return 1;
    }

    await sleep(POLL_MS);
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    closeDb();
  });
