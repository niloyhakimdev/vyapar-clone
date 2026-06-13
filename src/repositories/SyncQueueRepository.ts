import { execute, queryAll } from '../database/sqlite';
import { QueueOperation, QueueState, SyncQueueEntity } from '../types/domain';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type QueueInput = {
  companyId: string;
  entityType: string;
  entityId: string;
  operation: QueueOperation;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  payload: unknown;
};

export class SyncQueueRepository {
  async enqueue(input: QueueInput) {
    const now = nowIso();
    const id = createId('queue');
    await execute(
      `INSERT INTO sync_queue (id, company_id, entity_type, entity_id, operation, endpoint, method, payload, state, retry_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
      [id, input.companyId, input.entityType, input.entityId, input.operation, input.endpoint, input.method, JSON.stringify(input.payload), now, now],
    );
    return id;
  }

  listPending(limit: number) {
    return queryAll<SyncQueueEntity>(
      `SELECT * FROM sync_queue WHERE state IN ('pending', 'failed') ORDER BY created_at ASC LIMIT ?`,
      [limit],
    );
  }

  async setState(id: string, state: QueueState, error?: string | null) {
    await execute(
      `UPDATE sync_queue
       SET state = ?, last_error = ?, retry_count = CASE WHEN ? = 'failed' THEN retry_count + 1 ELSE retry_count END, updated_at = ?, synced_at = CASE WHEN ? = 'synced' THEN ? ELSE synced_at END
       WHERE id = ?`,
      [state, error ?? null, state, nowIso(), state, nowIso(), id],
    );
  }

  async clearSynced() {
    await execute(`DELETE FROM sync_queue WHERE state = 'synced'`);
  }
}
