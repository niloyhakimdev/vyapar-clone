import { enqueueEntityMutation } from '../offline/offlineQueue';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { combineValidations, nonNegativeNumber, required } from '../utils/validation';

type ExpenseInput = {
  companyId: string;
  categoryId?: string | null;
  expenseDate: string;
  name: string;
  amount: number;
  taxAmount?: number;
  paymentMethod?: string;
  notes?: string;
};

export async function createExpense(input: ExpenseInput) {
  const validation = combineValidations(
    required(input.companyId, 'Company is required.'),
    required(input.name, 'Expense name is required.'),
    required(input.expenseDate, 'Expense date is required.'),
    nonNegativeNumber(input.amount, 'Amount cannot be negative.'),
    nonNegativeNumber(input.taxAmount ?? 0, 'Tax amount cannot be negative.'),
  );
  if (!validation.ok || input.amount <= 0) {
    throw new Error(validation.ok ? 'Amount must be greater than zero.' : validation.message);
  }
  const expense = await repositories.expenses.create({
    company_id: input.companyId,
    category_id: input.categoryId ?? null,
    expense_date: input.expenseDate,
    name: input.name.trim(),
    amount: input.amount,
    tax_amount: input.taxAmount ?? 0,
    payment_method: input.paymentMethod ?? 'cash',
    notes: input.notes ?? null,
  } as Partial<DbRow>);
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'expenses', entityId: expense.id, operation: 'create', payload: expense });
  await repositories.activityLogs.record({
    companyId: input.companyId,
    entityType: 'expenses',
    entityId: expense.id,
    action: 'create',
    message: `Created expense ${input.name.trim()}.`,
  });
  return expense;
}
