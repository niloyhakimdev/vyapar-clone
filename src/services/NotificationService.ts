import { queryAll } from '../database/sqlite';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';
import { listLowStockProducts } from './InventoryQueryService';

export type LocalNotificationRow = {
  id: string;
  type: string;
  title: string;
  message: string;
  entity_type?: string | null;
  entity_id?: string | null;
  priority: 'low' | 'normal' | 'high';
  status: 'unread' | 'read';
  due_at?: string | null;
  read_at?: string | null;
  created_at: string;
};

export async function refreshLocalNotifications(companyId: string) {
  const lowStockProducts = await listLowStockProducts(companyId);
  const now = nowIso();
  for (const product of lowStockProducts.slice(0, 50)) {
    const existing = await queryAll<{ id: string }>(
      "SELECT id FROM notifications WHERE company_id = ? AND type = 'low_stock' AND entity_id = ? AND is_deleted = 0 LIMIT 1",
      [companyId, product.id],
    );
    if (existing.length) continue;
    await repositories.notifications.create({
      id: createId('notification'),
      company_id: companyId,
      type: 'low_stock',
      title: 'Low stock alert',
      message: `${product.name} stock is ${product.current_stock} ${product.unit}.`,
      entity_type: 'product',
      entity_id: product.id,
      priority: 'high',
      status: 'unread',
      due_at: null,
      read_at: null,
      metadata: JSON.stringify({ currentStock: product.current_stock, lowStockQty: product.low_stock_qty }),
      created_at: now,
      updated_at: now,
      version: 1,
      sync_status: 'synced',
      is_deleted: 0,
    } as DbRow);
  }
}

export async function listLocalNotifications(companyId: string) {
  await refreshLocalNotifications(companyId);
  return queryAll<LocalNotificationRow>(
    `SELECT id, type, title, message, entity_type, entity_id, priority, status, due_at, read_at, created_at
     FROM notifications
     WHERE company_id = ? AND is_deleted = 0
     ORDER BY status ASC, created_at DESC
     LIMIT 100`,
    [companyId],
  );
}

export async function markNotificationRead(id: string) {
  return repositories.notifications.update(id, { status: 'read', read_at: nowIso() } as unknown as DbRow);
}
