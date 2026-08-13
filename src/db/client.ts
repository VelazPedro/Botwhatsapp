import { mkdirSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { env } from '../config/env.js';
import * as schema from './schema.js';

export type Db = ReturnType<typeof createDb>['db'];

export function createDb(dbPath: string = env.DB_PATH) {
  mkdirSync(path.dirname(dbPath), { recursive: true });

  const sqlite = new Database(dbPath);
  // WAL: el panel y el bot son dos procesos distintos sobre el mismo archivo.
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  const db = drizzle(sqlite, { schema });
  return { db, sqlite };
}

let singleton: { db: Db; sqlite: Database.Database } | undefined;

export function getDb(): Db {
  singleton ??= createDb();
  return singleton.db;
}

export function closeDb(): void {
  singleton?.sqlite.close();
  singleton = undefined;
}
