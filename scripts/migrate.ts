import process from 'node:process';
import { runMigrations } from '../src/db/migrate.js';
import { env } from '../src/config/env.js';
import { logger } from '../src/shared/logger.js';

try {
  runMigrations();
  logger.info({ dbPath: env.DB_PATH }, 'Migraciones aplicadas');
} catch (error) {
  logger.error({ err: error }, 'Fallaron las migraciones');
  process.exitCode = 1;
}
