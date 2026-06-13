import { buildEntityEndpoint, SyncableEntity } from '../api/endpoints';
import { execute } from '../database/sqlite';
import { tableColumns } from '../database/sqliteSchema';
import { repositories } from '../repositories/Repositories';
import { QueueOperation } from '../types/domain';

type QueueMutationInput = {
  companyId: string;
  entityType: SyncableEntity;
  entityId: string;
  operation: QueueOperation;
  payload: unknown;
};

const methodByOperation: Record<QueueOperation, 'POST' | 'PATCH' | 'DELETE'> = {
  create: 'POST',
  update: 'PATCH',
  delete: 'DELETE',
};

export async function enqueueEntityMutation(input: QueueMutationInput) {
  const endpoint = buildEntityEndpoint(input.entityType, input.operation === 'create' ? undefined : input.entityId);
  const payload = normalizePayload(input.payload);
  await markEntityPending(input.entityType, input.entityId);
  return repositories.syncQueue.enqueue({
    companyId: input.companyId,
    entityType: input.entityType,
    entityId: input.entityId,
    operation: input.operation,
    endpoint,
    method: methodByOperation[input.operation],
    payload,
  });
}

async function markEntityPending(entityType: SyncableEntity, entityId: string) {
  if (!(tableColumns[entityType] as readonly string[]).includes('sync_status')) return;
  await execute(`UPDATE ${entityType} SET sync_status = 'pending' WHERE id = ?`, [entityId]);
}

function normalizePayload(payload: unknown) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  return { ...(payload as Record<string, unknown>), sync_status: 'pending' };
}
