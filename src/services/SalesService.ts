import { enqueueEntityMutation } from '../offline/offlineQueue';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { InvoiceType } from '../types/domain';
import { combineValidations, nonNegativeNumber, required } from '../utils/validation';
import { nowIso } from '../utils/dates';

export type InvoiceLineInput = {
  productId?: string | null;
  itemName: string;
  quantity: number;
  unit?: string;
  rate: number;
  discountAmount?: number;
  taxId?: string | null;
  taxAmount?: number;
  batchNo?: string | null;
  serialNo?: string | null;
};

export type CreateInvoiceInput = {
  companyId: string;
  type: InvoiceType;
  invoiceNo: string;
  partyId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  paidAmount?: number;
  notes?: string;
  items: InvoiceLineInput[];
};

export async function createInvoice(input: CreateInvoiceInput) {
  const validation = combineValidations(
    required(input.companyId, 'Company is required.'),
    required(input.invoiceNo, 'Invoice number is required.'),
    required(input.invoiceDate, 'Invoice date is required.'),
    input.items.length ? { ok: true as const } : { ok: false as const, message: 'At least one item is required.' },
  );
  if (!validation.ok) throw new Error(validation.message);

  for (const item of input.items) {
    const lineValidation = combineValidations(
      required(item.itemName, 'Item name is required.'),
      nonNegativeNumber(item.quantity, 'Quantity cannot be negative.'),
      nonNegativeNumber(item.rate, 'Rate cannot be negative.'),
    );
    if (!lineValidation.ok || item.quantity <= 0) {
      throw new Error(lineValidation.ok ? 'Quantity must be greater than zero.' : lineValidation.message);
    }
  }

  const normalizedItems = input.items.map((item) => {
    const discount = item.discountAmount ?? 0;
    const tax = item.taxAmount ?? 0;
    const lineSubtotal = item.quantity * item.rate;
    return {
      ...item,
      discountAmount: discount,
      taxAmount: tax,
      lineTotal: lineSubtotal - discount + tax,
    };
  });
  const subtotal = normalizedItems.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const discountTotal = normalizedItems.reduce((sum, item) => sum + item.discountAmount, 0);
  const taxTotal = normalizedItems.reduce((sum, item) => sum + item.taxAmount, 0);
  const total = subtotal - discountTotal + taxTotal;
  const paidAmount = Math.min(input.paidAmount ?? 0, total);

  const invoice = await repositories.invoices.create({
    company_id: input.companyId,
    type: input.type,
    invoice_no: input.invoiceNo.trim(),
    party_id: input.partyId ?? null,
    invoice_date: input.invoiceDate,
    due_date: input.dueDate ?? null,
    subtotal,
    discount_total: discountTotal,
    tax_total: taxTotal,
    total,
    paid_amount: paidAmount,
    balance_due: total - paidAmount,
    payment_status: paidAmount >= total ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid',
    status: 'posted',
    notes: input.notes ?? null,
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'invoices', entityId: invoice.id, operation: 'create', payload: invoice });

  const createdItems: DbRow[] = [];
  for (const item of normalizedItems) {
    const createdItem = await repositories.invoiceItems.create({
      company_id: input.companyId,
      invoice_id: invoice.id,
      product_id: item.productId ?? null,
      item_name: item.itemName.trim(),
      quantity: item.quantity,
      unit: item.unit ?? 'PCS',
      rate: item.rate,
      discount_amount: item.discountAmount,
      tax_id: item.taxId ?? null,
      tax_amount: item.taxAmount,
      line_total: item.lineTotal,
      batch_no: item.batchNo ?? null,
      serial_no: item.serialNo ?? null,
    } as Partial<DbRow>);
    createdItems.push(createdItem);
    await enqueueEntityMutation({ companyId: input.companyId, entityType: 'invoice_items', entityId: createdItem.id, operation: 'create', payload: createdItem });
    if (item.productId) {
      await applyStockForInvoiceLine(input.companyId, input.type, String(invoice.id), item);
    }
  }

  if (paidAmount > 0) {
    const payment = await repositories.payments.create({
      company_id: input.companyId,
      party_id: input.partyId ?? null,
      invoice_id: invoice.id,
      direction: input.type === 'sale' ? 'in' : 'out',
      payment_date: input.invoiceDate,
      amount: paidAmount,
      method: 'cash',
      notes: `Payment for invoice ${input.invoiceNo.trim()}`,
    } as Partial<DbRow>);
    await enqueueEntityMutation({ companyId: input.companyId, entityType: 'payments', entityId: payment.id, operation: 'create', payload: payment });
  }

  await repositories.activityLogs.record({
    companyId: input.companyId,
    entityType: 'invoices',
    entityId: invoice.id,
    action: 'create',
    message: `Created ${input.type} invoice ${input.invoiceNo.trim()}.`,
  });
  return { invoice, items: createdItems };
}

async function applyStockForInvoiceLine(companyId: string, invoiceType: InvoiceType, invoiceId: string, item: InvoiceLineInput & { lineTotal: number }) {
  const product = await repositories.products.findById(String(item.productId));
  if (!product) return;
  const currentStock = Number(product.current_stock ?? 0);
  const qtyIn = invoiceType === 'purchase' ? item.quantity : 0;
  const qtyOut = invoiceType === 'sale' ? item.quantity : 0;
  const nextStock = currentStock + qtyIn - qtyOut;
  if (nextStock < 0) throw new Error(`Insufficient stock for ${item.itemName}.`);
  const updatedProduct = await repositories.products.update(String(item.productId), { current_stock: nextStock, sync_status: 'synced' } as Partial<DbRow>);
  const movement = await repositories.stockMovements.create({
    company_id: companyId,
    product_id: item.productId,
    invoice_id: invoiceId,
    type: invoiceType === 'sale' ? 'sale' : 'purchase',
    movement_date: nowIso(),
    qty_in: qtyIn,
    qty_out: qtyOut,
    balance_after: nextStock,
    unit_cost: Number(product.purchase_price ?? item.rate),
    batch_no: item.batchNo ?? null,
    serial_no: item.serialNo ?? null,
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId, entityType: 'products', entityId: String(item.productId), operation: 'update', payload: updatedProduct });
  await enqueueEntityMutation({ companyId, entityType: 'stock_movements', entityId: movement.id, operation: 'create', payload: movement });
}
