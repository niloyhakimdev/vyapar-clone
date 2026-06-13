import { execute, queryFirst } from '../database/sqlite';
import { enqueueEntityMutation } from '../offline/offlineQueue';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

type SettingRow = {
  id: string;
  company_id: string;
  key: string;
  value: string;
};

type SetSettingOptions = {
  sync?: boolean;
};

export async function getSettingValue<T>(companyId: string, key: string, fallback: T): Promise<T> {
  const row = await queryFirst<SettingRow>('SELECT * FROM settings WHERE company_id = ? AND key = ? AND is_deleted = 0 LIMIT 1', [companyId, key]);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return row.value as T;
  }
}

export async function setSettingValue<T>(companyId: string, key: string, value: T, options: SetSettingOptions = {}) {
  const now = nowIso();
  const existing = await queryFirst<SettingRow>('SELECT * FROM settings WHERE company_id = ? AND key = ? LIMIT 1', [companyId, key]);
  const encodedValue = JSON.stringify(value);
  const id = existing?.id ?? createId('setting');
  await execute(
    `INSERT INTO settings (id, company_id, key, value, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, 1, 'synced', 0)
     ON CONFLICT(company_id, key)
     DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, version = version + 1, sync_status = 'synced', is_deleted = 0`,
    [id, companyId, key, encodedValue, now, now],
  );
  if (options.sync !== false) {
    await enqueueEntityMutation({
      companyId,
      entityType: 'settings',
      entityId: id,
      operation: existing ? 'update' : 'create',
      payload: { id, company_id: companyId, key, value: encodedValue, updated_at: now },
    });
  }
  return id;
}
