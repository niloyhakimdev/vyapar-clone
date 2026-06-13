import * as SQLite from 'expo-sqlite';
import { ENV } from '../config/env';
import { ERP_SQLITE_SCHEMA_VERSION, createTableStatements, indexStatements } from './sqliteSchema';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getSqliteDatabase() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(ENV.databaseName);
  }
  return dbPromise;
}

export async function initializeSqliteDatabase() {
  const db = await getSqliteDatabase();
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = Number(versionRow?.user_version ?? 0);
  if (currentVersion > ERP_SQLITE_SCHEMA_VERSION) {
    return db;
  }
  await db.withTransactionAsync(async () => {
    for (const statement of createTableStatements) {
      await db.execAsync(statement);
    }
    for (const statement of indexStatements) {
      await db.execAsync(statement);
    }
    await runSqliteMigrations(db, currentVersion);
    await db.execAsync(`PRAGMA user_version = ${ERP_SQLITE_SCHEMA_VERSION};`);
  });
  return db;
}

async function runSqliteMigrations(db: SQLite.SQLiteDatabase, fromVersion: number) {
  if (fromVersion < 1) {
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
  if (fromVersion < 2) {
    await addColumnIfMissing(db, 'invoices', 'source_invoice_id', 'source_invoice_id TEXT');
    await addColumnIfMissing(db, 'invoices', 'reference_no', 'reference_no TEXT');
    await addColumnIfMissing(db, 'invoices', 'metadata', 'metadata TEXT');
  }
}

async function addColumnIfMissing(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string,
  columnDefinition: string,
) {
  const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName});`);
  if (columns.some((column) => column.name === columnName)) {
    return;
  }
  await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefinition};`);
}

export async function runInTransaction<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>) {
  const db = await getSqliteDatabase();
  let result: T;
  await db.withTransactionAsync(async () => {
    result = await task(db);
  });
  return result!;
}

export async function execute(sql: string, params: unknown[] = []) {
  const db = await getSqliteDatabase();
  return db.runAsync(sql, ...(params as SQLite.SQLiteVariadicBindParams));
}

export async function queryAll<T>(sql: string, params: unknown[] = []) {
  const db = await getSqliteDatabase();
  return db.getAllAsync<T>(sql, ...(params as SQLite.SQLiteVariadicBindParams));
}

export async function queryFirst<T>(sql: string, params: unknown[] = []) {
  const db = await getSqliteDatabase();
  return db.getFirstAsync<T>(sql, ...(params as SQLite.SQLiteVariadicBindParams));
}
