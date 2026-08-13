import path from 'node:path';
import process from 'node:process';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { createDb } from './client.js';

const MIGRATIONS_FOLDER = path.resolve(process.cwd(), 'drizzle');

/**
 * Aplica las migraciones versionadas del repo. Es idempotente: drizzle lleva
 * su propia tabla de control, correrlo dos veces no duplica nada.
 */
export function runMigrations(dbPath?: string): void {
  const { db, sqlite } = createDb(dbPath);
  try {
    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    sqlite.close();
  }
}
