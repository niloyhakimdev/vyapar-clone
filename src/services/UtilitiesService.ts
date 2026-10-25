import { Share } from 'react-native';
import CryptoJS from 'crypto-js';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { execute, queryAll, queryFirst, runInTransaction } from '../database/sqlite';
import { TableName, tableColumns } from '../database/sqliteSchema';
import { enqueueEntityMutation } from '../offline/offlineQueue';
import { getStoredSession, saveSession } from '../offline/tokenStorage';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';
import { getSettingValue, setSettingValue } from './SettingsPersistenceService';

export type BackupStorageType = 'local' | 'cloud' | 'google_drive' | 's3';
export type UtilityStatus = 'pending' | 'queued' | 'completed' | 'failed' | 'restored';
export type ImportModule = 'items' | 'inventory' | 'parties' | 'customers' | 'suppliers' | 'sales' | 'purchases' | 'expenses';
export type ExportModule =
  | 'sales_reports'
  | 'purchase_reports'
  | 'inventory_reports'
  | 'expense_reports'
  | 'cashflow_reports'
  | 'profit_loss_reports'
  | 'balance_sheet_reports'
  | 'party_ledgers'
  | 'full_database';
export type ExportFormat = 'excel' | 'csv' | 'pdf' | 'json';

export type BackupRecord = {
  id: string;
  company_id: string;
  file_name: string;
  file_uri: string;
  storage_type: BackupStorageType;
  status: UtilityStatus;
  size_bytes: number;
  metadata: string;
  created_at: string;
  restored_at?: string | null;
  sync_status: string;
};

export type UtilityLog = Record<string, unknown> & {
  id: string;
  company_id: string;
  created_at: string;
};

export type BackupPreview = {
  fileName: string;
  fileUri: string;
  metadata: BackupMetadata;
  counts: Record<string, number>;
  snapshot: BackupSnapshot;
};

export type BackupMetadata = {
  app: 'hisab-ghor';
  version: 1;
  companyId: string;
  createdAt: string;
  storageType: BackupStorageType;
  encrypted: boolean;
  format: 'portable-sqlite-snapshot';
  tables: string[];
};

export type BackupSnapshot = Partial<Record<TableName, Record<string, unknown>[]>>;

export type ImportIssue = {
  row: number;
  field: string;
  message: string;
};

export type ImportPreview = {
  module: ImportModule;
  fileName: string;
  fileUri: string;
  headers: string[];
  rows: Record<string, unknown>[];
  mapping: Record<string, string>;
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  errors: ImportIssue[];
};

export type ImportResult = {
  logId: string;
  totalRows: number;
  successRows: number;
  failedRows: number;
  errors: ImportIssue[];
};

export type ExportFilters = {
  startDate?: string;
  endDate?: string;
  category?: string;
  columns?: string[];
};

export type ExportResult = {
  id: string;
  fileName: string;
  fileUri: string;
  format: ExportFormat;
  module: ExportModule;
  rowCount: number;
};

const BACKUP_ROOT = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}hisabghor-backups/`;
const EXPORT_ROOT = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}hisabghor-exports/`;
const AUTO_BACKUP_KEY = 'utilities:auto_backup';

const BACKUP_TABLES: TableName[] = [
  'users',
  'business_profiles',
  'companies',
  'customers',
  'suppliers',
  'product_categories',
  'products',
  'taxes',
  'invoices',
  'invoice_items',
  'payments',
  'expense_categories',
  'expenses',
  'stock_movements',
  'cash_accounts',
  'cash_transactions',
  'cheques',
  'notifications',
  'settings',
  'sync_queue',
  'activity_logs',
  'reports_cache',
];

const RESTORE_TABLES: TableName[] = [
  'users',
  'business_profiles',
  'companies',
  'customers',
  'suppliers',
  'product_categories',
  'products',
  'taxes',
  'invoices',
  'invoice_items',
  'payments',
  'expense_categories',
  'expenses',
  'stock_movements',
  'cash_accounts',
  'cash_transactions',
  'cheques',
  'notifications',
  'settings',
  'sync_queue',
  'activity_logs',
  'reports_cache',
];

const IMPORT_REQUIRED_FIELDS: Record<ImportModule, string[]> = {
  items: ['name'],
  inventory: ['name'],
  parties: ['name'],
  customers: ['name'],
  suppliers: ['name'],
  sales: ['total'],
  purchases: ['total'],
  expenses: ['name', 'amount'],
};

const moduleLabels: Record<ExportModule | ImportModule, string> = {
  items: 'Items',
  inventory: 'Inventory',
  parties: 'Parties',
  customers: 'Customers',
  suppliers: 'Suppliers',
  sales: 'Sales',
  purchases: 'Purchases',
  expenses: 'Expenses',
  sales_reports: 'Sales Reports',
  purchase_reports: 'Purchase Reports',
  inventory_reports: 'Inventory Reports',
  expense_reports: 'Expense Reports',
  cashflow_reports: 'Cashflow Reports',
  profit_loss_reports: 'Profit/Loss Reports',
  balance_sheet_reports: 'Balance Sheet Reports',
  party_ledgers: 'Party Ledgers',
  full_database: 'Full Database',
};

export async function getUtilityStatus() {
  const companyId = await getActiveCompanyId();
  const autoBackup = await getSettingValue<boolean>(companyId, AUTO_BACKUP_KEY, false);
  const lastBackup = await queryFirst<BackupRecord>(
    'SELECT * FROM backups WHERE company_id = ? ORDER BY created_at DESC LIMIT 1',
    [companyId],
  );
  const pendingSync = await queryFirst<{ count: number }>(
    "SELECT COUNT(*) as count FROM sync_queue WHERE company_id = ? AND state IN ('pending', 'failed', 'conflict')",
    [companyId],
  );
  return {
    companyId,
    autoBackup,
    lastBackup,
    pendingSyncCount: Number(pendingSync?.count ?? 0),
  };
}

export async function setAutoBackupEnabled(enabled: boolean) {
  const companyId = await getActiveCompanyId();
  await setSettingValue(companyId, AUTO_BACKUP_KEY, enabled);
  await recordSyncLog(companyId, 'backup', 'queued', enabled ? 'Auto backup enabled.' : 'Auto backup disabled.', { enabled });
  return enabled;
}

export async function listBackups(limit = 20) {
  const companyId = await getActiveCompanyId();
  return queryAll<BackupRecord>(
    'SELECT * FROM backups WHERE company_id = ? ORDER BY created_at DESC LIMIT ?',
    [companyId, limit],
  );
}

export async function createBackup(storageType: BackupStorageType = 'local') {
  const companyId = await getActiveCompanyId();
  await ensureDirectory(BACKUP_ROOT);
  const createdAt = nowIso();
  const snapshot = await readBackupSnapshot(companyId);
  const metadata: BackupMetadata = {
    app: 'hisab-ghor',
    version: 1,
    companyId,
    createdAt,
    storageType,
    encrypted: true,
    format: 'portable-sqlite-snapshot',
    tables: BACKUP_TABLES,
  };
  const counts = countSnapshotRows(snapshot);
  const zipBytes = zipSync({
    'backup/database.sqlite': strToU8(JSON.stringify({ tables: snapshot }, null, 2)),
    'backup/settings.json': strToU8(JSON.stringify(snapshot.settings ?? [], null, 2)),
    'backup/metadata.json': strToU8(JSON.stringify({ ...metadata, counts }, null, 2)),
    'backup/media/business-profile-media.json': strToU8(JSON.stringify(extractMedia(snapshot), null, 2)),
  });
  const encrypted = encryptPayload(bytesToBase64(zipBytes), companyId);
  const fileName = `hisabghor-backup-${createdAt.replace(/[:.]/g, '-')}.hgbak.zip.enc`;
  const fileUri = `${BACKUP_ROOT}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, encrypted);
  const id = createId('backup');
  await execute(
    `INSERT INTO backups (id, company_id, file_name, file_uri, storage_type, status, size_bytes, metadata, created_at, sync_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced')`,
    [id, companyId, fileName, fileUri, storageType, storageType === 'local' ? 'completed' : 'queued', encrypted.length, JSON.stringify({ ...metadata, counts }), createdAt],
  );
  await enqueueEntityMutation({
    companyId,
    entityType: 'backups',
    entityId: id,
    operation: 'create',
    payload: { id, company_id: companyId, file_name: fileName, file_uri: fileUri, storage_type: storageType, metadata },
  });
  await recordSyncLog(
    companyId,
    'backup',
    storageType === 'local' ? 'completed' : 'queued',
    storageType === 'local' ? 'Local encrypted backup created.' : 'Cloud backup queued for the next sync.',
    { fileName, storageType, counts },
  );
  return {
    id,
    company_id: companyId,
    file_name: fileName,
    file_uri: fileUri,
    storage_type: storageType,
    status: storageType === 'local' ? 'completed' : 'queued',
    size_bytes: encrypted.length,
    metadata: JSON.stringify({ ...metadata, counts }),
    created_at: createdAt,
    sync_status: 'synced',
  } satisfies BackupRecord;
}

export async function pickBackupFilePreview() {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/octet-stream', 'application/zip', 'application/json', '*/*'],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  return readBackupPreview(asset.uri, asset.name || 'backup.hgbak.zip.enc');
}

export async function readBackupPreview(fileUri: string, fileName = 'backup.hgbak.zip.enc'): Promise<BackupPreview> {
  const companyId = await getActiveCompanyId();
  const encrypted = await FileSystem.readAsStringAsync(fileUri);
  const base64Zip = decryptPayload(encrypted, companyId);
  const files = unzipSync(base64ToBytes(base64Zip));
  const metadataFile = files['backup/metadata.json'];
  const databaseFile = files['backup/database.sqlite'];
  if (!metadataFile || !databaseFile) {
    throw new Error('Invalid backup file. Required metadata or database snapshot is missing.');
  }
  const metadata = JSON.parse(strFromU8(metadataFile)) as BackupMetadata & { counts?: Record<string, number> };
  if (metadata.app !== 'hisab-ghor' || metadata.version !== 1) {
    throw new Error('This backup format is not supported by this app version.');
  }
  const databaseDump = JSON.parse(strFromU8(databaseFile)) as { tables?: BackupSnapshot };
  const snapshot = databaseDump.tables ?? {};
  return {
    fileName,
    fileUri,
    metadata,
    counts: metadata.counts ?? countSnapshotRows(snapshot),
    snapshot,
  };
}

export async function restoreBackup(preview: BackupPreview) {
  const currentCompanyId = await getActiveCompanyId();
  validateBackupPreview(preview, currentCompanyId);
  const targetCompanyId = preview.metadata.companyId || currentCompanyId;

  await runInTransaction(async (db) => {
    const companyIdsToClean = Array.from(new Set([targetCompanyId, currentCompanyId].filter(Boolean)));
    for (const cid of companyIdsToClean) {
      for (const table of [...RESTORE_TABLES].reverse()) {
        await db.runAsync(`DELETE FROM ${table} WHERE company_id = ?`, cid);
      }
    }
    for (const table of RESTORE_TABLES) {
      const rows = preview.snapshot[table] ?? [];
      for (const row of rows) {
        const normalizedRow: Record<string, unknown> = { ...row, company_id: row.company_id || targetCompanyId };
        const columns = tableColumns[table].filter((column) => Object.prototype.hasOwnProperty.call(normalizedRow, column));
        if (!columns.length) continue;
        const placeholders = columns.map(() => '?').join(', ');
        const values = columns.map((column) => toSqlValue(normalizedRow[column]));
        await db.runAsync(`INSERT OR REPLACE INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, ...(values as any[]));
      }
    }
  });

  const restoredCompany = preview.snapshot.companies?.[0];
  const restoredProfile = preview.snapshot.business_profiles?.[0];
  const restoredUser = preview.snapshot.users?.[0];
  const existingSession = await getStoredSession();

  await saveSession({
    userId: String(restoredUser?.id || existingSession?.userId || 'restored_user'),
    companyId: targetCompanyId,
    roleId: 'owner',
    businessName: String(restoredProfile?.business_name || restoredCompany?.name || existingSession?.businessName || 'My Business'),
    phoneNumber: String(restoredUser?.phone || existingSession?.phoneNumber || ''),
    token: existingSession?.token || null,
  });

  const restoredAt = nowIso();
  await execute(
    `INSERT INTO backups (id, company_id, file_name, file_uri, storage_type, status, size_bytes, metadata, created_at, restored_at, sync_status)
     VALUES (?, ?, ?, ?, 'local', 'restored', 0, ?, ?, ?, 'synced')`,
    [createId('backup_restore'), targetCompanyId, preview.fileName, preview.fileUri, JSON.stringify(preview.metadata), restoredAt, restoredAt],
  );
  await recordSyncLog(targetCompanyId, 'restore', 'completed', 'Backup restored successfully.', { fileName: preview.fileName, counts: preview.counts });
}

export async function pickImportFile(module: ImportModule) {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'text/csv',
      'application/csv',
      'application/json',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      '*/*',
    ],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const rows = await parseImportFile(asset.uri, asset.name ?? 'import');
  return buildImportPreview(module, asset.name ?? 'import', asset.uri, rows);
}

export async function buildImportPreview(
  module: ImportModule,
  fileName: string,
  fileUri: string,
  rows: Record<string, unknown>[],
): Promise<ImportPreview> {
  const companyId = await getActiveCompanyId();
  const headers = Object.keys(rows[0] ?? {});
  const mapping = buildColumnMapping(headers);
  const existingKeys = await getExistingImportKeys(companyId, module);
  const errors: ImportIssue[] = [];
  let duplicateRows = 0;

  rows.forEach((row, index) => {
    const normalized = normalizeImportRow(row);
    for (const field of IMPORT_REQUIRED_FIELDS[module]) {
      if (!fieldValue(normalized, field)) {
        errors.push({ row: index + 2, field, message: `${readableField(field)} is required.` });
      }
    }
    const duplicateKey = importDuplicateKey(module, normalized);
    if (duplicateKey && existingKeys.has(duplicateKey)) {
      duplicateRows += 1;
      errors.push({ row: index + 2, field: 'duplicate', message: 'Matching record already exists.' });
    }
  });

  return {
    module,
    fileName,
    fileUri,
    headers,
    rows,
    mapping,
    totalRows: rows.length,
    validRows: rows.length - errors.filter((issue) => issue.field !== 'duplicate').length - duplicateRows,
    duplicateRows,
    errors: errors.slice(0, 100),
  };
}

export async function applyImport(preview: ImportPreview): Promise<ImportResult> {
  const companyId = await getActiveCompanyId();
  const existingKeys = await getExistingImportKeys(companyId, preview.module);
  const errors: ImportIssue[] = [];
  let successRows = 0;

  await runInTransaction(async (db) => {
    for (const [index, rawRow] of preview.rows.entries()) {
      const row = normalizeImportRow(rawRow);
      const validation = validateImportRow(preview.module, row, index + 2, existingKeys);
      if (validation.length) {
        errors.push(...validation);
        continue;
      }
      await insertImportRow(db, companyId, preview.module, row);
      const duplicateKey = importDuplicateKey(preview.module, row);
      if (duplicateKey) existingKeys.add(duplicateKey);
      successRows += 1;
    }
  });

  const logId = createId('import');
  const now = nowIso();
  await execute(
    `INSERT INTO import_logs (id, company_id, module, file_name, file_uri, status, total_rows, success_rows, failed_rows, errors, mapping, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      logId,
      companyId,
      preview.module,
      preview.fileName,
      preview.fileUri,
      errors.length ? 'completed_with_errors' : 'completed',
      preview.totalRows,
      successRows,
      preview.totalRows - successRows,
      JSON.stringify(errors),
      JSON.stringify(preview.mapping),
      now,
    ],
  );
  await enqueueEntityMutation({
    companyId,
    entityType: 'import_logs',
    entityId: logId,
    operation: 'create',
    payload: { id: logId, company_id: companyId, module: preview.module, file_name: preview.fileName, total_rows: preview.totalRows, success_rows: successRows },
  });
  await recordSyncLog(companyId, 'import', errors.length ? 'completed_with_errors' : 'completed', `Imported ${successRows} ${moduleLabels[preview.module]} rows.`, {
    module: preview.module,
    errors: errors.length,
  });
  return { logId, totalRows: preview.totalRows, successRows, failedRows: preview.totalRows - successRows, errors };
}

export async function listImportLogs(limit = 20) {
  const companyId = await getActiveCompanyId();
  return queryAll<UtilityLog>('SELECT * FROM import_logs WHERE company_id = ? ORDER BY created_at DESC LIMIT ?', [companyId, limit]);
}

export async function exportData(module: ExportModule, format: ExportFormat, filters: ExportFilters = {}): Promise<ExportResult> {
  const companyId = await getActiveCompanyId();
  await ensureDirectory(EXPORT_ROOT);
  const rows = await loadExportRows(companyId, module, filters);
  const selectedRows = filters.columns?.length ? rows.map((row) => pickColumns(row, filters.columns ?? [])) : rows;
  const createdAt = nowIso();
  const extension = format === 'excel' ? 'xlsx' : format;
  const fileName = `${module}-${createdAt.replace(/[:.]/g, '-')}.${extension}`;
  const fileUri = `${EXPORT_ROOT}${fileName}`;
  await writeExportFile(fileUri, format, moduleLabels[module], selectedRows);
  const logId = createId('export');
  await execute(
    `INSERT INTO export_logs (id, company_id, module, format, file_name, file_uri, filters, row_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
    [logId, companyId, module, format, fileName, fileUri, JSON.stringify(filters), selectedRows.length, createdAt],
  );
  await enqueueEntityMutation({
    companyId,
    entityType: 'export_logs',
    entityId: logId,
    operation: 'create',
    payload: { id: logId, company_id: companyId, module, format, file_name: fileName, row_count: selectedRows.length },
  });
  await recordSyncLog(companyId, 'export', 'completed', `Exported ${moduleLabels[module]} as ${format.toUpperCase()}.`, {
    module,
    format,
    rows: selectedRows.length,
  });
  return { id: logId, fileName, fileUri, format, module, rowCount: selectedRows.length };
}

export async function listExportLogs(limit = 20) {
  const companyId = await getActiveCompanyId();
  return queryAll<UtilityLog>('SELECT * FROM export_logs WHERE company_id = ? ORDER BY created_at DESC LIMIT ?', [companyId, limit]);
}

export async function shareUtilityFile(uri: string, title: string) {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { dialogTitle: title });
    return;
  }
  await Share.share({ title, url: uri, message: title });
}

export async function printUtilityFile(uri: string) {
  await Print.printAsync({ uri });
}

async function getActiveCompanyId() {
  const session = await getStoredSession();
  return session?.companyId || 'local_company';
}

async function ensureDirectory(uri: string) {
  await FileSystem.makeDirectoryAsync(uri, { intermediates: true }).catch(() => undefined);
}

async function readBackupSnapshot(companyId: string) {
  const snapshot: BackupSnapshot = {};
  for (const table of BACKUP_TABLES) {
    snapshot[table] = await queryAll<Record<string, unknown>>(`SELECT * FROM ${table} WHERE company_id = ?`, [companyId]);
  }
  return snapshot;
}

function countSnapshotRows(snapshot: BackupSnapshot) {
  return Object.fromEntries(Object.entries(snapshot).map(([table, rows]) => [table, rows?.length ?? 0]));
}

function extractMedia(snapshot: BackupSnapshot) {
  const profiles = snapshot.business_profiles ?? [];
  return profiles.map((profile) => ({
    id: profile.id,
    logo: profile.logo,
    signature: profile.signature,
  }));
}

const MASTER_BACKUP_SALT = 'hisabghor:app_backup_master_v1';
const MASTER_BACKUP_KEY = CryptoJS.SHA256(MASTER_BACKUP_SALT).toString();

function encryptPayload(payload: string, companyId: string) {
  return CryptoJS.AES.encrypt(payload, MASTER_BACKUP_KEY).toString();
}

function decryptPayload(payload: string, companyId: string) {
  // 1. Try master backup key (for modern backups)
  try {
    const decrypted = CryptoJS.AES.decrypt(payload, MASTER_BACKUP_KEY).toString(CryptoJS.enc.Utf8);
    if (decrypted) return decrypted;
  } catch {}

  // 2. Fallback to company-specific key (for older backups)
  try {
    const decrypted = CryptoJS.AES.decrypt(payload, backupKey(companyId)).toString(CryptoJS.enc.Utf8);
    if (decrypted) return decrypted;
  } catch {}

  // 3. Fallback to local_company default key
  try {
    const decrypted = CryptoJS.AES.decrypt(payload, backupKey('local_company')).toString(CryptoJS.enc.Utf8);
    if (decrypted) return decrypted;
  } catch {}

  throw new Error('Backup could not be decrypted. Please verify the backup file is valid.');
}

function backupKey(companyId: string) {
  return CryptoJS.SHA256(`hisabghor:${companyId}:backup:v1`).toString();
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  const chunkSize = 8192;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return CryptoJS.enc.Base64.stringify(CryptoJS.enc.Latin1.parse(binary));
}

function base64ToBytes(base64: string) {
  const binary = CryptoJS.enc.Latin1.stringify(CryptoJS.enc.Base64.parse(base64));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function validateBackupPreview(preview: BackupPreview, currentCompanyId: string) {
  if (preview.metadata.app !== 'hisab-ghor') throw new Error('Invalid backup file. Format not recognized.');
  if (!preview.snapshot.companies?.length && !preview.snapshot.business_profiles?.length && !Object.keys(preview.snapshot).length) {
    throw new Error('Backup preview has no data to restore.');
  }
}

async function parseImportFile(uri: string, fileName: string) {
  const lowerName = fileName.toLowerCase();
  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const workbook = XLSX.read(base64, { type: 'base64' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) return [];
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], { defval: '' });
  }
  const text = await FileSystem.readAsStringAsync(uri);
  if (lowerName.endsWith('.json')) {
    const parsed = JSON.parse(text) as unknown;
    if (Array.isArray(parsed)) return parsed.filter(isRecord) as Record<string, unknown>[];
    if (isRecord(parsed)) {
      const firstArray = Object.values(parsed).find(Array.isArray);
      return Array.isArray(firstArray) ? firstArray.filter(isRecord) as Record<string, unknown>[] : [parsed];
    }
    return [];
  }
  return parseCsv(text);
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      row.push(cell);
      cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const headers = rows.shift()?.map((header) => header.trim()) ?? [];
  return rows
    .filter((values) => values.some((value) => String(value).trim()))
    .map((values) => Object.fromEntries(headers.map((header, index) => [header || `Column ${index + 1}`, values[index] ?? ''])));
}

function buildColumnMapping(headers: string[]) {
  const mapping: Record<string, string> = {};
  for (const header of headers) {
    const normalized = normalizeKey(header);
    const field = synonymField(normalized);
    if (field) mapping[header] = field;
  }
  return mapping;
}

function normalizeImportRow(row: Record<string, unknown>) {
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    const field = synonymField(normalizeKey(key)) ?? normalizeKey(key);
    normalized[field] = value;
  }
  return normalized;
}

function normalizeKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function synonymField(key: string) {
  const synonyms: Record<string, string> = {
    item: 'name',
    itemname: 'name',
    product: 'name',
    productname: 'name',
    party: 'name',
    partyname: 'name',
    customer: 'name',
    customername: 'name',
    supplier: 'name',
    suppliername: 'name',
    businessname: 'name',
    qty: 'quantity',
    quantity: 'quantity',
    stock: 'current_stock',
    currentstock: 'current_stock',
    openingstock: 'current_stock',
    saleprice: 'sale_price',
    sellingprice: 'sale_price',
    rate: 'sale_price',
    price: 'sale_price',
    purchaseprice: 'purchase_price',
    cost: 'purchase_price',
    category: 'category',
    categoryname: 'category',
    invoiceno: 'invoice_no',
    billno: 'invoice_no',
    date: 'date',
    invoicedate: 'date',
    billdate: 'date',
    totalamount: 'total',
    total: 'total',
    amount: 'amount',
    discount: 'discount_total',
    tax: 'tax_total',
    phone: 'phone',
    mobile: 'phone',
    email: 'email',
    address: 'address',
    type: 'type',
    sku: 'sku',
    barcode: 'barcode',
    unit: 'unit',
    secondaryunit: 'secondary_unit',
    secondary_unit: 'secondary_unit',
    subunit: 'secondary_unit',
    sub_unit: 'secondary_unit',
    conversionrate: 'conversion_rate',
    conversion_rate: 'conversion_rate',
    conversion: 'conversion_rate',
    ratio: 'conversion_rate',
    creditlimit: 'credit_limit',
    credit_limit: 'credit_limit',
    openingstockvalue: 'opening_stock_value',
  };
  return synonyms[key];
}

async function getExistingImportKeys(companyId: string, module: ImportModule) {
  const keys = new Set<string>();
  if (module === 'items' || module === 'inventory') {
    const products = await queryAll<{ name: string; sku?: string | null }>('SELECT name, sku FROM products WHERE company_id = ? AND is_deleted = 0', [companyId]);
    products.forEach((product) => {
      keys.add(`name:${normalizeText(product.name)}`);
      if (product.sku) keys.add(`sku:${normalizeText(product.sku)}`);
    });
  } else if (module === 'suppliers') {
    const suppliers = await queryAll<{ name: string; phone?: string | null }>('SELECT name, phone FROM suppliers WHERE company_id = ? AND is_deleted = 0', [companyId]);
    suppliers.forEach((supplier) => keys.add(`supplier:${normalizeText(supplier.phone || supplier.name)}`));
  } else if (module === 'sales' || module === 'purchases') {
    const invoices = await queryAll<{ invoice_no: string }>('SELECT invoice_no FROM invoices WHERE company_id = ? AND type = ? AND is_deleted = 0', [
      companyId,
      module === 'sales' ? 'sale' : 'purchase',
    ]);
    invoices.forEach((invoice) => keys.add(`invoice:${normalizeText(invoice.invoice_no)}`));
  } else {
    const customers = await queryAll<{ name: string; phone?: string | null }>('SELECT name, phone FROM customers WHERE company_id = ? AND is_deleted = 0', [companyId]);
    customers.forEach((customer) => keys.add(`customer:${normalizeText(customer.phone || customer.name)}`));
  }
  return keys;
}

function validateImportRow(module: ImportModule, row: Record<string, unknown>, rowNumber: number, existingKeys: Set<string>) {
  const errors: ImportIssue[] = [];
  for (const field of IMPORT_REQUIRED_FIELDS[module]) {
    if (!fieldValue(row, field)) errors.push({ row: rowNumber, field, message: `${readableField(field)} is required.` });
  }
  const duplicateKey = importDuplicateKey(module, row);
  if (duplicateKey && existingKeys.has(duplicateKey)) {
    errors.push({ row: rowNumber, field: 'duplicate', message: 'Matching record already exists.' });
  }
  return errors;
}

function importDuplicateKey(module: ImportModule, row: Record<string, unknown>) {
  if (module === 'items' || module === 'inventory') {
    const sku = fieldValue(row, 'sku');
    return sku ? `sku:${normalizeText(sku)}` : fieldValue(row, 'name') ? `name:${normalizeText(fieldValue(row, 'name'))}` : '';
  }
  if (module === 'suppliers') return fieldValue(row, 'phone') ? `supplier:${normalizeText(fieldValue(row, 'phone'))}` : fieldValue(row, 'name') ? `supplier:${normalizeText(fieldValue(row, 'name'))}` : '';
  if (module === 'sales' || module === 'purchases') return fieldValue(row, 'invoice_no') ? `invoice:${normalizeText(fieldValue(row, 'invoice_no'))}` : '';
  return fieldValue(row, 'phone') ? `customer:${normalizeText(fieldValue(row, 'phone'))}` : fieldValue(row, 'name') ? `customer:${normalizeText(fieldValue(row, 'name'))}` : '';
}

async function insertImportRow(db: any, companyId: string, module: ImportModule, row: Record<string, unknown>) {
  const now = nowIso();
  if (module === 'items' || module === 'inventory') {
    const categoryName = fieldValue(row, 'category');
    const categoryId = categoryName ? await findOrCreateCategory(db, companyId, categoryName) : null;
    const stock = numberField(row, 'current_stock') || numberField(row, 'quantity');
    const salePrice = numberField(row, 'sale_price');
    const purchasePrice = numberField(row, 'purchase_price');
    const productId = createId('product');
    const unit = fieldValue(row, 'unit') || 'PCS';
    const secondaryUnit = optionalField(row, 'secondary_unit');
    const conversionRate = numberField(row, 'conversion_rate') || 1;

    await db.runAsync(
      `INSERT INTO products (id, company_id, category_id, name, sku, barcode, unit, secondary_unit, conversion_rate, sale_price, purchase_price, current_stock, low_stock_qty, batch_enabled, serial_enabled, status, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'active', ?, ?, 1, 'synced', 0)`,
      productId,
      companyId,
      categoryId,
      fieldValue(row, 'name'),
      optionalField(row, 'sku'),
      optionalField(row, 'barcode'),
      unit,
      secondaryUnit,
      conversionRate,
      salePrice,
      purchasePrice,
      stock,
      numberField(row, 'low_stock_qty'),
      now,
      now,
    );

    if (stock > 0) {
      await db.runAsync(
        `INSERT INTO stock_movements (id, company_id, product_id, type, quantity, unit_cost, reference_type, reference_id, notes, created_at, sync_status, is_deleted)
         VALUES (?, ?, ?, 'in', ?, ?, 'opening_stock', ?, 'Imported opening stock', ?, 'synced', 0)`,
        createId('stock_movement'),
        companyId,
        productId,
        stock,
        purchasePrice,
        productId,
        now,
      );
    }
    return;
  }
  if (module === 'suppliers') {
    await insertParty(db, 'suppliers', companyId, row, now);
    return;
  }
  if (module === 'parties') {
    const type = normalizeText(fieldValue(row, 'type'));
    await insertParty(db, type.includes('supplier') ? 'suppliers' : 'customers', companyId, row, now);
    return;
  }
  if (module === 'customers') {
    await insertParty(db, 'customers', companyId, row, now);
    return;
  }
  if (module === 'sales' || module === 'purchases') {
    const type = module === 'sales' ? 'sale' : 'purchase';
    const total = numberField(row, 'total') || numberField(row, 'amount');
    const discount = numberField(row, 'discount_total');
    const tax = numberField(row, 'tax_total');
    const invoiceNo = fieldValue(row, 'invoice_no') || `${type.toUpperCase()}-${Date.now()}`;
    await db.runAsync(
      `INSERT INTO invoices (id, company_id, type, invoice_no, party_id, invoice_date, subtotal, discount_total, tax_total, total, paid_amount, balance_due, payment_status, status, notes, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, 0, ?, 'unpaid', 'posted', ?, ?, ?, 1, 'synced', 0)`,
      createId('invoice'),
      companyId,
      type,
      invoiceNo,
      dateField(row),
      Math.max(total - tax + discount, 0),
      discount,
      tax,
      total,
      total,
      optionalField(row, 'notes'),
      now,
      now,
    );
    return;
  }
  await db.runAsync(
    `INSERT INTO expenses (id, company_id, category_id, expense_date, name, amount, tax_amount, payment_method, notes, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
    createId('expense'),
    companyId,
    dateField(row),
    fieldValue(row, 'name'),
    numberField(row, 'amount'),
    numberField(row, 'tax_total'),
    fieldValue(row, 'payment_method') || 'cash',
    optionalField(row, 'notes'),
    now,
    now,
  );
}

async function findOrCreateCategory(db: any, companyId: string, name: string) {
  const existing = await db.getFirstAsync('SELECT id FROM product_categories WHERE company_id = ? AND lower(name) = lower(?) AND is_deleted = 0 LIMIT 1', companyId, name) as { id?: string } | null;
  if (existing?.id) return existing.id;
  const id = createId('category');
  const now = nowIso();
  await db.runAsync(
    `INSERT INTO product_categories (id, company_id, name, description, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, '', ?, ?, 1, 'synced', 0)`,
    id,
    companyId,
    name,
    now,
    now,
  );
  return id;
}

async function insertParty(db: any, table: 'customers' | 'suppliers', companyId: string, row: Record<string, unknown>, now: string) {
  await db.runAsync(
    `INSERT INTO ${table} (id, company_id, name, phone, email, address, opening_balance, current_balance, credit_limit, status, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 1, 'synced', 0)`,
    createId(table === 'customers' ? 'customer' : 'supplier'),
    companyId,
    fieldValue(row, 'name'),
    optionalField(row, 'phone'),
    optionalField(row, 'email'),
    optionalField(row, 'address'),
    numberField(row, 'opening_balance'),
    numberField(row, 'current_balance') || numberField(row, 'opening_balance'),
    numberField(row, 'credit_limit'),
    now,
    now,
  );
}

async function loadExportRows(companyId: string, module: ExportModule, filters: ExportFilters) {
  const dateClause = makeDateClause(filters);
  if (module === 'sales_reports' || module === 'purchase_reports') {
    const type = module === 'sales_reports' ? 'sale' : 'purchase';
    return queryAll<Record<string, unknown>>(
      `SELECT invoice_no, invoice_date, subtotal, discount_total, tax_total, total, paid_amount, balance_due, payment_status, status
       FROM invoices WHERE company_id = ? AND type = ? AND is_deleted = 0 ${dateClause.sql} ORDER BY invoice_date DESC`,
      [companyId, type, ...dateClause.params],
    );
  }
  if (module === 'inventory_reports') {
    const categoryFilter = filters.category ? 'AND (pc.name = ? OR p.category_id = ?)' : '';
    return queryAll<Record<string, unknown>>(
      `SELECT p.name, p.sku, p.barcode, p.unit, p.secondary_unit, p.conversion_rate, pc.name as category, p.sale_price, p.purchase_price, p.current_stock, p.low_stock_qty, p.status
       FROM products p
       LEFT JOIN product_categories pc ON pc.id = p.category_id
       WHERE p.company_id = ? AND p.is_deleted = 0 ${categoryFilter}
       ORDER BY p.name ASC`,
      filters.category ? [companyId, filters.category, filters.category] : [companyId],
    );
  }
  if (module === 'cashflow_reports') {
    const payments = await queryAll<Record<string, unknown>>(
      `SELECT payment_date as date, direction, method, reference_no, amount, notes FROM payments
       WHERE company_id = ? AND is_deleted = 0 ${dateClause.sql.replace(/invoice_date/g, 'payment_date')} ORDER BY payment_date DESC`,
      [companyId, ...dateClause.params],
    );
    const expenses = await queryAll<Record<string, unknown>>(
      `SELECT expense_date as date, 'out' as direction, payment_method as method, name as reference_no, amount, notes FROM expenses
       WHERE company_id = ? AND is_deleted = 0 ${dateClause.sql.replace(/invoice_date/g, 'expense_date')} ORDER BY expense_date DESC`,
      [companyId, ...dateClause.params],
    );
    return [...payments, ...expenses].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }
  if (module === 'expense_reports') {
    return queryAll<Record<string, unknown>>(
      `SELECT e.expense_date, e.name, ec.name as category, ec.type as category_type,
              e.amount, e.tax_amount, e.payment_method, e.notes
       FROM expenses e
       LEFT JOIN expense_categories ec ON ec.id = e.category_id AND ec.company_id = e.company_id AND ec.is_deleted = 0
       WHERE e.company_id = ? AND e.is_deleted = 0 ${dateClause.sql.replace(/invoice_date/g, 'e.expense_date')}
       ORDER BY e.expense_date DESC`,
      [companyId, ...dateClause.params],
    );
  }
  if (module === 'profit_loss_reports') {
    const rows = await queryAll<{ type: string; total: number }>(
      `SELECT type, SUM(total) as total FROM invoices WHERE company_id = ? AND is_deleted = 0 ${dateClause.sql} GROUP BY type`,
      [companyId, ...dateClause.params],
    );
    const expense = await queryFirst<{ total: number }>(
      `SELECT SUM(amount) as total FROM expenses WHERE company_id = ? AND is_deleted = 0 ${dateClause.sql.replace(/invoice_date/g, 'expense_date')}`,
      [companyId, ...dateClause.params],
    );
    const sales = Number(rows.find((row) => row.type === 'sale')?.total ?? 0);
    const purchases = Number(rows.find((row) => row.type === 'purchase')?.total ?? 0);
    const expenses = Number(expense?.total ?? 0);
    return [{ sales, purchases, expenses, profit_loss: sales - purchases - expenses }];
  }
  if (module === 'balance_sheet_reports') {
    const cash = await queryFirst<{ cash: number }>(
      'SELECT COALESCE(SUM(current_balance), 0) as cash FROM cash_accounts WHERE company_id = ? AND is_deleted = 0',
      [companyId],
    );
    const stock = await queryFirst<{ stock: number }>(
      'SELECT COALESCE(SUM(current_stock * purchase_price), 0) as stock FROM products WHERE company_id = ? AND is_deleted = 0',
      [companyId],
    );
    const invoices = await queryAll<{ type: string; balance_due: number }>(
      `SELECT type, COALESCE(SUM(balance_due), 0) as balance_due
       FROM invoices
       WHERE company_id = ? AND is_deleted = 0 AND status != 'cancelled'
       GROUP BY type`,
      [companyId],
    );
    const receivable = Number(invoices.find((row) => row.type === 'sale')?.balance_due ?? 0);
    const payable = Number(invoices.find((row) => row.type === 'purchase')?.balance_due ?? 0);
    const assets = Number(cash?.cash ?? 0) + Number(stock?.stock ?? 0) + receivable;
    return [{
      cash: Number(cash?.cash ?? 0),
      stock: Number(stock?.stock ?? 0),
      receivable,
      payable,
      assets,
      liabilities: payable,
      equity: assets - payable,
    }];
  }
  if (module === 'party_ledgers') {
    const customers = await queryAll<Record<string, unknown>>(
      "SELECT 'Customer' as party_type, name, phone, email, address, opening_balance, current_balance, credit_limit, status FROM customers WHERE company_id = ? AND is_deleted = 0",
      [companyId],
    );
    const suppliers = await queryAll<Record<string, unknown>>(
      "SELECT 'Supplier' as party_type, name, phone, email, address, opening_balance, current_balance, credit_limit, status FROM suppliers WHERE company_id = ? AND is_deleted = 0",
      [companyId],
    );
    return [...customers, ...suppliers];
  }
  const snapshot = await readBackupSnapshot(companyId);
  return Object.entries(snapshot).map(([table, records]) => ({ table, records: records?.length ?? 0, data: JSON.stringify(records ?? []) }));
}

function makeDateClause(filters: ExportFilters) {
  const params: string[] = [];
  const clauses: string[] = [];
  if (filters.startDate) {
    clauses.push('invoice_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    clauses.push('invoice_date <= ?');
    params.push(filters.endDate);
  }
  return { sql: clauses.length ? `AND ${clauses.join(' AND ')}` : '', params };
}

async function writeExportFile(fileUri: string, format: ExportFormat, title: string, rows: Record<string, unknown>[]) {
  if (format === 'json') {
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(rows, null, 2));
    return;
  }
  if (format === 'csv') {
    await FileSystem.writeAsStringAsync(fileUri, rowsToCsv(rows));
    return;
  }
  if (format === 'excel') {
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Export');
    const base64 = XLSX.write(book, { type: 'base64', bookType: 'xlsx' }) as string;
    await FileSystem.writeAsStringAsync(fileUri, base64, { encoding: FileSystem.EncodingType.Base64 });
    return;
  }
  const pdf = await Print.printToFileAsync({ html: exportHtml(title, rows) });
  await FileSystem.copyAsync({ from: pdf.uri, to: fileUri });
}

function rowsToCsv(rows: Record<string, unknown>[]) {
  const headers = Array.from(rows.reduce((set, row) => {
    Object.keys(row).forEach((key) => set.add(key));
    return set;
  }, new Set<string>()));
  const lines = [headers.map(csvCell).join(',')];
  rows.forEach((row) => lines.push(headers.map((header) => csvCell(row[header])).join(',')));
  return lines.join('\n');
}

function exportHtml(title: string, rows: Record<string, unknown>[]) {
  const headers = Array.from(rows.reduce((set, row) => {
    Object.keys(row).forEach((key) => set.add(key));
    return set;
  }, new Set<string>()));
  const head = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('');
  const body = rows.map((row) => `<tr>${headers.map((header) => `<td>${escapeHtml(String(row[header] ?? ''))}</td>`).join('')}</tr>`).join('');
  return `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>
          body { font-family: Arial, sans-serif; color: #17212B; padding: 24px; }
          h1 { font-size: 20px; margin-bottom: 16px; }
          table { border-collapse: collapse; width: 100%; font-size: 11px; }
          th, td { border: 1px solid #D6DCE5; padding: 7px; text-align: left; }
          th { background: #EAF6FF; color: #0A83D8; }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(title)}</h1>
        <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      </body>
    </html>`;
}

function pickColumns(row: Record<string, unknown>, columns: string[]) {
  return Object.fromEntries(columns.map((column) => [column, row[column]]));
}

function fieldValue(row: Record<string, unknown>, field: string) {
  return String(row[field] ?? '').trim();
}

function optionalField(row: Record<string, unknown>, field: string) {
  return fieldValue(row, field) || null;
}

function numberField(row: Record<string, unknown>, field: string) {
  const value = Number(String(row[field] ?? '0').replace(/[^\d.-]/g, ''));
  return Number.isFinite(value) ? value : 0;
}

function dateField(row: Record<string, unknown>) {
  const raw = fieldValue(row, 'date');
  const parsed = raw ? new Date(raw) : new Date();
  return Number.isNaN(parsed.getTime()) ? nowIso() : parsed.toISOString();
}

function readableField(field: string) {
  return field.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function csvCell(value: unknown) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function toSqlValue(value: unknown) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return value as string | number | null;
}

async function recordSyncLog(companyId: string, scope: string, status: string, message: string, metadata?: Record<string, unknown>) {
  await execute(
    `INSERT INTO sync_logs (id, company_id, scope, status, message, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [createId('sync_log'), companyId, scope, status, message, metadata ? JSON.stringify(metadata) : null, nowIso()],
  );
}
