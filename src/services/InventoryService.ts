import { enqueueEntityMutation } from '../offline/offlineQueue';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { combineValidations, fail, nonNegativeNumber, required } from '../utils/validation';
import { nowIso } from '../utils/dates';

export type ProductInput = {
  companyId: string;
  name: string;
  categoryId?: string | null;
  sku?: string | null;
  barcode?: string | null;
  unit?: string;
  salePrice?: number;
  purchasePrice?: number;
  openingStock?: number;
  lowStockQty?: number;
  batchEnabled?: boolean;
  serialEnabled?: boolean;
};

export async function createProduct(input: ProductInput) {
  const validation = combineValidations(
    required(input.companyId, 'Company is required.'),
    required(input.name, 'Item name is required.'),
    nonNegativeNumber(input.salePrice ?? 0, 'Sale price cannot be negative.'),
    nonNegativeNumber(input.purchasePrice ?? 0, 'Purchase price cannot be negative.'),
  );
  if (!validation.ok) throw new Error(validation.message);

  const product = await repositories.products.create({
    company_id: input.companyId,
    category_id: input.categoryId ?? null,
    name: input.name.trim(),
    sku: input.sku ?? null,
    barcode: input.barcode ?? null,
    unit: input.unit ?? 'PCS',
    sale_price: input.salePrice ?? 0,
    purchase_price: input.purchasePrice ?? 0,
    current_stock: input.openingStock ?? 0,
    low_stock_qty: input.lowStockQty ?? 0,
    batch_enabled: input.batchEnabled ? 1 : 0,
    serial_enabled: input.serialEnabled ? 1 : 0,
    status: 'active',
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'products', entityId: product.id, operation: 'create', payload: product });
  await repositories.activityLogs.record({
    companyId: input.companyId,
    entityType: 'products',
    entityId: product.id,
    action: 'create',
    message: `Created item ${input.name.trim()}.`,
  });
  return product;
}

export async function adjustStock(input: {
  companyId: string;
  productId: string;
  quantity: number;
  direction: 'in' | 'out';
  notes?: string;
}) {
  const product = await repositories.products.findById(input.productId);
  if (!product) throw new Error('Item not found.');
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error('Quantity must be greater than zero.');

  const currentStock = Number(product.current_stock ?? 0);
  const nextStock = input.direction === 'in' ? currentStock + input.quantity : currentStock - input.quantity;
  if (nextStock < 0) return fail('Stock cannot go below zero.');

  const updated = await repositories.products.update(input.productId, { current_stock: nextStock, sync_status: 'synced' } as Partial<DbRow>);
  const movement = await repositories.stockMovements.create({
    company_id: input.companyId,
    product_id: input.productId,
    type: 'adjustment',
    movement_date: nowIso(),
    qty_in: input.direction === 'in' ? input.quantity : 0,
    qty_out: input.direction === 'out' ? input.quantity : 0,
    balance_after: nextStock,
    unit_cost: Number(product.purchase_price ?? 0),
    notes: input.notes ?? null,
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'products', entityId: input.productId, operation: 'update', payload: updated });
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'stock_movements', entityId: movement.id, operation: 'create', payload: movement });
  return { ok: true as const, product: updated, movement };
}
