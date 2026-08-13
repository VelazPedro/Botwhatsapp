import process from 'node:process';
import { env, LOOPBACK_HOST } from './config/env.js';
import { createContainer } from './container.js';
import { closeDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { createDecisionDispatcher } from './modules/decision-bridge/decision.dispatcher.js';
import { shortId } from './modules/decision-bridge/decision.commands.js';
import { createReminderScheduler } from './modules/reminders/reminders.scheduler.js';
import { startPanel } from './panel/panel.server.js';
import { logger } from './shared/logger.js';
import { createWhatsappConnection } from './whatsapp/whatsapp.connection.js';
import { createWhatsappRouter } from './whatsapp/whatsapp.router.js';

async function main(): Promise<void> {
  runMigrations();

  let describeStatusFn = (): string => 'Arrancando…';
  const container = createContainer({ describeStatus: () => describeStatusFn() });
  const { events, decisions, settings } = container;

  const connection = createWhatsappConnection({
    onStatusChange: (status, detail) => {
      settings.setSetting('runtime.whatsapp-status', status);
      settings.setSetting('runtime.whatsapp-status-at', new Date().toISOString());
      events.info('whatsapp.status', `Conexion: ${status}`, detail === undefined ? {} : { detail });
    },
    onMessage: async (message) => {
      const outcome = await router.handle(message);
      if (outcome.kind === 'failed') {
        events.error('command.failed', `Fallo el comando ${outcome.command}`);
      } else if (outcome.kind === 'handled') {
        events.info('command.handled', `Comando ${outcome.command}`);
      }
    },
  });

  const notifyOwner = (text: string): Promise<void> => connection.sendText(env.OWNER_JID, text);

  const router = createWhatsappRouter({
    prefix: env.COMMAND_PREFIX,
    registry: container.registry,
    sender: connection,
    isAllowedSender: (jid) => env.ALLOWED_JIDS.includes(jid),
    customCommandLookup: (trigger) => settings.findEnabledCustomCommand(trigger),
    isFeatureEnabled: (feature) => settings.isFeatureEnabled(feature),
    onPlainText: async (message) => {
      // Texto suelto del usuario: si hay una pregunta esperando, es la respuesta.
      if (!settings.isFeatureEnabled('decision-bridge')) {
        return false;
      }
      const answered = decisions.answerOldestAwaiting(message.text, message.senderJid);
      if (answered === undefined) {
        return false;
      }
      events.info('decision.answered', `Respondida [${shortId(answered.id)}] de ${answered.source}`);
      await connection.sendText(message.chatJid, `Anotado para ${answered.source}. Gracias.`);
      return true;
    },
  });

  const scheduler = createReminderScheduler({
    service: container.reminders,
    notify: notifyOwner,
  });

  const dispatcher = createDecisionDispatcher({
    service: decisions,
    notify: notifyOwner,
  });

  describeStatusFn = () => {
    const features = settings.listFeatures();
    const flags = Object.entries(features)
      .map(([name, enabled]) => `${enabled ? '✅' : '⛔'} ${name}`)
      .join('\n');
    return [
      `Conexion: ${connection.getStatus()}`,
      `Pendientes: ${String(container.reminders.listPending().length)}`,
      `Preguntas abiertas: ${String(decisions.listAwaiting().length)}`,
      '',
      flags,
    ].join('\n');
  };

  await connection.start();
  scheduler.start();
  dispatcher.start();

  const panel = await startPanel(container);
  events.info('bot.started', 'Bot y panel en marcha', {
    panel: `http://${LOOPBACK_HOST}:${String(env.PANEL_PORT)}`,
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info({ signal }, 'Cerrando');
    scheduler.stop();
    dispatcher.stop();
    void panel
      .close()
      .then(() => connection.stop())
      .finally(() => {
        closeDb();
        process.exit(0);
      });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'El bot no pudo arrancar');
  process.exitCode = 1;
});
