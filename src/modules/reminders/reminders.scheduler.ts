import { childLogger } from '../../shared/logger.js';
import { formatDueDate } from './reminders.time.js';
import type { RemindersService } from './reminders.service.js';

const log = childLogger('reminders.scheduler');

export type SchedulerDeps = {
  service: RemindersService;
  notify: (text: string) => Promise<void>;
  /** Cada cuanto se revisa la tabla. 30s alcanza para avisos al minuto. */
  intervalMs?: number;
};

export type Scheduler = {
  start: () => void;
  stop: () => void;
  /** Un ciclo suelto: lo usan los tests y el arranque para no esperar el primer tick. */
  tick: () => Promise<number>;
};

/**
 * Job interno con `setInterval` de node:timers. No hace falta un cron externo:
 * la unica periodicidad del proyecto es este barrido.
 */
export function createReminderScheduler(deps: SchedulerDeps): Scheduler {
  const intervalMs = deps.intervalMs ?? 30_000;
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  async function tick(): Promise<number> {
    if (running) {
      return 0;
    }
    running = true;
    try {
      const due = deps.service.takeDue();
      for (const item of due) {
        const when = item.dueAt === null ? '' : ` (${formatDueDate(item.dueAt)})`;
        await deps.notify(`⏰ Recordatorio #${item.id}${when}\n${item.title}`);
      }
      return due.length;
    } catch (error) {
      log.error({ err: error }, 'Fallo el barrido de recordatorios');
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
      log.info({ intervalMs }, 'Scheduler de recordatorios activo');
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
