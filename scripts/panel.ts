import process from 'node:process';
import { createContainer } from '../src/container.js';
import { closeDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { startPanel } from '../src/panel/panel.server.js';
import { logger } from '../src/shared/logger.js';

/**
 * Levanta solo el panel (sin conexion a WhatsApp), util para editar comandos
 * con el bot apagado. Escucha unicamente en 127.0.0.1.
 */
async function main(): Promise<void> {
  runMigrations();
  const container = createContainer({ describeStatus: () => 'Panel sin bot.' });
  const panel = await startPanel(container);

  const shutdown = (): void => {
    void panel.close().finally(() => {
      closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'No se pudo levantar el panel');
  process.exitCode = 1;
});
