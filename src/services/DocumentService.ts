import { queryAll, queryFirst, runInTransaction } from '../database/sqlite';
import { InvoiceType } from '../types/domain';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';
import { enqueueEntityMutation } from '../offline/offlineQueue';
import { convertToBaseQuantity } from '../utils/unitConversion';

export type DocumentLineInput = {
  id?: string;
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

export type DocumentInput = {
  id?: string;
  companyId: string;
  userId?: string | null;
  type: InvoiceType;
  invoiceNo: string;
  partyId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  sourceInvoiceId?: string | null;
  referenceNo?: string | null;
  notes?: string | null;
  status?: 'draft' | 'hold' | 'posted' | 'cancelled' | 'converted' | 'closed';
  paidAmount?: number;
  discountTotal?: number;
  taxTotal?: number;
  metadata?: Record<string, unknown>;
  lines: DocumentLineInput[];
};

export type DocumentRow = {
  id: string;
  company_id: string;
  type: InvoiceType;
  invoice_no: string;
  party_id?: string | null;
  party_name?: string | null;
  invoice_date: string;
  due_date?: string | null;
  source_invoice_id?: string | null;
  reference_no?: string | null;
  metadata?: string | null;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  total: number;
  paid_amount: number;
  balance_due: number;
  payment_status: 'paid' | 'partial' | 'unpaid';
  status: string;
  notes?: string | null;
};

export type DocumentLineRow = {
  id: string;
  invoice_id: string;
  product_id?: string | null;
  item_name: string;
  quantity: number;
  unit: string;
  rate: number;
  discount_amount: number;
  tax_id?: string | null;
  tax_amount: number;
  line_total: number;
  batch_no?: string | null;
  serial_no?: string | null;
};

export type DocumentFilters = {
  search?: string;
  partyId?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
};

export async function listDocuments(companyId: string, types: InvoiceType | InvoiceType[], filters: DocumentFilters = {}) {
  const typeList = Array.isArray(types) ? types : [types];
  const clauses = [`i.company_id = ?`, 'i.is_deleted = 0', `i.type IN (${typeList.map(() => '?').join(', ')})`];
  const params: unknown[] = [companyId, ...typeList];
  if (filters.search?.trim()) {
    const term = `%${filters.search.trim()}%`;
    clauses.push('(i.invoice_no LIKE ? OR i.reference_no LIKE ? OR i.notes LIKE ? OR c.name LIKE ? OR s.name LIKE ?)');
    params.push(term, term, term, term, term);
  }
  if (filters.partyId) {
    clauses.push('i.party_id = ?');
    params.push(filters.partyId);
  }
  if (filters.status) {
    clauses.push('i.status = ?');
    params.push(filters.status);
  }
  if (filters.startDate) {
    clauses.push('i.invoice_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    clauses.push('i.invoice_date <= ?');
    params.push(filters.endDate);
  }
  return queryAll<DocumentRow>(
    `SELECT
       i.id, i.company_id, i.type, i.invoice_no, i.party_id,
       COALESCE(c.name, s.name) as party_name,
       i.invoice_date, i.due_date, i.source_invoice_id, i.reference_no, i.metadata,
       i.subtotal, i.discount_total, i.tax_total, i.total, i.paid_amount,
       i.balance_due, i.payment_status, i.status, i.notes
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id AND c.company_id = i.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = i.party_id AND s.company_id = i.company_id AND s.is_deleted = 0
     WHERE ${clauses.join(' AND ')}
     ORDER BY i.invoice_date DESC, i.created_at DESC`,
    params,
  );
}

export async function getDocumentById(companyId: string, id: string) {
  const document = await queryFirst<DocumentRow>(
    `SELECT
       i.id, i.company_id, i.type, i.invoice_no, i.party_id,
       COALESCE(c.name, s.name) as party_name,
       i.invoice_date, i.due_date, i.source_invoice_id, i.reference_no, i.metadata,
       i.subtotal, i.discount_total, i.tax_total, i.total, i.paid_amount,
       i.balance_due, i.payment_status, i.status, i.notes
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id AND c.company_id = i.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = i.party_id AND s.company_id = i.company_id AND s.is_deleted = 0
     WHERE i.company_id = ? AND i.id = ? AND i.is_deleted = 0
     LIMIT 1`,
    [companyId, id],
  );
  if (!document) return null;
  const lines = await queryAll<DocumentLineRow>(
    `SELECT id, invoice_id, product_id, item_name, quantity, unit, rate, discount_amount, tax_id, tax_amount, line_total, batch_no, serial_no
     FROM invoice_items
     WHERE company_id = ? AND invoice_id = ? AND is_deleted = 0
     ORDER BY created_at ASC`,
    [companyId, id],
  );
  return { document, lines };
}

export async function saveDocument(input: DocumentInput) {
  if (!input.lines.length) throw new Error('At least one item is required.');
  const now = nowIso();
  const invoiceId = input.id ?? createId('invoice');
  const subtotal = input.lines.reduce((sum, line) => sum + line.quantity * line.rate - (line.discountAmount ?? 0), 0);
  const discountTotal = input.discountTotal ?? input.lines.reduce((sum, line) => sum + (line.discountAmount ?? 0), 0);
  const taxTotal = input.taxTotal ?? input.lines.reduce((sum, line) => sum + (line.taxAmount ?? 0), 0);
  const total = Math.max(subtotal + taxTotal, 0);
  const paidAmount = Math.min(Math.max(input.paidAmount ?? 0, 0), total);
  const balanceDue = Math.max(total - paidAmount, 0);
  const paymentStatus = balanceDue <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
  const status = input.status ?? (stockAffectsInventory(input.type) ? 'posted' : 'draft');

  await runInTransaction(async (db) => {
    if (input.id) {
      const existing = await db.getFirstAsync<DocumentRow>('SELECT * FROM invoices WHERE id = ? AND company_id = ? LIMIT 1', input.id, input.companyId);
      if (!existing) throw new Error('Document not found.');
      if (stockAffectsInventory(existing.type as InvoiceType) && existing.status !== 'cancelled') {
        const oldLines = await db.getAllAsync<DocumentLineRow>(
          'SELECT * FROM invoice_items WHERE company_id = ? AND invoice_id = ? AND is_deleted = 0',
          input.companyId,
          input.id,
        );
        for (const line of oldLines) {
          await applyStockMovement(db, input.companyId, existing.type as InvoiceType, line, now, true);
        }
      }
      if (documentAffectsPartyBalance(existing.type as InvoiceType) && existing.status !== 'cancelled' && existing.party_id) {
        await applyPartyBalance(db, input.companyId, existing.type as InvoiceType, existing.party_id, existing.total, now, true);
      }
      await db.runAsync(
        "UPDATE invoice_items SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND invoice_id = ? AND is_deleted = 0",
        now,
        now,
        input.companyId,
        input.id,
      );
      await db.runAsync(
        `UPDATE invoices SET
           type = ?, invoice_no = ?, party_id = ?, invoice_date = ?, due_date = ?,
           source_invoice_id = ?, reference_no = ?, metadata = ?, subtotal = ?, discount_total = ?,
           tax_total = ?, total = ?, paid_amount = ?, balance_due = ?, payment_status = ?,
           status = ?, notes = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND company_id = ?`,
        input.type,
        input.invoiceNo,
        input.partyId ?? null,
        input.invoiceDate,
        input.dueDate ?? null,
        input.sourceInvoiceId ?? null,
        input.referenceNo ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
        subtotal,
        discountTotal,
        taxTotal,
        total,
        paidAmount,
        balanceDue,
        paymentStatus,
        status,
        input.notes ?? null,
        now,
        invoiceId,
        input.companyId,
      );
    } else {
      await db.runAsync(
        `INSERT INTO invoices
         (id, company_id, type, invoice_no, party_id, invoice_date, due_date, source_invoice_id, reference_no,
          metadata, subtotal, discount_total, tax_total, total, paid_amount, balance_due, payment_status, status,
          notes, created_at, updated_at, version, sync_status, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
        invoiceId,
        input.companyId,
        input.type,
        input.invoiceNo,
        input.partyId ?? null,
        input.invoiceDate,
        input.dueDate ?? null,
        input.sourceInvoiceId ?? null,
        input.referenceNo ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
        subtotal,
        discountTotal,
        taxTotal,
        total,
        paidAmount,
        balanceDue,
        paymentStatus,
        status,
        input.notes ?? null,
        now,
        now,
      );
    }

    for (const line of input.lines) {
      const lineTotal = Math.max(line.quantity * line.rate - (line.discountAmount ?? 0) + (line.taxAmount ?? 0), 0);
      const itemId = createId('invoice_item');
      const itemRow: DocumentLineRow = {
        id: itemId,
        invoice_id: invoiceId,
        product_id: line.productId ?? null,
        item_name: line.itemName.trim(),
        quantity: line.quantity,
        unit: line.unit ?? 'PCS',
        rate: line.rate,
        discount_amount: line.discountAmount ?? 0,
        tax_id: line.taxId ?? null,
        tax_amount: line.taxAmount ?? 0,
        line_total: lineTotal,
        batch_no: line.batchNo ?? null,
        serial_no: line.serialNo ?? null,
      };
      await db.runAsync(
        `INSERT INTO invoice_items
         (id, company_id, invoice_id, product_id, item_name, quantity, unit, rate, discount_amount, tax_id, tax_amount,
          line_total, batch_no, serial_no, created_at, updated_at, version, sync_status, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
        itemRow.id,
        input.companyId,
        invoiceId,
        itemRow.product_id ?? null,
        itemRow.item_name,
        itemRow.quantity,
        itemRow.unit,
        itemRow.rate,
        itemRow.discount_amount,
        itemRow.tax_id ?? null,
        itemRow.tax_amount,
        itemRow.line_total,
        itemRow.batch_no ?? null,
        itemRow.serial_no ?? null,
        now,
        now,
      );
      if (stockAffectsInventory(input.type) && status !== 'cancelled') {
        await applyStockMovement(db, input.companyId, input.type, itemRow, now, false);
      }
    }

    if (documentAffectsPartyBalance(input.type) && status !== 'cancelled' && input.partyId) {
      await applyPartyBalance(db, input.companyId, input.type, input.partyId, total, now, false);
    }

    if (paidAmount > 0 && !input.id) {
      await createOpeningPayment(db, input, invoiceId, paidAmount, now);
    }

    try {
      await enqueueEntityMutation({
        companyId: input.companyId,
        entityType: 'invoices',
        entityId: invoiceId,
        operation: input.id ? 'update' : 'create',
        payload: { id: invoiceId, ...input },
      });
    } catch {}

    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, ?, 'invoice', ?, ?, ?, ?, ?)`,
      createId('activity'),
      input.companyId,
      input.userId ?? null,
      invoiceId,
      input.id ? 'update' : 'create',
      `${input.invoiceNo} ${input.id ? 'updated' : 'created'}.`,
      JSON.stringify({ type: input.type, total }),
      now,
    );
  });

  return getDocumentById(input.companyId, invoiceId);
}

export async function softDeleteDocument(companyId: string, id: string, userId?: string | null) {
  const now = nowIso();
  await runInTransaction(async (db) => {
    const existing = await db.getFirstAsync<DocumentRow>('SELECT * FROM invoices WHERE id = ? AND company_id = ? LIMIT 1', id, companyId);
    if (!existing) return;
    if (stockAffectsInventory(existing.type as InvoiceType) && existing.status !== 'cancelled') {
      const lines = await db.getAllAsync<DocumentLineRow>(
        'SELECT * FROM invoice_items WHERE company_id = ? AND invoice_id = ? AND is_deleted = 0',
        companyId,
        id,
      );
      for (const line of lines) {
        await applyStockMovement(db, companyId, existing.type as InvoiceType, line, now, true);
      }
    }
    if (documentAffectsPartyBalance(existing.type as InvoiceType) && existing.status !== 'cancelled' && existing.party_id) {
      await applyPartyBalance(db, companyId, existing.type as InvoiceType, existing.party_id, existing.total, now, true);
    }
    const openingPayments = await db.getAllAsync<{ id: string; amount: number; direction: string }>(
      'SELECT id, amount, direction FROM payments WHERE company_id = ? AND invoice_id = ? AND is_deleted = 0',
      companyId,
      id,
    );
    for (const p of openingPayments) {
      if (existing.party_id) {
        const isCustomer = existing.type === 'sale' || existing.type === 'sale_return';
        const table = isCustomer ? 'customers' : 'suppliers';
        const isStandard = existing.type === 'sale' || existing.type === 'purchase';
        const reverseDelta = isStandard ? p.amount : -p.amount;
        await db.runAsync(
          `UPDATE ${table} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
          reverseDelta,
          now,
          companyId,
          existing.party_id,
        );
      }
      const signedCash = p.direction === 'in' ? -p.amount : p.amount;
      await db.runAsync(
        'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE id = ?',
        signedCash,
        now,
        companyId,
      );
      await db.runAsync(
        'UPDATE payments SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND company_id = ?',
        now,
        now,
        p.id,
        companyId,
      );
      await db.runAsync(
        'UPDATE cash_transactions SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE payment_id = ? AND company_id = ?',
        now,
        now,
        p.id,
        companyId,
      );
    }
    await db.runAsync("UPDATE invoices SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND company_id = ?", now, now, id, companyId);
    await db.runAsync("UPDATE invoice_items SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE invoice_id = ? AND company_id = ?", now, now, id, companyId);
    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, ?, 'invoice', ?, 'delete', ?, ?, ?)`,
      createId('activity'),
      companyId,
      userId ?? null,
      id,
      `${existing.invoice_no} deleted.`,
      JSON.stringify({ type: existing.type }),
      now,
    );
  });
}

export async function convertDocument(
  companyId: string,
  sourceId: string,
  targetType: InvoiceType,
  userId?: string | null,
) {
  const source = await getDocumentById(companyId, sourceId);
  if (!source) throw new Error('Source document not found.');
  const targetNo = await nextDocumentNumber(companyId, targetType);
  const converted = await saveDocument({
    companyId,
    userId,
    type: targetType,
    invoiceNo: targetNo,
    partyId: source.document.party_id ?? null,
    invoiceDate: nowIso(),
    dueDate: source.document.due_date ?? null,
    sourceInvoiceId: source.document.id,
    referenceNo: source.document.invoice_no,
    notes: source.document.notes ?? null,
    status: stockAffectsInventory(targetType) ? 'posted' : 'draft',
    paidAmount: targetType === 'sale' || targetType === 'purchase' ? source.document.paid_amount : 0,
    metadata: { convertedFrom: source.document.type },
    lines: source.lines.map((line) => ({
      productId: line.product_id ?? null,
      itemName: line.item_name,
      quantity: line.quantity,
      unit: line.unit,
      rate: line.rate,
      discountAmount: line.discount_amount,
      taxId: line.tax_id ?? null,
      taxAmount: line.tax_amount,
      batchNo: line.batch_no ?? null,
      serialNo: line.serial_no ?? null,
    })),
  });
  await runInTransaction(async (db) => {
    await db.runAsync(
      "UPDATE invoices SET status = 'converted', updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?",
      nowIso(),
      companyId,
      sourceId,
    );
  });
  return converted;
}

export async function nextDocumentNumber(companyId: string, type: InvoiceType) {
  const prefixMap: Record<InvoiceType, string> = {
    sale: 'INV',
    purchase: 'BILL',
    sale_return: 'SR',
    purchase_return: 'PR',
    sale_order: 'SO',
    purchase_order: 'PO',
    estimate: 'EST',
    delivery_note: 'DN',
  };
  const prefix = prefixMap[type];
  const row = await queryFirst<{ count: number }>(
    'SELECT COUNT(*) as count FROM invoices WHERE company_id = ? AND type = ?',
    [companyId, type],
  );
  return `${prefix}-${String(Number(row?.count ?? 0) + 1).padStart(4, '0')}`;
}

function stockAffectsInventory(type: InvoiceType) {
  return type === 'sale' || type === 'purchase' || type === 'sale_return' || type === 'purchase_return';
}

async function applyStockMovement(
  db: { getFirstAsync: Function; runAsync: Function },
  companyId: string,
  type: InvoiceType,
  line: DocumentLineRow,
  now: string,
  reverse: boolean,
) {
  if (!line.product_id) return;
  const current = await db.getFirstAsync(
    'SELECT unit, secondary_unit, conversion_rate, current_stock, purchase_price FROM products WHERE id = ? AND company_id = ? LIMIT 1',
    line.product_id,
    companyId,
  ) as
    | { unit?: string; secondary_unit?: string; conversion_rate?: number; current_stock?: number; purchase_price?: number }
    | null;
  if (!current) return;

  const effectiveQty = convertToBaseQuantity(
    line.quantity,
    line.unit,
    current.unit || 'PCS',
    current.secondary_unit,
    current.conversion_rate,
  );

  const movement = stockMovementFor(type, effectiveQty, reverse);
  const balanceAfter = Number(current.current_stock ?? 0) + movement.qtyIn - movement.qtyOut;
  const conversionNote =
    line.unit && current.unit && line.unit.toUpperCase() !== current.unit.toUpperCase()
      ? `${line.quantity} ${line.unit} (converted to ${effectiveQty.toFixed(2)} ${current.unit})`
      : null;

  await db.runAsync(
    `INSERT INTO stock_movements
     (id, company_id, product_id, invoice_id, type, movement_date, qty_in, qty_out, balance_after, unit_cost, batch_no, serial_no, notes, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
    createId('stock_movement'),
    companyId,
    line.product_id,
    line.invoice_id,
    type,
    now,
    movement.qtyIn,
    movement.qtyOut,
    balanceAfter,
    Number(current.purchase_price ?? line.rate),
    line.batch_no ?? null,
    line.serial_no ?? null,
    reverse ? 'Automatic reversal' : conversionNote,
    now,
    now,
  );
  await db.runAsync(
    'UPDATE products SET current_stock = ?, updated_at = ?, version = version + 1 WHERE id = ? AND company_id = ?',
    balanceAfter,
    now,
    line.product_id,
    companyId,
  );
}

function stockMovementFor(type: InvoiceType, quantity: number, reverse: boolean) {
  const outbound = type === 'sale' || type === 'purchase_return';
  const normal = outbound ? { qtyIn: 0, qtyOut: quantity } : { qtyIn: quantity, qtyOut: 0 };
  const reversed = outbound ? { qtyIn: quantity, qtyOut: 0 } : { qtyIn: 0, qtyOut: quantity };
  return reverse ? reversed : normal;
}

function documentAffectsPartyBalance(type: InvoiceType) {
  return type === 'sale' || type === 'purchase' || type === 'sale_return' || type === 'purchase_return';
}

async function applyPartyBalance(
  db: { runAsync: Function },
  companyId: string,
  type: InvoiceType,
  partyId: string | null | undefined,
  amount: number,
  now: string,
  reverse: boolean,
) {
  if (!partyId || !documentAffectsPartyBalance(type) || amount === 0) return;
  const isCustomer = type === 'sale' || type === 'sale_return';
  const table = isCustomer ? 'customers' : 'suppliers';
  const isAddition = type === 'sale' || type === 'purchase';
  const sign = reverse ? (isAddition ? -1 : 1) : (isAddition ? 1 : -1);
  const delta = sign * amount;
  await db.runAsync(
    `UPDATE ${table} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
    delta,
    now,
    companyId,
    partyId,
  );
}

async function createOpeningPayment(
  db: { getFirstAsync: Function; runAsync: Function },
  input: DocumentInput,
  invoiceId: string,
  amount: number,
  now: string,
) {
  const direction = paymentDirectionFor(input.type);
  if (!direction) return;
  const account = await db.getFirstAsync(
    "SELECT id FROM cash_accounts WHERE company_id = ? AND type = 'cash' AND is_deleted = 0 ORDER BY created_at ASC LIMIT 1",
    input.companyId,
  ) as { id?: string } | null;
  const cashAccountId = account?.id ?? createId('cash_account');
  if (!account?.id) {
    await db.runAsync(
      `INSERT INTO cash_accounts
       (id, company_id, type, name, opening_balance, current_balance, status, notes, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, 'cash', 'Cash in Hand', 0, 0, 'active', '', ?, ?, 1, 'synced', 0)`,
      cashAccountId,
      input.companyId,
      now,
      now,
    );
  }
  const paymentId = createId('payment');
  await db.runAsync(
    `INSERT INTO payments
     (id, company_id, party_id, invoice_id, direction, payment_date, amount, method, reference_no, notes, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'cash', ?, ?, ?, ?, 1, 'synced', 0)`,
    paymentId,
    input.companyId,
    input.partyId ?? null,
    invoiceId,
    direction,
    input.invoiceDate,
    amount,
    input.invoiceNo,
    'Opening payment',
    now,
    now,
  );
  if (input.partyId) {
    const isCustomer = input.type === 'sale' || input.type === 'sale_return';
    const table = isCustomer ? 'customers' : 'suppliers';
    const isStandard = input.type === 'sale' || input.type === 'purchase';
    const delta = isStandard ? -amount : amount;
    await db.runAsync(
      `UPDATE ${table} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
      delta,
      now,
      input.companyId,
      input.partyId,
    );
  }
  const signedAmount = direction === 'in' ? amount : -amount;
  await db.runAsync(
    `INSERT INTO cash_transactions
     (id, company_id, account_id, party_id, payment_id, invoice_id, direction, transaction_date, amount, method, reference_no, notes, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'cash', ?, ?, ?, ?, 1, 'synced', 0)`,
    createId('cash_transaction'),
    input.companyId,
    cashAccountId,
    input.partyId ?? null,
    paymentId,
    invoiceId,
    direction,
    input.invoiceDate,
    amount,
    input.invoiceNo,
    'Invoice payment',
    now,
    now,
  );
  await db.runAsync(
    'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE id = ?',
    signedAmount,
    now,
    cashAccountId,
  );
}

function paymentDirectionFor(type: InvoiceType) {
  if (type === 'sale' || type === 'purchase_return') return 'in';
  if (type === 'purchase' || type === 'sale_return') return 'out';
  return null;
}
