import { randomUUID } from 'node:crypto';
import { conflict, invalidInput, notFound } from '../../shared/errors.js';
import type { DecisionRequestRow } from '../../db/schema.js';
import type { DecisionOutputWriter } from './decision.output.js';
import type { DecisionRepository } from './decision.repository.js';
import {
  createDecisionSchema,
  type DecisionOutput,
  type DecisionStatus,
} from './decision.schema.js';

const LIST_LIMIT = 50;

export type DecisionServiceDeps = {
  repository: DecisionRepository;
  outputWriter: DecisionOutputWriter;
  defaultTimeoutMinutes: number;
};

export type DecisionService = ReturnType<typeof createDecisionService>;

export function parseOptions(optionsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(optionsJson);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * Mecanismo generico "pregunta -> espera respuesta -> output". No sabe nada de
 * Claude Code: cualquier proceso local puede dejar una pregunta y leer la
 * respuesta, sea por la tabla o por el archivo JSON.
 */
export function createDecisionService(deps: DecisionServiceDeps) {
  const { repository, outputWriter } = deps;

  function toOutput(row: DecisionRequestRow): DecisionOutput {
    return {
      id: row.id,
      source: row.source,
      question: row.question,
      status: row.status,
      answer: row.answer,
      answeredBy: row.answeredBy,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.answeredAt === null ? null : row.answeredAt.toISOString(),
    };
  }

  function resolve(row: DecisionRequestRow, status: DecisionStatus, answer: string | null, answeredBy: string | null): DecisionRequestRow {
    const at = new Date();
    const outputPath = outputWriter.write({
      ...toOutput(row),
      status,
      answer,
      answeredBy,
      resolvedAt: at.toISOString(),
    });

    const updated = repository.update(row.id, {
      status,
      answer,
      answeredBy,
      answeredAt: at,
      outputPath,
    });
    if (updated === undefined) {
      throw notFound('DECISION_NOT_FOUND', `No existe la pregunta ${row.id}`);
    }
    return updated;
  }

  /** "2" sobre una pregunta con opciones se traduce al texto de la opcion. */
  function normalizeAnswer(row: DecisionRequestRow, rawAnswer: string): string {
    const options = parseOptions(row.optionsJson);
    if (options.length === 0) {
      return rawAnswer;
    }
    const index = Number.parseInt(rawAnswer.trim(), 10);
    if (Number.isInteger(index) && index >= 1 && index <= options.length) {
      return options[index - 1] ?? rawAnswer;
    }
    return rawAnswer;
  }

  return {
    create(input: unknown): DecisionRequestRow {
      const parsed = createDecisionSchema.safeParse(input);
      if (!parsed.success) {
        throw invalidInput(
          parsed.error.issues[0]?.message ?? 'Pregunta invalida',
          parsed.error.issues,
        );
      }
      const timeoutMinutes = parsed.data.timeoutMinutes ?? deps.defaultTimeoutMinutes;
      return repository.create({
        id: randomUUID(),
        source: parsed.data.source,
        question: parsed.data.question,
        context: parsed.data.context ?? null,
        optionsJson: JSON.stringify(parsed.data.options),
        status: 'pending',
        expiresAt: new Date(Date.now() + timeoutMinutes * 60_000),
      });
    },

    get(id: string): DecisionRequestRow {
      const row = repository.findById(id);
      if (row === undefined) {
        throw notFound('DECISION_NOT_FOUND', `No existe la pregunta ${id}`);
      }
      return row;
    },

    listAwaiting(limit: number = LIST_LIMIT): DecisionRequestRow[] {
      return repository.listByStatus(['pending', 'sent'], limit);
    },

    listRecent: (limit: number = LIST_LIMIT) => repository.listRecent(limit),

    /**
     * Los ids son uuid: por WhatsApp se muestran los primeros 8 caracteres y
     * se acepta ese prefijo mientras identifique una sola pregunta abierta.
     */
    resolveIdPrefix(prefix: string): string {
      const needle = prefix.trim().toLowerCase();
      if (needle.length < 4) {
        throw invalidInput('Pasa al menos 4 caracteres del id');
      }
      const matches = repository
        .listByStatus(['pending', 'sent'], LIST_LIMIT)
        .filter((row) => row.id.toLowerCase().startsWith(needle));

      const first = matches[0];
      if (first === undefined) {
        throw notFound('DECISION_NOT_FOUND', `Ninguna pregunta abierta empieza con "${needle}"`);
      }
      if (matches.length > 1) {
        throw conflict('DECISION_AMBIGUOUS_ID', `"${needle}" identifica ${matches.length} preguntas`);
      }
      return first.id;
    },

    /** Marca como enviadas las pendientes. El dispatcher las manda por WhatsApp. */
    takePending(limit: number = LIST_LIMIT): DecisionRequestRow[] {
      const pending = repository.listByStatus(['pending'], limit);
      const sentAt = new Date();
      const sent: DecisionRequestRow[] = [];
      for (const row of pending) {
        const updated = repository.update(row.id, { status: 'sent', sentAt });
        if (updated !== undefined) {
          sent.push(updated);
        }
      }
      return sent;
    },

    answer(id: string, rawAnswer: string, answeredBy: string): DecisionRequestRow {
      const text = rawAnswer.trim();
      if (text.length === 0) {
        throw invalidInput('La respuesta no puede estar vacia');
      }
      const row = repository.findById(id);
      if (row === undefined) {
        throw notFound('DECISION_NOT_FOUND', `No existe la pregunta ${id}`);
      }
      if (row.status !== 'pending' && row.status !== 'sent') {
        throw conflict('DECISION_ALREADY_RESOLVED', `La pregunta ${id} ya estaba ${row.status}`);
      }
      return resolve(row, 'answered', normalizeAnswer(row, text), answeredBy);
    },

    /** Texto libre del usuario: contesta la pregunta enviada mas vieja. */
    answerOldestAwaiting(rawAnswer: string, answeredBy: string): DecisionRequestRow | undefined {
      const row = repository.findOldestAwaitingAnswer();
      if (row === undefined) {
        return undefined;
      }
      const text = rawAnswer.trim();
      if (text.length === 0) {
        return undefined;
      }
      return resolve(row, 'answered', normalizeAnswer(row, text), answeredBy);
    },

    cancel(id: string): DecisionRequestRow {
      const row = repository.findById(id);
      if (row === undefined) {
        throw notFound('DECISION_NOT_FOUND', `No existe la pregunta ${id}`);
      }
      if (row.status !== 'pending' && row.status !== 'sent') {
        throw conflict('DECISION_ALREADY_RESOLVED', `La pregunta ${id} ya estaba ${row.status}`);
      }
      return resolve(row, 'cancelled', null, null);
    },

    /** Vence lo que nadie contesto: quien pregunta no se queda esperando para siempre. */
    expireOverdue(now: Date = new Date()): DecisionRequestRow[] {
      return repository
        .listExpired(now)
        .map((row) => resolve(row, 'expired', null, null));
    },
  };
}
