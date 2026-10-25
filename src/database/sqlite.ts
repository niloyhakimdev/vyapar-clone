import * as SQLite from 'expo-sqlite';
import { ENV } from '../config/env';
import { ERP_SQLITE_SCHEMA_VERSION, createTableStatements, indexStatements } from './sqliteSchema';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let resetPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function addColumnIfMissing(
  db: SQLite.SQLiteDatabase,
  tableName: string,
  columnName: string,
  columnDefinition: string,
) {
  try {
    const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tableName});`);
    if (columns.some((column) => column.name === columnName)) {
      return;
    }
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefinition};`);
  } catch {
    // If column already exists or table is not ready, safely proceed
  }
}

/**
 * Self-healing schema validation: ensures all essential columns always exist
 * regardless of PRAGMA user_version history.
 */
async function ensureAllColumnsExist(db: SQLite.SQLiteDatabase) {
  try {
    // products table
    await addColumnIfMissing(db, 'products', 'secondary_unit', 'secondary_unit TEXT');
    await addColumnIfMissing(db, 'products', 'conversion_rate', 'conversion_rate REAL NOT NULL DEFAULT 1');
    await addColumnIfMissing(db, 'products', 'opening_stock_value', 'opening_stock_value REAL NOT NULL DEFAULT 0');
    await addColumnIfMissing(db, 'products', 'location', 'location TEXT');
    await addColumnIfMissing(db, 'products', 'description', 'description TEXT');
    await addColumnIfMissing(db, 'products', 'image_uri', 'image_uri TEXT');
    await addColumnIfMissing(db, 'products', 'batch_enabled', 'batch_enabled INTEGER NOT NULL DEFAULT 0');
    await addColumnIfMissing(db, 'products', 'serial_enabled', 'serial_enabled INTEGER NOT NULL DEFAULT 0');

    // customers table
    await addColumnIfMissing(db, 'customers', 'credit_limit', 'credit_limit REAL NOT NULL DEFAULT 0');

    // suppliers table
    await addColumnIfMissing(db, 'suppliers', 'credit_limit', 'credit_limit REAL NOT NULL DEFAULT 0');

    // invoices table
    await addColumnIfMissing(db, 'invoices', 'source_invoice_id', 'source_invoice_id TEXT');
    await addColumnIfMissing(db, 'invoices', 'reference_no', 'reference_no TEXT');
    await addColumnIfMissing(db, 'invoices', 'metadata', 'metadata TEXT');
    await addColumnIfMissing(db, 'invoices', 'paid_amount', 'paid_amount REAL NOT NULL DEFAULT 0');
    await addColumnIfMissing(db, 'invoices', 'balance_due', 'balance_due REAL NOT NULL DEFAULT 0');

    // payments table
    await addColumnIfMissing(db, 'payments', 'invoice_id', 'invoice_id TEXT');
  } catch (err) {
    console.warn('[SQLite] Column validation warning:', err);
  }
}

async function runSqliteMigrations(db: SQLite.SQLiteDatabase, fromVersion: number) {
  if (fromVersion < 1) {
    try {
      await db.execAsync('PRAGMA foreign_keys = ON;');
    } catch {}
  }
  if (fromVersion < 2) {
    await addColumnIfMissing(db, 'invoices', 'source_invoice_id', 'source_invoice_id TEXT');
    await addColumnIfMissing(db, 'invoices', 'reference_no', 'reference_no TEXT');
    await addColumnIfMissing(db, 'invoices', 'metadata', 'metadata TEXT');
  }
  if (fromVersion < 3) {
    await addColumnIfMissing(db, 'products', 'secondary_unit', 'secondary_unit TEXT');
    await addColumnIfMissing(db, 'products', 'conversion_rate', 'conversion_rate REAL NOT NULL DEFAULT 1');
    await addColumnIfMissing(db, 'products', 'opening_stock_value', 'opening_stock_value REAL NOT NULL DEFAULT 0');
    await addColumnIfMissing(db, 'products', 'location', 'location TEXT');
    await addColumnIfMissing(db, 'products', 'description', 'description TEXT');
  }
  if (fromVersion < 4) {
    await addColumnIfMissing(db, 'products', 'image_uri', 'image_uri TEXT');
  }
  if (fromVersion < 5) {
    await addColumnIfMissing(db, 'customers', 'credit_limit', 'credit_limit REAL NOT NULL DEFAULT 0');
    await addColumnIfMissing(db, 'suppliers', 'credit_limit', 'credit_limit REAL NOT NULL DEFAULT 0');
  }
}

async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');

  for (const statement of createTableStatements) {
    await db.execAsync(statement);
  }

  for (const statement of indexStatements) {
    await db.execAsync(statement);
  }

  // Always self-heal columns
  await ensureAllColumnsExist(db);

  let currentVersion = 0;
  try {
    const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
    currentVersion = Number(versionRow?.user_version ?? 0);
  } catch {
    currentVersion = 0;
  }

  if (currentVersion < ERP_SQLITE_SCHEMA_VERSION) {
    await runSqliteMigrations(db, currentVersion);
    await db.execAsync(`PRAGMA user_version = ${ERP_SQLITE_SCHEMA_VERSION};`);
  }
}

export async function getSqliteDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const db = await SQLite.openDatabaseAsync(ENV.databaseName);
        await initSchema(db);
        dbInstance = db;
        return db;
      } catch (error) {
        initPromise = null;
        dbInstance = null;
        throw error;
      }
    })();
  }
  return initPromise;
}

export async function initializeSqliteDatabase(): Promise<SQLite.SQLiteDatabase> {
  return getSqliteDatabase();
}

function isStaleConnectionError(error: unknown): boolean {
  const msg = String(error ?? '');
  // NEVER check 'NativeDatabase' - that matches normal SQL errors like missing column!
  return (
    msg.includes('NullPointerException') ||
    msg.includes('AccessClosedResourceException') ||
    msg.includes('database is closed') ||
    msg.includes('Connection closed')
  );
}

async function reconnectDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (resetPromise) {
    return resetPromise;
  }
  resetPromise = (async () => {
    try {
      if (dbInstance) {
        try {
          await dbInstance.closeAsync();
        } catch {}
      }
    } catch {}
    dbInstance = null;
    initPromise = null;
    try {
      const db = await getSqliteDatabase();
      return db;
    } finally {
      resetPromise = null;
    }
  })();
  return resetPromise;
}

async function withDb<T>(operation: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  let db = await getSqliteDatabase();
  try {
    return await operation(db);
  } catch (error) {
    if (isStaleConnectionError(error)) {
      console.warn('[SQLite] Reconnecting after connection error...', error);
      db = await reconnectDatabase();
      return await operation(db);
    }
    throw error;
  }
}

function cleanParams(params: unknown[]): unknown[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

export async function runInTransaction<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  return withDb(async (db) => {
    let result: T;
    await db.withTransactionAsync(async () => {
      result = await task(db);
    });
    return result!;
  });
}

export async function execute(sql: string, params: unknown[] = []) {
  return withDb(async (db) => {
    const clean = cleanParams(params);
    return db.runAsync(sql, ...(clean as SQLite.SQLiteVariadicBindParams));
  });
}

export async function queryAll<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return withDb(async (db) => {
    const clean = cleanParams(params);
    return db.getAllAsync<T>(sql, ...(clean as SQLite.SQLiteVariadicBindParams));
  });
}

export async function queryFirst<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  return withDb(async (db) => {
    const clean = cleanParams(params);
    return db.getFirstAsync<T>(sql, ...(clean as SQLite.SQLiteVariadicBindParams));
  });
}
