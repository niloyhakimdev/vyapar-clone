import { queryAll, queryFirst, runInTransaction } from '../database/sqlite';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type PaymentDirection = 'in' | 'out';

export type PaymentRow = {
  id: string;
  company_id: string;
  party_id?: string | null;
  party_name?: string | null;
  invoice_id?: string | null;
  invoice_no?: string | null;
  direction: PaymentDirection;
  payment_date: string;
  amount: number;
  method: string;
  reference_no?: string | null;
  notes?: string | null;
};

export type PaymentInput = {
  companyId: string;
  userId?: string | null;
  direction: PaymentDirection;
  partyId?: string | null;
  invoiceId?: string | null;
  paymentDate: string;
  amount: number;
  method?: string;
  referenceNo?: string | null;
  notes?: string | null;
};

export async function listPayments(companyId: string, direction?: PaymentDirection, search = '') {
  const clauses = ['p.company_id = ?', 'p.is_deleted = 0'];
  const params: unknown[] = [companyId];
  if (direction) {
    clauses.push('p.direction = ?');
    params.push(direction);
  }
  if (search.trim()) {
    const term = `%${search.trim()}%`;
    clauses.push('(p.reference_no LIKE ? OR p.notes LIKE ? OR i.invoice_no LIKE ? OR c.name LIKE ? OR s.name LIKE ?)');
    params.push(term, term, term, term, term);
  }
  return queryAll<PaymentRow>(
    `SELECT
       p.id, p.company_id, p.party_id, COALESCE(c.name, s.name) as party_name,
       p.invoice_id, i.invoice_no, p.direction, p.payment_date, p.amount,
       p.method, p.reference_no, p.notes
     FROM payments p
     LEFT JOIN invoices i ON i.id = p.invoice_id AND i.company_id = p.company_id AND i.is_deleted = 0
     LEFT JOIN customers c ON c.id = p.party_id AND c.company_id = p.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = p.party_id AND s.company_id = p.company_id AND s.is_deleted = 0
     WHERE ${clauses.join(' AND ')}
     ORDER BY p.payment_date DESC, p.created_at DESC`,
    params,
  );
}

export async function getPaymentById(companyId: string, id: string) {
  return queryFirst<PaymentRow>(
    `SELECT
       p.id, p.company_id, p.party_id, COALESCE(c.name, s.name) as party_name,
       p.invoice_id, i.invoice_no, p.direction, p.payment_date, p.amount,
       p.method, p.reference_no, p.notes
     FROM payments p
     LEFT JOIN invoices i ON i.id = p.invoice_id AND i.company_id = p.company_id AND i.is_deleted = 0
     LEFT JOIN customers c ON c.id = p.party_id AND c.company_id = p.company_id AND c.is_deleted = 0
     LEFT JOIN suppliers s ON s.id = p.party_id AND s.company_id = p.company_id AND s.is_deleted = 0
     WHERE p.company_id = ? AND p.id = ? AND p.is_deleted = 0
     LIMIT 1`,
    [companyId, id],
  );
}

export async function savePayment(input: PaymentInput) {
  if (input.amount <= 0) throw new Error('Payment amount must be greater than zero.');
  const now = nowIso();
  const paymentId = createId('payment');

  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO payments
       (id, company_id, party_id, invoice_id, direction, payment_date, amount, method, reference_no, notes,
        created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      paymentId,
      input.companyId,
      input.partyId ?? null,
      input.invoiceId ?? null,
      input.direction,
      input.paymentDate,
      input.amount,
      input.method ?? 'cash',
      input.referenceNo ?? null,
      input.notes ?? null,
      now,
      now,
    );

    const account = (await db.getFirstAsync(
      "SELECT id FROM cash_accounts WHERE company_id = ? AND type = 'cash' AND is_deleted = 0 ORDER BY created_at ASC LIMIT 1",
      input.companyId,
    )) as { id?: string } | null;
    const accountId = account?.id ?? createId('cash_account');
    if (!account?.id) {
      await db.runAsync(
        `INSERT INTO cash_accounts
         (id, company_id, type, name, opening_balance, current_balance, status, notes, created_at, updated_at, version, sync_status, is_deleted)
         VALUES (?, ?, 'cash', 'Cash in Hand', 0, 0, 'active', '', ?, ?, 1, 'synced', 0)`,
        accountId,
        input.companyId,
        now,
        now,
      );
    }

    await db.runAsync(
      `INSERT INTO cash_transactions
       (id, company_id, account_id, party_id, payment_id, invoice_id, direction, transaction_date, amount, method, reference_no, notes,
        created_at, updated_at, version, sync_status, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'synced', 0)`,
      createId('cash_transaction'),
      input.companyId,
      accountId,
      input.partyId ?? null,
      paymentId,
      input.invoiceId ?? null,
      input.direction,
      input.paymentDate,
      input.amount,
      input.method ?? 'cash',
      input.referenceNo ?? null,
      input.notes ?? null,
      now,
      now,
    );

    const signedAmount = input.direction === 'in' ? input.amount : -input.amount;
    await db.runAsync(
      'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE id = ? AND company_id = ?',
      signedAmount,
      now,
      accountId,
      input.companyId,
    );

    if (input.invoiceId) {
      const invoice = (await db.getFirstAsync(
        'SELECT total, paid_amount FROM invoices WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
        input.companyId,
        input.invoiceId,
      )) as { total?: number; paid_amount?: number } | null;
      if (invoice) {
        const total = Number(invoice.total ?? 0);
        const paidAmount = Math.min(total, Number(invoice.paid_amount ?? 0) + input.amount);
        const balanceDue = Math.max(total - paidAmount, 0);
        const paymentStatus = balanceDue <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
        await db.runAsync(
          'UPDATE invoices SET paid_amount = ?, balance_due = ?, payment_status = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
          paidAmount,
          balanceDue,
          paymentStatus,
          now,
          input.companyId,
          input.invoiceId,
        );
      }
    }

    if (input.partyId) {
      const customer = (await db.getFirstAsync(
        'SELECT id FROM customers WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
        input.companyId,
        input.partyId,
      )) as { id?: string } | null;
      const isCustomer = Boolean(customer?.id);
      const tableName = isCustomer ? 'customers' : 'suppliers';
      const balanceDelta = isCustomer
        ? (input.direction === 'in' ? -input.amount : input.amount)
        : (input.direction === 'out' ? -input.amount : input.amount);

      await db.runAsync(
        `UPDATE ${tableName} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
        balanceDelta,
        now,
        input.companyId,
        input.partyId,
      );
    }

    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, ?, 'payment', ?, 'create', ?, ?, ?)`,
      createId('activity'),
      input.companyId,
      input.userId ?? null,
      paymentId,
      `${input.direction === 'in' ? 'Payment in' : 'Payment out'} saved.`,
      JSON.stringify({ direction: input.direction, amount: input.amount }),
      now,
    );
  });

  return getPaymentById(input.companyId, paymentId);
}

export async function deletePayment(companyId: string, id: string) {
  const now = nowIso();
  await runInTransaction(async (db) => {
    const payment = (await db.getFirstAsync(
      'SELECT id, party_id, invoice_id, direction, amount FROM payments WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
      companyId,
      id,
    )) as { id: string; party_id?: string | null; invoice_id?: string | null; direction: PaymentDirection; amount: number } | null;

    if (!payment) return;

    const cashRows = (await db.getAllAsync(
      'SELECT account_id, direction, amount FROM cash_transactions WHERE company_id = ? AND payment_id = ? AND is_deleted = 0',
      companyId,
      id,
    )) as Array<{ account_id: string; direction: PaymentDirection; amount: number }>;

    for (const row of cashRows) {
      const reverseAmount = row.direction === 'in' ? -Number(row.amount ?? 0) : Number(row.amount ?? 0);
      await db.runAsync(
        'UPDATE cash_accounts SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
        reverseAmount,
        now,
        companyId,
        row.account_id,
      );
    }

    if (payment.party_id) {
      const customer = (await db.getFirstAsync(
        'SELECT id FROM customers WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
        companyId,
        payment.party_id,
      )) as { id?: string } | null;
      const isCustomer = Boolean(customer?.id);
      const tableName = isCustomer ? 'customers' : 'suppliers';
      const reverseDelta = isCustomer
        ? (payment.direction === 'in' ? Number(payment.amount ?? 0) : -Number(payment.amount ?? 0))
        : (payment.direction === 'out' ? Number(payment.amount ?? 0) : -Number(payment.amount ?? 0));

      await db.runAsync(
        `UPDATE ${tableName} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
        reverseDelta,
        now,
        companyId,
        payment.party_id,
      );
    }

    if (payment.invoice_id) {
      const invoice = (await db.getFirstAsync(
        'SELECT total, paid_amount FROM invoices WHERE company_id = ? AND id = ? AND is_deleted = 0 LIMIT 1',
        companyId,
        payment.invoice_id,
      )) as { total?: number; paid_amount?: number } | null;
      if (invoice) {
        const total = Number(invoice.total ?? 0);
        const paidAmount = Math.max(0, Number(invoice.paid_amount ?? 0) - Number(payment.amount ?? 0));
        const balanceDue = Math.max(total - paidAmount, 0);
        const paymentStatus = balanceDue <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
        await db.runAsync(
          'UPDATE invoices SET paid_amount = ?, balance_due = ?, payment_status = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?',
          paidAmount,
          balanceDue,
          paymentStatus,
          now,
          companyId,
          payment.invoice_id,
        );
      }
    }

    await db.runAsync('UPDATE payments SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?', now, now, companyId, id);
    await db.runAsync('UPDATE cash_transactions SET is_deleted = 1, deleted_at = ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND payment_id = ?', now, now, companyId, id);
    await db.runAsync(
      `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
       VALUES (?, ?, NULL, 'payment', ?, 'delete', 'Payment deleted and ledger reversed.', ?, ?)`,
      createId('activity'),
      companyId,
      id,
      JSON.stringify({ direction: payment.direction, amount: payment.amount }),
      now,
    );
  });
}
