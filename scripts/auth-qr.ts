import process from 'node:process';
import { env } from '../src/config/env.js';
import { logger } from '../src/shared/logger.js';
import { createWhatsappConnection } from '../src/whatsapp/whatsapp.connection.js';

/**
 * Vincula el dispositivo o renueva la sesion. Correlo desde la red de casa:
 * el QR autentica el numero personal y no tiene por que pasar por la red del
 * trabajo. Al conectar, la sesion queda en DATA_DIR/wa-auth y el script sale.
 */
async function main(): Promise<void> {
  logger.info({ authDir: env.WA_AUTH_DIR }, 'Esperando el QR');

  const connection = createWhatsappConnection({
    onMessage: () => Promise.resolve(),
    onStatusChange: (status) => {
      if (status === 'connected') {
        logger.info('Sesion vinculada. Ya podes correr "pnpm dev".');
        void connection.stop().then(() => {
          process.exit(0);
        });
      }
      if (status === 'logged-out') {
        logger.error('WhatsApp rechazo la sesion. Borra DATA_DIR/wa-auth y volve a intentar.');
        process.exit(1);
      }
    },
  });

  await connection.start();
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'No se pudo generar el QR');
  process.exitCode = 1;
});
