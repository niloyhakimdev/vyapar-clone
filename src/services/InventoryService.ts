import { enqueueEntityMutation } from '../offline/offlineQueue';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { combineValidations, fail, nonNegativeNumber, required } from '../utils/validation';
import { nowIso } from '../utils/dates';
import { convertToBaseQuantity, getUnitCode } from '../utils/unitConversion';

export type ProductInput = {
  companyId: string;
  name: string;
  categoryId?: string | null;
  sku?: string | null;
  barcode?: string | null;
  unit?: string;
  secondaryUnit?: string | null;
  conversionRate?: number | null;
  salePrice?: number;
  purchasePrice?: number;
  openingStock?: number;
  openingStockValue?: number;
  lowStockQty?: number;
  location?: string | null;
  description?: string | null;
  imageUri?: string | null;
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

  const primaryUnit = getUnitCode(input.unit || 'PCS');
  const secondaryUnit = input.secondaryUnit ? getUnitCode(input.secondaryUnit) : null;
  const conversionRate = input.conversionRate && Number(input.conversionRate) > 0 ? Number(input.conversionRate) : 1;
  const openingStock = input.openingStock ?? 0;

  const product = await repositories.products.create({
    company_id: input.companyId,
    category_id: input.categoryId ?? null,
    name: input.name.trim(),
    sku: input.sku ?? null,
    barcode: input.barcode ?? null,
    unit: primaryUnit,
    secondary_unit: secondaryUnit && secondaryUnit !== primaryUnit ? secondaryUnit : null,
    conversion_rate: conversionRate,
    sale_price: input.salePrice ?? 0,
    purchase_price: input.purchasePrice ?? 0,
    current_stock: openingStock,
    opening_stock_value: input.openingStockValue ?? (openingStock * (input.purchasePrice ?? 0)),
    low_stock_qty: input.lowStockQty ?? 0,
    location: input.location ?? null,
    description: input.description ?? null,
    image_uri: input.imageUri ?? null,
    batch_enabled: input.batchEnabled ? 1 : 0,
    serial_enabled: input.serialEnabled ? 1 : 0,
    status: 'active',
  } as Partial<DbRow>);

  if (openingStock > 0) {
    try {
      const movement = await repositories.stockMovements.create({
        company_id: input.companyId,
        product_id: product.id,
        type: 'opening',
        movement_date: nowIso(),
        qty_in: openingStock,
        qty_out: 0,
        balance_after: openingStock,
        unit_cost: input.purchasePrice ?? 0,
        notes: `Opening stock (${openingStock} ${primaryUnit})`,
      } as Partial<DbRow>);
      await enqueueEntityMutation({ companyId: input.companyId, entityType: 'stock_movements', entityId: movement.id, operation: 'create', payload: movement });
    } catch (err) {
      console.warn('Failed to record opening stock movement', err);
    }
  }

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
  unit?: string;
  notes?: string;
}) {
  const product = await repositories.products.findById(input.productId);
  if (!product) throw new Error('Item not found.');
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error('Quantity must be greater than zero.');

  const effectiveQty = input.unit
    ? convertToBaseQuantity(
        input.quantity,
        input.unit,
        String(product.unit || 'PCS'),
        product.secondary_unit ? String(product.secondary_unit) : null,
        product.conversion_rate ? Number(product.conversion_rate) : null,
      )
    : input.quantity;

  const currentStock = Number(product.current_stock ?? 0);
  const nextStock = input.direction === 'in' ? currentStock + effectiveQty : currentStock - effectiveQty;
  if (nextStock < 0) return fail('Stock cannot go below zero.');

  const updated = await repositories.products.update(input.productId, { current_stock: nextStock, sync_status: 'synced' } as Partial<DbRow>);
  const movement = await repositories.stockMovements.create({
    company_id: input.companyId,
    product_id: input.productId,
    type: 'adjustment',
    movement_date: nowIso(),
    qty_in: input.direction === 'in' ? effectiveQty : 0,
    qty_out: input.direction === 'out' ? effectiveQty : 0,
    balance_after: nextStock,
    unit_cost: Number(product.purchase_price ?? 0),
    notes: input.notes ?? null,
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'products', entityId: input.productId, operation: 'update', payload: updated });
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'stock_movements', entityId: movement.id, operation: 'create', payload: movement });
  return { ok: true as const, product: updated, movement };
}
