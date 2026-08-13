import { childLogger } from '../../shared/logger.js';
import { formatQuestion, shortId } from './decision.commands.js';
import type { DecisionService } from './decision.service.js';

const log = childLogger('decision.dispatcher');

export type DispatcherDeps = {
  service: DecisionService;
  notify: (text: string) => Promise<void>;
  /** Un proceso externo puede dejar una pregunta en cualquier momento. */
  intervalMs?: number;
};

export type DecisionDispatcher = {
  start: () => void;
  stop: () => void;
  tick: () => Promise<number>;
};

export function createDecisionDispatcher(deps: DispatcherDeps): DecisionDispatcher {
  const intervalMs = deps.intervalMs ?? 3_000;
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  async function tick(): Promise<number> {
    if (running) {
      return 0;
    }
    running = true;
    try {
      for (const expired of deps.service.expireOverdue()) {
        log.warn({ id: expired.id, source: expired.source }, 'Pregunta vencida sin respuesta');
        await deps.notify(
          `⌛ La pregunta [${shortId(expired.id)}] de ${expired.source} vencio sin respuesta.`,
        );
      }

      const toSend = deps.service.takePending();
      for (const row of toSend) {
        await deps.notify(formatQuestion(row));
      }
      return toSend.length;
    } catch (error) {
      log.error({ err: error }, 'Fallo el despacho de preguntas');
      return 0;
    } finally {
      running = false;
    }
  }

  return {
    start() {
      if (timer !== null) {
        return;
      }
      timer = setInterval(() => {
        void tick();
      }, intervalMs);
      timer.unref();
      log.info({ intervalMs }, 'Puente de decision activo');
    },

    stop() {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    },

    tick,
  };
}
