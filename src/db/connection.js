import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const defaultDatabasePath = path.join(projectRoot, 'data', 'ticketing.db');

export function createDatabase(databasePath = defaultDatabasePath) {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const database = new DatabaseSync(databasePath);
  database.exec('PRAGMA foreign_keys = ON');
  const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');
  database.exec(fs.readFileSync(schemaPath, 'utf8'));
  return database;
}

let sharedDatabase;

export function getDatabase(databasePath = defaultDatabasePath) {
  if (!sharedDatabase) sharedDatabase = createDatabase(databasePath);
  return sharedDatabase;
}

export function closeDatabase() {
  if (sharedDatabase) {
    sharedDatabase.close();
    sharedDatabase = undefined;
  }
}
