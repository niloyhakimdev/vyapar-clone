import { queryAll, queryFirst, runInTransaction } from '../database/sqlite';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type ExpenseCategoryRow = {
  id: string;
  name: string;
  description?: string | null;
  color?: string | null;
  expense_count: number;
  total_amount: number;
};

export type ExpenseRow = {
  id: string;
  company_id?: string;
  category_id?: string | null;
  category_name?: string | null;
  expense_date: string;
  name: string;
  amount: number;
  tax_amount: number;
  payment_method: string;
  notes?: string | null;
};

export async function listExpenseCategories(companyId: string, search = '') {
  const trimmed = search.trim();
  const searchClause = trimmed ? 'AND c.name LIKE ?' : '';
  const params = trimmed ? [companyId, `%${trimmed}%`] : [companyId];
  return queryAll<ExpenseCategoryRow>(
    `SELECT
       c.id, c.name, c.description, c.color,
       COUNT(e.id) as expense_count,
       COALESCE(SUM(e.amount), 0) as total_amount
     FROM expense_categories c
     LEFT JOIN expenses e ON e.category_id = c.id AND e.company_id = c.company_id AND e.is_deleted = 0
     WHERE c.company_id = ? AND c.is_deleted = 0 ${searchClause}
     GROUP BY c.id
     ORDER BY c.name ASC`,
    params,
  );
}

export async function saveExpenseCategory(
  companyId: string,
  input: { id?: string; name: string; description?: string | null; color?: string | null },
) {
  const now = nowIso();
  const payload = {
    id: input.id ?? createId('expense_category'),
    company_id: companyId,
    name: input.name.trim(),
    description: input.description ?? '',
    color: input.color ?? '#0A83D8',
    created_at: now,
    updated_at: now,
    version: 1,
    sync_status: 'synced',
    is_deleted: 0,
  } as DbRow;
  return input.id ? repositories.expenseCategories.update(input.id, payload) : repositories.expenseCategories.create(payload);
}

export async function deleteExpenseCategory(categoryId: string) {
  return repositories.expenseCategories.softDelete(categoryId);
}

export async function listExpenses(
  companyId: string,
  filters: { search?: string; categoryId?: string; startDate?: string; endDate?: string } = {},
) {
  const clauses = ['e.company_id = ?', 'e.is_deleted = 0'];
  const params: unknown[] = [companyId];
  if (filters.search?.trim()) {
    clauses.push('(e.name LIKE ? OR e.notes LIKE ? OR c.name LIKE ?)');
    const term = `%${filters.search.trim()}%`;
    params.push(term, term, term);
  }
  if (filters.categoryId) {
    clauses.push('e.category_id = ?');
    params.push(filters.categoryId);
  }
  if (filters.startDate) {
    clauses.push('e.expense_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    clauses.push('e.expense_date <= ?');
    params.push(filters.endDate);
  }
  return queryAll<ExpenseRow>(
    `SELECT
       e.id, e.category_id, c.name as category_name, e.expense_date, e.name,
       e.amount, e.tax_amount, e.payment_method, e.notes
     FROM expenses e
     LEFT JOIN expense_categories c ON c.id = e.category_id AND c.is_deleted = 0
     WHERE ${clauses.join(' AND ')}
     ORDER BY e.expense_date DESC, e.created_at DESC`,
    params,
  );
}

export async function getExpenseById(companyId: string, expenseId: string) {
  return queryFirst<ExpenseRow>(
    `SELECT
       e.id, e.company_id, e.category_id, c.name as category_name, e.expense_date, e.name,
       e.amount, e.tax_amount, e.payment_method, e.notes
     FROM expenses e
     LEFT JOIN expense_categories c ON c.id = e.category_id AND c.is_deleted = 0
     WHERE e.company_id = ? AND e.id = ? AND e.is_deleted = 0
     LIMIT 1`,
    [companyId, expenseId],
  );
}

export async function saveExpense(
  companyId: string,
  input: {
    id?: string;
    categoryId?: string | null;
    expenseDate: string;
    name: string;
    amount: number;
    taxAmount?: number;
    paymentMethod?: string;
    notes?: string | null;
  },
) {
  if (input.amount <= 0) throw new Error('Expense amount must be greater than zero.');
  const now = nowIso();
  const expenseId = input.id ?? createId('expense');

  await runInTransaction(async (db) => {
    const previous = input.id
      ? ((await db.getFirstAsync(
          'SELECT id, amount FROM expenses WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
          companyId,
          input.id,
        )) as { id: string; amount: number } | null)
      : null;

    if (previous) {
      await reverseExpenseCash(db, companyId, expenseId, Number(previous.amount ?? 0), now);
      await db.runAsync(
        `UPDATE expenses
         SET category_id = ?, expense_date = ?, name = ?, amount = ?, tax_amount = ?, payment_method = ?, notes = ?,
             updated_at = ?, version = version + 1
         WHERE company_id = ? AND id = ?`,
        input.categoryId ?? null,
        input.expenseDate,
        input.name.trim(),
        input.amount,
        input.taxAmount ?? 0,
        input.paymentMethod ?? 'cash',
        input.notes ?? null,
        now,
        companyId,
        expenseId,
      );
    } else {
      await db.runAsync(
        `INSERT INTO expenses
         (id, company_id, category_id, expense_date, name, amount, tax_amount, payment_method, notes,
          created_at, updated_at, version, sync_status, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
        expenseId,
        companyId,
        input.categoryId ?? null,
        input.expenseDate,
        input.name.trim(),
        input.amount,
        input.taxAmount ?? 0,
        input.paymentMethod ?? 'cash',
        input.notes ?? null,
        now,
        now,
      );
    }

    const accountId = await ensureCashAccount(db, companyId, now);
    await db.runAsync(
      `INSERT INTO cash_transactions
       (id, company_id, account_id, expense_id, direction, transaction_date, amount, method, reference_no, notes,
        created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      createId('cash_transaction'),
      companyId,
      accountId,
      expenseId,
      input.expenseDate,
      input.amount,
      input.paymentMethod ?? 'cash',
      expenseId,
      input.notes ?? null,
      now,
      now,
    );
    await db.runAsync(
      'UPDATE cash_accounts SET current_balance = current_balance - ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
      input.amount,
      now,
      companyId,
      accountId,
    );

    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, NULL, 'expense', ?, ?, ?, ?, ?)`,
      createId('activity'),
      companyId,
      expenseId,
      previous ? 'update' : 'create',
      previous ? 'Expense updated.' : 'Expense saved.',
      JSON.stringify({ amount: input.amount, categoryId: input.categoryId ?? null }),
      now,
    );
  });

  const saved = await getExpenseById(companyId, expenseId);
  if (!saved) throw new Error('Failed to save expense.');
  return saved;
}

export async function deleteExpense(companyId: string, expenseId: string) {
  const now = nowIso();
  await runInTransaction(async (db) => {
    const expense = (await db.getFirstAsync(
      'SELECT id, amount FROM expenses WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
      companyId,
      expenseId,
    )) as { id: string; amount: number } | null;
    if (!expense) return;
    await reverseExpenseCash(db, companyId, expenseId, Number(expense.amount ?? 0), now);
    await db.runAsync(
      'UPDATE expenses SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
      now,
      now,
      companyId,
      expenseId,
    );
    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, NULL, 'expense', ?, 'delete', 'Expense deleted and cash ledger reversed.', ?, ?)`,
      createId('activity'),
      companyId,
      expenseId,
      JSON.stringify({ amount: expense.amount }),
      now,
    );
  });
}

export async function getExpenseSummary(companyId: string) {
  const summary = await queryFirst<{
    total_amount: number;
    total_tax: number;
    expense_count: number;
  }>(
    `SELECT
       COALESCE(SUM(amount), 0) as total_amount,
       COALESCE(SUM(tax_amount), 0) as total_tax,
       COUNT(*) as expense_count
     FROM expenses
     WHERE company_id = ? AND is_deleted = 0`,
    [companyId],
  );
  return {
    totalAmount: Number(summary?.total_amount ?? 0),
    totalTax: Number(summary?.total_tax ?? 0),
    expenseCount: Number(summary?.expense_count ?? 0),
  };
}

async function ensureCashAccount(db: { getFirstAsync: Function; runAsync: Function }, companyId: string, now: string) {
  const account = (await db.getFirstAsync(
    "SELECT id FROM cash_accounts WHERE company_id = ? AND type = 'cash' AND is_deleted = 0 ORDER BY created_at ASC LIMIT 1",
    companyId,
  )) as { id?: string } | null;
  if (account?.id) return account.id;

  const accountId = createId('cash_account');
  await db.runAsync(
    `INSERT INTO cash_accounts
     (id, company_id, type, name, opening_balance, current_balance, status, notes, created_at, updated_at, version, sync_status, is_deleted)
     VALUES (?, ?, 'cash', 'Cash in Hand', 0, 0, 'active', '', ?, ?, 1, 'synced', 0)`,
    accountId,
    companyId,
    now,
    now,
  );
  return accountId;
}

async function reverseExpenseCash(
  db: { getAllAsync: Function; runAsync: Function },
  companyId: string,
  expenseId: string,
  fallbackAmount: number,
  now: string,
) {
  const rows = (await db.getAllAsync(
    'SELECT id, account_id, amount FROM cash_transactions WHERE company_id = ? AND expense_id = ? AND is_deleted = 0',
    companyId,
    expenseId,
  )) as Array<{ id: string; account_id: string; amount: number }>;

  if (!rows.length) return;
  for (const row of rows) {
    await db.runAsync(
      'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
      Number(row.amount ?? fallbackAmount),
      now,
      companyId,
      row.account_id,
    );
  }
  await db.runAsync(
    'UPDATE cash_transactions SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND expense_id = ?',
    now,
    now,
    companyId,
    expenseId,
  );
}
