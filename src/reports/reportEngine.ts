import { execute, queryAll, queryFirst } from '../database/sqlite';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type ReportDateRange = {
  from: string;
  to: string;
};

type AmountRow = {
  amount: number | null;
};

export async function getCashflowReport(companyId: string, range: ReportDateRange) {
  const moneyIn = Number((await queryFirst<AmountRow>(
    `SELECT COALESCE(SUM(amount), 0) AS amount FROM payments
     WHERE company_id = ? AND direction = 'in' AND is_deleted = 0 AND payment_date BETWEEN ? AND ?`,
    [companyId, range.from, range.to],
  ))?.amount ?? 0);
  const paymentOut = Number((await queryFirst<AmountRow>(
    `SELECT COALESCE(SUM(amount), 0) AS amount FROM payments
     WHERE company_id = ? AND direction = 'out' AND is_deleted = 0 AND payment_date BETWEEN ? AND ?`,
    [companyId, range.from, range.to],
  ))?.amount ?? 0);
  const expenses = Number((await queryFirst<AmountRow>(
    `SELECT COALESCE(SUM(amount + tax_amount), 0) AS amount FROM expenses
     WHERE company_id = ? AND is_deleted = 0 AND expense_date BETWEEN ? AND ?`,
    [companyId, range.from, range.to],
  ))?.amount ?? 0);
  const transactions = await queryAll(
    `SELECT COALESCE(c.name, s.name, 'Walk-in') AS name, p.payment_date AS transaction_date,
            COALESCE(i.type, CASE WHEN p.direction = 'in' THEN 'Payment-in' ELSE 'Payment-out' END) AS transaction_type,
            p.direction, p.amount
     FROM payments p
     LEFT JOIN invoices i ON i.id = p.invoice_id
     LEFT JOIN customers c ON c.id = p.party_id
     LEFT JOIN suppliers s ON s.id = p.party_id
     WHERE p.company_id = ? AND p.is_deleted = 0 AND p.payment_date BETWEEN ? AND ?
     UNION ALL
     SELECT name, expense_date AS transaction_date, 'Expense' AS transaction_type, 'out' AS direction, amount + tax_amount AS amount
     FROM expenses
     WHERE company_id = ? AND is_deleted = 0 AND expense_date BETWEEN ? AND ?
     ORDER BY transaction_date DESC`,
    [companyId, range.from, range.to, companyId, range.from, range.to],
  );
  const moneyOut = paymentOut + expenses;
  const openingCash = 0;
  const closingCash = openingCash + moneyIn - moneyOut;
  const report = { openingCash, moneyIn, moneyOut, closingCash, transactions };
  await cacheReport(companyId, 'cashflow', range, report);
  return report;
}

export async function getStockSummaryReport(companyId: string) {
  const totals = await queryFirst<{ item_count: number; low_stock_count: number; stock_value: number }>(
    `SELECT COUNT(*) AS item_count,
            SUM(CASE WHEN current_stock <= low_stock_qty THEN 1 ELSE 0 END) AS low_stock_count,
            COALESCE(SUM(current_stock * purchase_price), 0) AS stock_value
     FROM products
     WHERE company_id = ? AND is_deleted = 0 AND status = 'active'`,
    [companyId],
  );
  const items = await queryAll(
    `SELECT id, name, current_stock AS stock_qty, current_stock * purchase_price AS stock_value, low_stock_qty
     FROM products
     WHERE company_id = ? AND is_deleted = 0
     ORDER BY name ASC`,
    [companyId],
  );
  const report = {
    itemCount: Number(totals?.item_count ?? 0),
    lowStockCount: Number(totals?.low_stock_count ?? 0),
    stockValue: Number(totals?.stock_value ?? 0),
    items,
  };
  await cacheReport(companyId, 'stock-summary', {}, report);
  return report;
}

export async function getProfitLossReport(companyId: string, range: ReportDateRange) {
  const rows = await queryAll<{ item_name: string; profit_loss_amount: number }>(
    `SELECT ii.item_name,
            COALESCE(SUM(ii.line_total - (COALESCE(p.purchase_price, 0) * ii.quantity)), 0) AS profit_loss_amount
     FROM invoice_items ii
     INNER JOIN invoices i ON i.id = ii.invoice_id
     LEFT JOIN products p ON p.id = ii.product_id
     WHERE i.company_id = ? AND i.type = 'sale' AND i.is_deleted = 0 AND ii.is_deleted = 0 AND i.invoice_date BETWEEN ? AND ?
     GROUP BY ii.item_name
     ORDER BY ii.item_name ASC`,
    [companyId, range.from, range.to],
  );
  const totalProfitLoss = rows.reduce((sum, row) => sum + Number(row.profit_loss_amount ?? 0), 0);
  const report = { rows, totalProfitLoss };
  await cacheReport(companyId, 'profit-loss', range, report);
  return report;
}

export async function getSalesReport(companyId: string, range: ReportDateRange) {
  return getInvoiceReport(companyId, 'sale', range);
}

export async function getPurchaseReport(companyId: string, range: ReportDateRange) {
  return getInvoiceReport(companyId, 'purchase', range);
}

async function getInvoiceReport(companyId: string, type: 'sale' | 'purchase', range: ReportDateRange) {
  const rows = await queryAll(
    `SELECT i.*, COALESCE(c.name, s.name, 'Walk-in') AS party_name
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id
     LEFT JOIN suppliers s ON s.id = i.party_id
     WHERE i.company_id = ? AND i.type = ? AND i.is_deleted = 0 AND i.invoice_date BETWEEN ? AND ?
     ORDER BY i.invoice_date DESC`,
    [companyId, type, range.from, range.to],
  );
  const summary = await queryFirst<{ total: number; paid_amount: number; balance_due: number }>(
    `SELECT COALESCE(SUM(total), 0) AS total, COALESCE(SUM(paid_amount), 0) AS paid_amount, COALESCE(SUM(balance_due), 0) AS balance_due
     FROM invoices
     WHERE company_id = ? AND type = ? AND is_deleted = 0 AND invoice_date BETWEEN ? AND ?`,
    [companyId, type, range.from, range.to],
  );
  const report = { rows, summary: summary ?? { total: 0, paid_amount: 0, balance_due: 0 } };
  await cacheReport(companyId, `${type}-report`, range, report);
  return report;
}

async function cacheReport(companyId: string, reportKey: string, filters: unknown, payload: unknown) {
  const now = nowIso();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60).toISOString();
  await execute(
    `INSERT INTO reports_cache (id, company_id, report_key, filters_hash, payload, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(company_id, report_key, filters_hash)
     DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at, expires_at = excluded.expires_at`,
    [createId('report'), companyId, reportKey, stableHash(filters), JSON.stringify(payload), now, expiresAt],
  );
}

function stableHash(value: unknown) {
  return JSON.stringify(value, Object.keys((value ?? {}) as Record<string, unknown>).sort());
}
