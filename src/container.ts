import { env } from './config/env.js';
import { getDb } from './db/client.js';
import { createCoreCommands } from './modules/core/core.commands.js';
import { createDecisionCommands } from './modules/decision-bridge/decision.commands.js';
import { createDecisionOutputWriter } from './modules/decision-bridge/decision.output.js';
import { createDecisionRepository } from './modules/decision-bridge/decision.repository.js';
import { createDecisionService } from './modules/decision-bridge/decision.service.js';
import { createEventsRepository } from './modules/events/events.repository.js';
import { createEventsService } from './modules/events/events.service.js';
import { createRemindersCommands } from './modules/reminders/reminders.commands.js';
import { createRemindersRepository } from './modules/reminders/reminders.repository.js';
import { createRemindersService } from './modules/reminders/reminders.service.js';
import { createSettingsRepository } from './modules/settings/settings.repository.js';
import { createSettingsService } from './modules/settings/settings.service.js';
import { createCommandRegistry } from './whatsapp/command-registry.js';

export type Container = ReturnType<typeof createContainer>;

export type ContainerOptions = {
  /** Texto que devuelve /estado. Lo inyecta el proceso que sepa el estado real. */
  describeStatus?: () => string;
};

/**
 * Raiz de composicion. Bot, panel y scripts arman las mismas piezas desde aca
 * para no duplicar cableado ni abrir dos veces la base.
 */
export function createContainer(options: ContainerOptions = {}) {
  const db = getDb();

  const events = createEventsService(createEventsRepository(db));
  const reminders = createRemindersService(createRemindersRepository(db));
  const decisions = createDecisionService({
    repository: createDecisionRepository(db),
    outputWriter: createDecisionOutputWriter(env.DECISION_OUTPUT_DIR),
    defaultTimeoutMinutes: env.DECISION_TIMEOUT_MINUTES,
  });

  const registry = createCommandRegistry();

  const settings = createSettingsService({
    repository: createSettingsRepository(db),
    reservedTriggers: () =>
      registry.list().flatMap((definition) => [definition.name, ...(definition.aliases ?? [])]),
  });

  registry.registerAll(
    createCoreCommands({
      prefix: env.COMMAND_PREFIX,
      listCommands: () => registry.list(),
      listCustomCommands: () => settings.listCustomCommands(),
      describeStatus: options.describeStatus ?? (() => 'Bot en marcha.'),
    }),
  );
  registry.registerAll(createRemindersCommands(reminders));
  registry.registerAll(createDecisionCommands(decisions));

  return { db, events, reminders, decisions, settings, registry };
}
