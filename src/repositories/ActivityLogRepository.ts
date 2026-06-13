import { execute, queryAll } from '../database/sqlite';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type ActivityLogInput = {
  companyId: string;
  userId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  message: string;
  metadata?: Record<string, unknown>;
};

export class ActivityLogRepository {
  async record(input: ActivityLogInput) {
    const id = createId('activity');
    await execute(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.companyId,
        input.userId ?? null,
        input.entityType,
        input.entityId ?? null,
        input.action,
        input.message,
        JSON.stringify(input.metadata ?? {}),
        nowIso(),
      ],
    );
    return id;
  }

  list(companyId: string, limit = 100) {
    return queryAll(
      `SELECT * FROM activity_logs WHERE company_id = ? ORDER BY created_at DESC LIMIT ?`,
      [companyId, limit],
    );
  }
}
