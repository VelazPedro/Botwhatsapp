import { mkdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import Database from 'better-sqlite3';
import { env } from '../src/config/env.js';
import { logger } from '../src/shared/logger.js';

/**
 * Copia la base a DATA_DIR/backups. Usa la API de backup de SQLite en vez de
 * copiar el archivo a mano: con WAL activo, copiar el .sqlite suelto puede
 * dejar una copia inconsistente. El backup se queda local, no se sube a ningun lado.
 */
function main(): void {
  mkdirSync(env.BACKUP_DIR, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(env.BACKUP_DIR, `assistant-${stamp}.sqlite`);

  const source = new Database(env.DB_PATH, { readonly: true });
  try {
    source
      .backup(target)
      .then(() => {
        logger.info({ target }, 'Backup listo');
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, 'Fallo el backup');
        process.exitCode = 1;
      })
      .finally(() => {
        source.close();
      });
  } catch (error) {
    source.close();
    throw error;
  }
}

main();
