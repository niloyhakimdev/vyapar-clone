import { execute, queryAll, queryFirst, runInTransaction } from '../database/sqlite';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type CashAccountType = 'cash' | 'bank' | 'loan';
export type CashDirection = 'in' | 'out';
export type ChequeStatus = 'pending' | 'cleared' | 'bounced' | 'cancelled';

export type CashAccountRow = {
  id: string;
  type: CashAccountType;
  name: string;
  bank_name?: string | null;
  account_no?: string | null;
  opening_balance: number;
  current_balance: number;
  status: string;
  notes?: string | null;
};

export type CashTransactionRow = {
  id: string;
  account_id: string;
  related_account_id?: string | null;
  party_id?: string | null;
  payment_id?: string | null;
  expense_id?: string | null;
  invoice_id?: string | null;
  direction: CashDirection;
  transaction_date: string;
  amount: number;
  method: string;
  reference_no?: string | null;
  notes?: string | null;
  account_name?: string | null;
};

export type ChequeRow = {
  id: string;
  account_id?: string | null;
  party_id?: string | null;
  cheque_no: string;
  bank_name?: string | null;
  amount: number;
  direction: CashDirection;
  issue_date: string;
  due_date?: string | null;
  status: ChequeStatus;
  notes?: string | null;
};

export async function ensureDefaultCashAccount(companyId: string) {
  const existing = await queryFirst<CashAccountRow>(
    "SELECT * FROM cash_accounts WHERE company_id = ? AND type = 'cash' AND is_deleted = 0 ORDER BY created_at ASC LIMIT 1",
    [companyId],
  );
  if (existing) return existing;
  const now = nowIso();
  return repositories.cashAccounts.create({
    id: createId('cash_account'),
    company_id: companyId,
    type: 'cash',
    name: 'Cash in Hand',
    bank_name: null,
    account_no: null,
    opening_balance: 0,
    current_balance: 0,
    status: 'active',
    notes: '',
    created_at: now,
    updated_at: now,
    version: 1,
    sync_status: 'synced',
    is_deleted: 0,
  } as DbRow) as Promise<CashAccountRow>;
}

export async function listCashAccounts(companyId: string, type?: CashAccountType) {
  const typeClause = type ? 'AND type = ?' : '';
  const params = type ? [companyId, type] : [companyId];
  return queryAll<CashAccountRow>(
    `SELECT id, type, name, bank_name, account_no, opening_balance, current_balance, status, notes
     FROM cash_accounts
     WHERE company_id = ? AND is_deleted = 0 ${typeClause}
     ORDER BY type ASC, name ASC`,
    params,
  );
}

export async function saveCashAccount(
  companyId: string,
  input: {
    id?: string;
    type: CashAccountType;
    name: string;
    bankName?: string | null;
    accountNo?: string | null;
    openingBalance?: number;
    currentBalance?: number;
    status?: string;
    notes?: string | null;
  },
) {
  const now = nowIso();
  const balance = input.currentBalance ?? input.openingBalance ?? 0;
  const payload = {
    id: input.id ?? createId('cash_account'),
    company_id: companyId,
    type: input.type,
    name: input.name.trim(),
    bank_name: input.bankName ?? null,
    account_no: input.accountNo ?? null,
    opening_balance: input.openingBalance ?? balance,
    current_balance: balance,
    status: input.status ?? 'active',
    notes: input.notes ?? '',
    created_at: now,
    updated_at: now,
    version: 1,
    sync_status: 'synced',
    is_deleted: 0,
  } as DbRow;
  return input.id ? repositories.cashAccounts.update(input.id, payload) : repositories.cashAccounts.create(payload);
}

export async function deleteCashAccount(accountId: string) {
  return repositories.cashAccounts.softDelete(accountId);
}

export async function recordCashTransaction(
  companyId: string,
  input: {
    accountId?: string;
    direction: CashDirection;
    amount: number;
    transactionDate?: string;
    method?: string;
    referenceNo?: string | null;
    notes?: string | null;
    relatedAccountId?: string | null;
    partyId?: string | null;
    paymentId?: string | null;
    expenseId?: string | null;
    invoiceId?: string | null;
  },
) {
  const account = input.accountId ? { id: input.accountId } : await ensureDefaultCashAccount(companyId);
  const now = nowIso();
  const id = createId('cash_transaction');
  const signedAmount = input.direction === 'in' ? input.amount : -input.amount;
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO cash_transactions
       (id, company_id, account_id, related_account_id, party_id, payment_id, expense_id, invoice_id, direction, transaction_date, amount, method, reference_no, notes, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      id,
      companyId,
      account.id,
      input.relatedAccountId ?? null,
      input.partyId ?? null,
      input.paymentId ?? null,
      input.expenseId ?? null,
      input.invoiceId ?? null,
      input.direction,
      input.transactionDate ?? now,
      input.amount,
      input.method ?? 'cash',
      input.referenceNo ?? null,
      input.notes ?? null,
      now,
      now,
    );
    await db.runAsync(
      'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE id = ?',
      signedAmount,
      now,
      account.id,
    );
  });
  const created = await queryFirst<CashTransactionRow>('SELECT * FROM cash_transactions WHERE id = ? LIMIT 1', [id]);
  if (!created) throw new Error('Failed to save cash transaction.');
  return created;
}

export async function transferCash(
  companyId: string,
  input: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    transactionDate?: string;
    method?: string;
    referenceNo?: string | null;
    notes?: string | null;
  },
) {
  const now = nowIso();
  const outId = createId('cash_transfer_out');
  const inId = createId('cash_transfer_in');
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO cash_transactions
       (id, company_id, account_id, related_account_id, direction, transaction_date, amount, method, reference_no, notes, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, 'out', ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      outId,
      companyId,
      input.fromAccountId,
      input.toAccountId,
      input.transactionDate ?? now,
      input.amount,
      input.method ?? 'transfer',
      input.referenceNo ?? null,
      input.notes ?? 'Transfer out',
      now,
      now,
    );
    await db.runAsync(
      `INSERT INTO cash_transactions
       (id, company_id, account_id, related_account_id, direction, transaction_date, amount, method, reference_no, notes, created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      inId,
      companyId,
      input.toAccountId,
      input.fromAccountId,
      input.transactionDate ?? now,
      input.amount,
      input.method ?? 'transfer',
      input.referenceNo ?? null,
      input.notes ?? 'Transfer in',
      now,
      now,
    );
    await db.runAsync('UPDATE cash_accounts SET current_balance = current_balance - ?, updated_at = ?, version = version + 1 WHERE id = ?', input.amount, now, input.fromAccountId);
    await db.runAsync('UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE id = ?', input.amount, now, input.toAccountId);
  });
  return { outId, inId };
}

export async function listCashTransactions(
  companyId: string,
  filters: { accountId?: string; search?: string; startDate?: string; endDate?: string } = {},
) {
  const clauses = ['t.company_id = ?', 't.is_deleted = 0'];
  const params: unknown[] = [companyId];
  if (filters.accountId) {
    clauses.push('t.account_id = ?');
    params.push(filters.accountId);
  }
  if (filters.search?.trim()) {
    clauses.push('(t.reference_no LIKE ? OR t.notes LIKE ? OR a.name LIKE ?)');
    const term = `%${filters.search.trim()}%`;
    params.push(term, term, term);
  }
  if (filters.startDate) {
    clauses.push('t.transaction_date >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    clauses.push('t.transaction_date <= ?');
    params.push(filters.endDate);
  }
  return queryAll<CashTransactionRow>(
    `SELECT t.*, a.name as account_name
     FROM cash_transactions t
     LEFT JOIN cash_accounts a ON a.id = t.account_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY t.transaction_date DESC, t.created_at DESC`,
    params,
  );
}

export async function saveCheque(
  companyId: string,
  input: {
    id?: string;
    accountId?: string | null;
    partyId?: string | null;
    chequeNo: string;
    bankName?: string | null;
    amount: number;
    direction: CashDirection;
    issueDate: string;
    dueDate?: string | null;
    status?: ChequeStatus;
    notes?: string | null;
  },
) {
  const now = nowIso();
  const payload = {
    id: input.id ?? createId('cheque'),
    company_id: companyId,
    account_id: input.accountId ?? null,
    party_id: input.partyId ?? null,
    cheque_no: input.chequeNo.trim(),
    bank_name: input.bankName ?? null,
    amount: input.amount,
    direction: input.direction,
    issue_date: input.issueDate,
    due_date: input.dueDate ?? null,
    status: input.status ?? 'pending',
    notes: input.notes ?? null,
    created_at: now,
    updated_at: now,
    version: 1,
    sync_status: 'synced',
    is_deleted: 0,
  } as DbRow;
  return input.id ? repositories.cheques.update(input.id, payload) : repositories.cheques.create(payload);
}

export async function listCheques(companyId: string, status?: ChequeStatus) {
  const statusClause = status ? 'AND status = ?' : '';
  const params = status ? [companyId, status] : [companyId];
  return queryAll<ChequeRow>(
    `SELECT id, account_id, party_id, cheque_no, bank_name, amount, direction, issue_date, due_date, status, notes
     FROM cheques
     WHERE company_id = ? AND is_deleted = 0 ${statusClause}
     ORDER BY COALESCE(due_date, issue_date) DESC`,
    params,
  );
}

export async function updateChequeStatus(chequeId: string, status: ChequeStatus) {
  return repositories.cheques.update(chequeId, { status } as unknown as DbRow);
}

export async function deleteCheque(chequeId: string) {
  return repositories.cheques.softDelete(chequeId);
}

export async function getCashBankSummary(companyId: string) {
  await ensureDefaultCashAccount(companyId);
  const accountRows = await queryAll<{ type: CashAccountType; total: number; count: number }>(
    `SELECT type, COALESCE(SUM(current_balance), 0) as total, COUNT(*) as count
     FROM cash_accounts
     WHERE company_id = ? AND is_deleted = 0
     GROUP BY type`,
    [companyId],
  );
  const chequeRows = await queryFirst<{ pending: number }>(
    "SELECT COUNT(*) as pending FROM cheques WHERE company_id = ? AND is_deleted = 0 AND status = 'pending'",
    [companyId],
  );
  const byType = (type: CashAccountType) => accountRows.find((row) => row.type === type);
  return {
    cashBalance: Number(byType('cash')?.total ?? 0),
    bankBalance: Number(byType('bank')?.total ?? 0),
    loanBalance: Number(byType('loan')?.total ?? 0),
    cashAccountCount: Number(byType('cash')?.count ?? 0),
    bankAccountCount: Number(byType('bank')?.count ?? 0),
    loanAccountCount: Number(byType('loan')?.count ?? 0),
    pendingCheques: Number(chequeRows?.pending ?? 0),
  };
}

export async function resetCashAccountBalance(accountId: string, balance: number) {
  await execute('UPDATE cash_accounts SET current_balance = ?, updated_at = ?, version = version + 1 WHERE id = ?', [balance, nowIso(), accountId]);
}
