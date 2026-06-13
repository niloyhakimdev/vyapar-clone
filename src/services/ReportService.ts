import { queryAll, queryFirst } from '../database/sqlite';
import { InvoiceType } from '../types/domain';

export type DateRangeFilter = {
  startDate?: string;
  endDate?: string;
};

export type DashboardSummary = {
  salesTotal: number;
  purchaseTotal: number;
  expenseTotal: number;
  receivableTotal: number;
  payableTotal: number;
  stockValue: number;
  cashBalance: number;
  lowStockCount: number;
  unreadNotifications: number;
};

export type RecentTransactionRow = {
  id: string;
  kind: 'invoice' | 'payment' | 'expense' | 'cash';
  type: string;
  title: string;
  party_name?: string | null;
  date: string;
  amount: number;
  direction?: 'in' | 'out' | null;
  status?: string | null;
};

export async function getDashboardSummary(companyId: string): Promise<DashboardSummary> {
  const invoiceRows = await queryAll<{ type: InvoiceType; total: number; balance_due: number }>(
    `SELECT type, COALESCE(SUM(total), 0) as total, COALESCE(SUM(balance_due), 0) as balance_due
     FROM invoices
     WHERE company_id = ? AND is_deleted = 0 AND status != 'cancelled'
     GROUP BY type`,
    [companyId],
  );
  const expense = await queryFirst<{ total: number }>(
    'SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE company_id = ? AND is_deleted = 0',
    [companyId],
  );
  const stock = await queryFirst<{ value: number; low_count: number }>(
    `SELECT
       COALESCE(SUM(current_stock * purchase_price), 0) as value,
       COALESCE(SUM(CASE WHEN low_stock_qty > 0 AND current_stock <= low_stock_qty THEN 1 ELSE 0 END), 0) as low_count
     FROM products
     WHERE company_id = ? AND is_deleted = 0`,
    [companyId],
  );
  const cash = await queryFirst<{ balance: number }>(
    'SELECT COALESCE(SUM(current_balance), 0) as balance FROM cash_accounts WHERE company_id = ? AND is_deleted = 0',
    [companyId],
  );
  const notifications = await queryFirst<{ count: number }>(
    "SELECT COUNT(*) as count FROM notifications WHERE company_id = ? AND is_deleted = 0 AND status = 'unread'",
    [companyId],
  );
  const sale = invoiceRows.find((row) => row.type === 'sale');
  const purchase = invoiceRows.find((row) => row.type === 'purchase');
  const saleReturn = invoiceRows.find((row) => row.type === 'sale_return');
  const purchaseReturn = invoiceRows.find((row) => row.type === 'purchase_return');
  return {
    salesTotal: Number(sale?.total ?? 0) - Number(saleReturn?.total ?? 0),
    purchaseTotal: Number(purchase?.total ?? 0) - Number(purchaseReturn?.total ?? 0),
    expenseTotal: Number(expense?.total ?? 0),
    receivableTotal: Number(sale?.balance_due ?? 0),
    payableTotal: Number(purchase?.balance_due ?? 0),
    stockValue: Number(stock?.value ?? 0),
    cashBalance: Number(cash?.balance ?? 0),
    lowStockCount: Number(stock?.low_count ?? 0),
    unreadNotifications: Number(notifications?.count ?? 0),
  };
}

export async function listRecentTransactions(
  companyId: string,
  filters: DateRangeFilter & { search?: string; type?: string } = {},
) {
  const rows = await queryAll<RecentTransactionRow>(
    `SELECT
       i.id,
       'invoice' as kind,
       i.type as type,
       i.invoice_no as title,
       COALESCE(c.name, s.name) as party_name,
       i.invoice_date as date,
       i.total as amount,
       CASE WHEN i.type IN ('sale', 'purchase_return') THEN 'in'
            WHEN i.type IN ('purchase', 'sale_return') THEN 'out'
            ELSE NULL END as direction,
       i.status as status
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id AND c.company_id = i.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = i.party_id AND s.company_id = i.company_id AND s.is_deleted = 0
     WHERE i.company_id = ? AND i.is_deleted = 0
     UNION ALL
     SELECT
       p.id,
       'payment' as kind,
       p.direction as type,
       COALESCE(p.reference_no, 'Payment') as title,
       COALESCE(c.name, s.name) as party_name,
       p.payment_date as date,
       p.amount as amount,
       p.direction as direction,
       NULL as status
     FROM payments p
     LEFT JOIN customers c ON c.id = p.party_id AND c.company_id = p.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = p.party_id AND s.company_id = p.company_id AND s.is_deleted = 0
     WHERE p.company_id = ? AND p.is_deleted = 0
     UNION ALL
     SELECT
       e.id,
       'expense' as kind,
       'expense' as type,
       e.name as title,
       ec.name as party_name,
       e.expense_date as date,
       e.amount as amount,
       'out' as direction,
       NULL as status
     FROM expenses e
     LEFT JOIN expense_categories ec ON ec.id = e.category_id AND ec.company_id = e.company_id AND ec.is_deleted = 0
     WHERE e.company_id = ? AND e.is_deleted = 0
     ORDER BY date DESC
     LIMIT 200`,
    [companyId, companyId, companyId],
  );
  return rows.filter((row) => {
    if (filters.type && filters.type !== 'all' && row.type !== filters.type && row.kind !== filters.type) return false;
    if (filters.startDate && row.date < filters.startDate) return false;
    if (filters.endDate && row.date > filters.endDate) return false;
    if (!filters.search?.trim()) return true;
    const term = filters.search.trim().toLowerCase();
    return [row.title, row.party_name, row.type, row.kind].some((value) => String(value ?? '').toLowerCase().includes(term));
  });
}

export async function getInvoiceReport(companyId: string, type: InvoiceType, filters: DateRangeFilter = {}) {
  const date = dateWhere('invoice_date', filters);
  return queryAll<Record<string, unknown>>(
    `SELECT
       i.invoice_no, i.invoice_date, COALESCE(c.name, s.name) as party_name,
       i.subtotal, i.discount_total, i.tax_total, i.total, i.paid_amount,
       i.balance_due, i.payment_status, i.status
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id AND c.company_id = i.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = i.party_id AND s.company_id = i.company_id AND s.is_deleted = 0
     WHERE i.company_id = ? AND i.type = ? AND i.is_deleted = 0 ${date.sql}
     ORDER BY i.invoice_date DESC`,
    [companyId, type, ...date.params],
  );
}

export async function getExpenseReport(companyId: string, filters: DateRangeFilter = {}) {
  const date = dateWhere('e.expense_date', filters);
  return queryAll<Record<string, unknown>>(
    `SELECT e.expense_date, e.name, ec.name as category, e.amount, e.tax_amount, e.payment_method, e.notes
     FROM expenses e
     LEFT JOIN expense_categories ec ON ec.id = e.category_id AND ec.company_id = e.company_id AND ec.is_deleted = 0
     WHERE e.company_id = ? AND e.is_deleted = 0 ${date.sql}
     ORDER BY e.expense_date DESC`,
    [companyId, ...date.params],
  );
}

export async function getStockReport(companyId: string) {
  return queryAll<Record<string, unknown>>(
    `SELECT p.name, p.sku, pc.name as category, p.unit, p.current_stock, p.low_stock_qty,
       p.purchase_price, p.sale_price, (p.current_stock * p.purchase_price) as stock_value
     FROM products p
     LEFT JOIN product_categories pc ON pc.id = p.category_id AND pc.company_id = p.company_id AND pc.is_deleted = 0
     WHERE p.company_id = ? AND p.is_deleted = 0
     ORDER BY p.name ASC`,
    [companyId],
  );
}

export async function getProfitLoss(companyId: string, filters: DateRangeFilter = {}) {
  const sales = totalForInvoice(companyId, 'sale', filters);
  const saleReturns = totalForInvoice(companyId, 'sale_return', filters);
  const purchases = totalForInvoice(companyId, 'purchase', filters);
  const purchaseReturns = totalForInvoice(companyId, 'purchase_return', filters);
  const expenseDate = dateWhere('expense_date', filters);
  const expenses = queryFirst<{ total: number }>(
    `SELECT COALESCE(SUM(amount), 0) as total FROM expenses WHERE company_id = ? AND is_deleted = 0 ${expenseDate.sql}`,
    [companyId, ...expenseDate.params],
  );
  const [salesRow, saleReturnRow, purchaseRow, purchaseReturnRow, expenseRow] = await Promise.all([sales, saleReturns, purchases, purchaseReturns, expenses]);
  const revenue = Number(salesRow?.total ?? 0) - Number(saleReturnRow?.total ?? 0);
  const cost = Number(purchaseRow?.total ?? 0) - Number(purchaseReturnRow?.total ?? 0);
  const expenseTotal = Number(expenseRow?.total ?? 0);
  return {
    revenue,
    cost,
    expenses: expenseTotal,
    grossProfit: revenue - cost,
    netProfit: revenue - cost - expenseTotal,
  };
}

export async function getBalanceSheet(companyId: string) {
  const summary = await getDashboardSummary(companyId);
  return {
    assets: summary.cashBalance + summary.stockValue + summary.receivableTotal,
    liabilities: summary.payableTotal,
    equity: summary.cashBalance + summary.stockValue + summary.receivableTotal - summary.payableTotal,
    cash: summary.cashBalance,
    stock: summary.stockValue,
    receivable: summary.receivableTotal,
    payable: summary.payableTotal,
  };
}

export async function getCashflow(companyId: string, filters: DateRangeFilter = {}) {
  const date = dateWhere('transaction_date', filters);
  const rows = await queryAll<{ direction: 'in' | 'out'; amount: number }>(
    `SELECT direction, amount FROM cash_transactions WHERE company_id = ? AND is_deleted = 0 ${date.sql}`,
    [companyId, ...date.params],
  );
  const inflow = rows.filter((row) => row.direction === 'in').reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const outflow = rows.filter((row) => row.direction === 'out').reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  return { inflow, outflow, netCashflow: inflow - outflow, rows };
}

export async function getPartyLedger(companyId: string, partyId: string) {
  return queryAll<RecentTransactionRow>(
    `SELECT
       i.id,
       'invoice' as kind,
       i.type as type,
       i.invoice_no as title,
       COALESCE(c.name, s.name) as party_name,
       i.invoice_date as date,
       i.total as amount,
       CASE WHEN i.type IN ('sale', 'purchase_return') THEN 'in'
            WHEN i.type IN ('purchase', 'sale_return') THEN 'out'
            ELSE NULL END as direction,
       i.status as status
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.party_id AND c.company_id = i.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = i.party_id AND s.company_id = i.company_id AND s.is_deleted = 0
     WHERE i.company_id = ? AND i.party_id = ? AND i.is_deleted = 0
     UNION ALL
     SELECT
       p.id,
       'payment' as kind,
       p.direction as type,
       COALESCE(p.reference_no, 'Payment') as title,
       COALESCE(c.name, s.name) as party_name,
       p.payment_date as date,
       p.amount as amount,
       p.direction as direction,
       NULL as status
     FROM payments p
     LEFT JOIN customers c ON c.id = p.party_id AND c.company_id = p.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = p.party_id AND s.company_id = p.company_id AND s.is_deleted = 0
     WHERE p.company_id = ? AND p.party_id = ? AND p.is_deleted = 0
     ORDER BY date DESC`,
    [companyId, partyId, companyId, partyId],
  );
}

function totalForInvoice(companyId: string, type: InvoiceType, filters: DateRangeFilter) {
  const date = dateWhere('invoice_date', filters);
  return queryFirst<{ total: number }>(
    `SELECT COALESCE(SUM(total), 0) as total
     FROM invoices
     WHERE company_id = ? AND type = ? AND is_deleted = 0 AND status != 'cancelled' ${date.sql}`,
    [companyId, type, ...date.params],
  );
}

function dateWhere(column: string, filters: DateRangeFilter) {
  const clauses: string[] = [];
  const params: string[] = [];
  if (filters.startDate) {
    clauses.push(`${column} >= ?`);
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    clauses.push(`${column} <= ?`);
    params.push(filters.endDate);
  }
  return { sql: clauses.length ? `AND ${clauses.join(' AND ')}` : '', params };
}
