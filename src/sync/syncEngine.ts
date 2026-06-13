import { apiClient, ApiError } from '../api/apiClient';
import { API_ENDPOINTS, SyncableEntity } from '../api/endpoints';
import { ENV, isApiConfigured } from '../config/env';
import { execute } from '../database/sqlite';
import { tableColumns } from '../database/sqliteSchema';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { useSyncStore } from '../store/useSyncStore';
import { SyncQueueEntity } from '../types/domain';
import { nowIso } from '../utils/dates';
import { getSettingValue, setSettingValue } from '../services/SettingsPersistenceService';

type ServerChange = {
  entity_type: SyncableEntity;
  entity_id: string;
  operation: 'create' | 'update' | 'delete';
  payload?: Record<string, unknown>;
};

type PullChangesResponse = {
  changes: ServerChange[];
  server_time?: string;
};

type SyncResult = {
  pushed: number;
  pulled: number;
  failed: number;
  conflicts: number;
};

type SyncRepository = {
  update: (id: string, patch: any) => Promise<unknown>;
  upsert: (input: any) => Promise<unknown>;
  softDelete: (id: string) => Promise<unknown>;
};

const repositoryByEntity: Partial<Record<SyncableEntity, SyncRepository>> = {
  users: repositories.users,
  business_profiles: repositories.businessProfiles,
  companies: repositories.companies,
  customers: repositories.customers,
  suppliers: repositories.suppliers,
  product_categories: repositories.productCategories,
  products: repositories.products,
  taxes: repositories.taxes,
  invoices: repositories.invoices,
  invoice_items: repositories.invoiceItems,
  payments: repositories.payments,
  expense_categories: repositories.expenseCategories,
  expenses: repositories.expenses,
  stock_movements: repositories.stockMovements,
  cash_accounts: repositories.cashAccounts,
  cash_transactions: repositories.cashTransactions,
  cheques: repositories.cheques,
  notifications: repositories.notifications,
  settings: repositories.settings,
};

let intervalId: ReturnType<typeof setInterval> | null = null;
let isRunning = false;

export function startSyncEngine(companyId?: string | null) {
  stopSyncEngine();
  if (!companyId) return () => undefined;
  if (!isApiConfigured()) {
    useSyncStore.getState().setSyncState({ state: 'offline', lastError: null });
    return () => undefined;
  }
  intervalId = setInterval(() => {
    void runSync(companyId);
  }, ENV.syncIntervalMs);
  void runSync(companyId);
  return stopSyncEngine;
}

export function stopSyncEngine() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

export async function runSync(companyId: string): Promise<SyncResult> {
  if (isRunning) return { pushed: 0, pulled: 0, failed: 0, conflicts: 0 };
  if (!isApiConfigured()) {
    useSyncStore.getState().setSyncState({ state: 'offline', lastError: null });
    return { pushed: 0, pulled: 0, failed: 0, conflicts: 0 };
  }
  isRunning = true;
  useSyncStore.getState().setSyncState({ state: 'syncing', lastError: null });
  const result: SyncResult = { pushed: 0, pulled: 0, failed: 0, conflicts: 0 };

  try {
    const queueItems = await repositories.syncQueue.listPending(ENV.syncBatchSize);
    useSyncStore.getState().setSyncState({ pendingCount: queueItems.length });
    for (const item of queueItems) {
      const itemResult = await pushQueueItem(item);
      result.pushed += itemResult.pushed;
      result.failed += itemResult.failed;
      result.conflicts += itemResult.conflicts;
    }

    const lastSyncAt = await getSettingValue<string | null>(companyId, 'sync:last_success_at', null);
    const pulled = await pullServerChanges(companyId, lastSyncAt);
    result.pulled = pulled.count;
    const syncTime = pulled.serverTime ?? nowIso();
    await setSettingValue(companyId, 'sync:last_success_at', syncTime, { sync: false });
    useSyncStore.getState().setSyncState({ state: 'synced', lastSyncAt: syncTime, pendingCount: result.failed + result.conflicts });
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sync failed.';
    useSyncStore.getState().setSyncState({ state: isApiConfiguredError(message) ? 'offline' : 'failed', lastError: message });
    return { ...result, failed: result.failed + 1 };
  } finally {
    isRunning = false;
  }
}

async function pushQueueItem(item: SyncQueueEntity): Promise<Pick<SyncResult, 'pushed' | 'failed' | 'conflicts'>> {
  try {
    await repositories.syncQueue.setState(item.id, 'syncing');
    const body = item.method === 'DELETE' ? undefined : JSON.parse(item.payload);
    await apiClient.request(item.endpoint, { method: item.method, body });
    await repositories.syncQueue.setState(item.id, 'synced');
    await markEntitySynced(item.entity_type as SyncableEntity, item.entity_id);
    return { pushed: 1, failed: 0, conflicts: 0 };
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      await repositories.syncQueue.setState(item.id, 'conflict', JSON.stringify(error.responseBody ?? 'Conflict'));
      await markEntityConflict(item.entity_type as SyncableEntity, item.entity_id);
      return { pushed: 0, failed: 0, conflicts: 1 };
    }
    const message = error instanceof Error ? error.message : 'Push failed.';
    await repositories.syncQueue.setState(item.id, 'failed', message);
    return { pushed: 0, failed: 1, conflicts: 0 };
  }
}

async function pullServerChanges(companyId: string, since: string | null) {
  const query = `?companyId=${encodeURIComponent(companyId)}${since ? `&since=${encodeURIComponent(since)}` : ''}`;
  const response = await apiClient.request<PullChangesResponse>(`${API_ENDPOINTS.syncChanges}${query}`);
  for (const change of response.changes ?? []) {
    const repo = repositoryByEntity[change.entity_type];
    if (!repo) continue;
    if (change.operation === 'delete') {
      await repo.softDelete(change.entity_id);
      await markEntitySynced(change.entity_type, change.entity_id);
      continue;
    }
    await repo.upsert({
      ...(change.payload ?? {}),
      id: change.entity_id,
      sync_status: 'synced',
    } as Partial<DbRow> & { id: string });
  }
  return { count: response.changes?.length ?? 0, serverTime: response.server_time };
}

async function markEntitySynced(entityType: SyncableEntity, entityId: string) {
  await touchEntitySyncStatus(entityType, entityId, 'synced');
}

async function markEntityConflict(entityType: SyncableEntity, entityId: string) {
  await touchEntitySyncStatus(entityType, entityId, 'conflict');
}

function isApiConfiguredError(message: string) {
  return message.includes('EXPO_PUBLIC_API_URL');
}

async function touchEntitySyncStatus(entityType: SyncableEntity, entityId: string, status: 'synced' | 'conflict') {
  if (!(tableColumns[entityType] as readonly string[]).includes('sync_status')) return;
  await execute(`UPDATE ${entityType} SET sync_status = ? WHERE id = ?`, [status, entityId]);
}
