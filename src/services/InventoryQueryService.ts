import { queryAll, queryFirst } from '../database/sqlite';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';
import { getSettingValue, setSettingValue } from './SettingsPersistenceService';

export type InventoryProductRow = {
  id: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  unit: string;
  secondary_unit?: string | null;
  conversion_rate?: number | null;
  sale_price: number;
  purchase_price: number;
  current_stock: number;
  opening_stock_value?: number;
  low_stock_qty: number;
  location?: string | null;
  description?: string | null;
  image_uri?: string | null;
  status: string;
  category_id?: string | null;
  category_name?: string | null;
  stock_value: number;
};

export type InventoryCategoryRow = {
  id: string;
  name: string;
  description?: string | null;
  item_count: number;
  stock_value: number;
};

export type InventoryUnitRow = {
  unit: string;
  name?: string;
  decimal?: boolean;
  item_count: number;
  stock_qty: number;
};

export type SavedInventoryUnit = {
  code: string;
  name: string;
  decimal: boolean;
};

const INVENTORY_UNITS_KEY = 'inventory:units';

export type StockMovementRow = {
  id: string;
  product_id: string;
  invoice_id?: string | null;
  type: string;
  movement_date: string;
  qty_in: number;
  qty_out: number;
  balance_after: number;
  unit_cost: number;
  batch_no?: string | null;
  serial_no?: string | null;
  notes?: string | null;
};

export async function listProducts(companyId: string, search = '') {
  const trimmed = search.trim();
  const searchClause = trimmed ? "AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR pc.name LIKE ?)" : '';
  const params = trimmed
    ? [companyId, `%${trimmed}%`, `%${trimmed}%`, `%${trimmed}%`, `%${trimmed}%`]
    : [companyId];
  return queryAll<InventoryProductRow>(
    `SELECT
       p.id, p.name, p.sku, p.barcode, p.unit, p.secondary_unit, p.conversion_rate,
       p.sale_price, p.purchase_price, p.current_stock, p.opening_stock_value,
       p.low_stock_qty, p.location, p.description, p.image_uri, p.status, p.category_id, pc.name as category_name,
       (p.current_stock * p.purchase_price) as stock_value
     FROM products p
     LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.is_deleted = 0
     WHERE p.company_id = ? AND p.is_deleted = 0 ${searchClause}
     ORDER BY p.updated_at DESC, p.name ASC`,
    params,
  );
}

export async function getProductDetails(companyId: string, productId: string) {
  const product = await queryFirst<InventoryProductRow>(
    `SELECT
       p.id, p.name, p.sku, p.barcode, p.unit, p.secondary_unit, p.conversion_rate,
       p.sale_price, p.purchase_price, p.current_stock, p.opening_stock_value,
       p.low_stock_qty, p.location, p.description, p.image_uri, p.status, p.category_id, pc.name as category_name,
       (p.current_stock * p.purchase_price) as stock_value
     FROM products p
     LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.is_deleted = 0
     WHERE p.company_id = ? AND p.id = ? AND p.is_deleted = 0
     LIMIT 1`,
    [companyId, productId],
  );
  const movements = await listStockMovements(companyId, productId);
  return product ? { product, movements } : null;
}

export async function listProductCategories(companyId: string, search = '') {
  const trimmed = search.trim();
  const searchClause = trimmed ? 'AND c.name LIKE ?' : '';
  const params = trimmed ? [companyId, `%${trimmed}%`] : [companyId];
  return queryAll<InventoryCategoryRow>(
    `SELECT
       c.id, c.name, c.description,
       COUNT(p.id) as item_count,
       COALESCE(SUM(p.current_stock * p.purchase_price), 0) as stock_value
     FROM product_categories c
     LEFT JOIN products p ON p.category_id = c.id AND p.company_id = c.company_id AND p.is_deleted = 0
     WHERE c.company_id = ? AND c.is_deleted = 0 ${searchClause}
     GROUP BY c.id
     ORDER BY c.name ASC`,
    params,
  );
}

export async function saveProductCategory(
  companyId: string,
  input: { id?: string; name: string; description?: string | null },
) {
  const now = nowIso();
  const payload = {
    id: input.id ?? createId('category'),
    company_id: companyId,
    name: input.name.trim(),
    description: input.description ?? '',
    created_at: now,
    updated_at: now,
    version: 1,
    sync_status: 'synced',
    is_deleted: 0,
  } as DbRow;
  return input.id ? repositories.productCategories.update(input.id, payload) : repositories.productCategories.create(payload);
}

export async function deleteProductCategory(categoryId: string) {
  return repositories.productCategories.softDelete(categoryId);
}

export async function listInventoryUnits(companyId: string) {
  const rows = await queryAll<InventoryUnitRow>(
    `SELECT unit, COUNT(*) as item_count, COALESCE(SUM(current_stock), 0) as stock_qty
     FROM products
     WHERE company_id = ? AND is_deleted = 0
     GROUP BY unit
     ORDER BY unit ASC`,
    [companyId],
  );
  const savedUnits = await getSettingValue<SavedInventoryUnit[]>(companyId, INVENTORY_UNITS_KEY, [
    { code: 'PCS', name: 'Pieces', decimal: false },
  ]);
  const byCode = new Map<string, InventoryUnitRow>();
  rows.forEach((row) => {
    byCode.set(row.unit.toUpperCase(), {
      ...row,
      unit: row.unit.toUpperCase(),
      name: row.unit.toUpperCase(),
      decimal: true,
    });
  });
  savedUnits.forEach((unit) => {
    const code = unit.code.toUpperCase();
    const existing = byCode.get(code);
    byCode.set(code, {
      unit: code,
      name: unit.name,
      decimal: unit.decimal,
      item_count: Number(existing?.item_count ?? 0),
      stock_qty: Number(existing?.stock_qty ?? 0),
    });
  });
  return Array.from(byCode.values()).sort((a, b) => a.unit.localeCompare(b.unit));
}

export async function saveInventoryUnit(companyId: string, input: SavedInventoryUnit) {
  const current = await getSettingValue<SavedInventoryUnit[]>(companyId, INVENTORY_UNITS_KEY, [
    { code: 'PCS', name: 'Pieces', decimal: false },
  ]);
  const code = input.code.trim().toUpperCase();
  const next = [
    ...current.filter((unit) => unit.code.toUpperCase() !== code),
    { code, name: input.name.trim(), decimal: input.decimal },
  ].sort((a, b) => a.code.localeCompare(b.code));
  await setSettingValue(companyId, INVENTORY_UNITS_KEY, next);
  return next;
}

export async function listLowStockProducts(companyId: string) {
  return queryAll<InventoryProductRow>(
    `SELECT
       p.id, p.name, p.sku, p.barcode, p.unit, p.secondary_unit, p.conversion_rate,
       p.sale_price, p.purchase_price, p.current_stock, p.opening_stock_value,
       p.low_stock_qty, p.location, p.description, p.status, p.category_id, pc.name as category_name,
       (p.current_stock * p.purchase_price) as stock_value
     FROM products p
     LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.is_deleted = 0
     WHERE p.company_id = ? AND p.is_deleted = 0 AND p.low_stock_qty > 0 AND p.current_stock <= p.low_stock_qty
     ORDER BY p.current_stock ASC, p.name ASC`,
    [companyId],
  );
}

export async function listStockMovements(companyId: string, productId?: string) {
  const productClause = productId ? 'AND product_id = ?' : '';
  const params = productId ? [companyId, productId] : [companyId];
  return queryAll<StockMovementRow>(
    `SELECT id, product_id, invoice_id, type, movement_date, qty_in, qty_out, balance_after, unit_cost, batch_no, serial_no, notes
     FROM stock_movements
     WHERE company_id = ? AND is_deleted = 0 ${productClause}
     ORDER BY movement_date DESC, created_at DESC`,
    params,
  );
}

export async function getInventorySummary(companyId: string) {
  const summary = await queryFirst<{
    item_count: number;
    stock_qty: number;
    stock_value: number;
    low_stock_count: number;
  }>(
    `SELECT
       COUNT(*) as item_count,
       COALESCE(SUM(current_stock), 0) as stock_qty,
       COALESCE(SUM(current_stock * purchase_price), 0) as stock_value,
       COALESCE(SUM(CASE WHEN low_stock_qty > 0 AND current_stock <= low_stock_qty THEN 1 ELSE 0 END), 0) as low_stock_count
     FROM products
     WHERE company_id = ? AND is_deleted = 0`,
    [companyId],
  );
  return {
    itemCount: Number(summary?.item_count ?? 0),
    stockQty: Number(summary?.stock_qty ?? 0),
    stockValue: Number(summary?.stock_value ?? 0),
    lowStockCount: Number(summary?.low_stock_count ?? 0),
  };
}
