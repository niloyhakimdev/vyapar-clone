import { BaseRepository, DbRow } from './BaseRepository';
import { ActivityLogRepository } from './ActivityLogRepository';
import { BusinessProfileRepository } from './BusinessProfileRepository';
import { SyncQueueRepository } from './SyncQueueRepository';

export const repositories = {
  users: new BaseRepository<DbRow>('users'),
  businessProfiles: new BusinessProfileRepository(),
  companies: new BaseRepository<DbRow>('companies'),
  customers: new BaseRepository<DbRow>('customers'),
  suppliers: new BaseRepository<DbRow>('suppliers'),
  productCategories: new BaseRepository<DbRow>('product_categories'),
  products: new BaseRepository<DbRow>('products'),
  taxes: new BaseRepository<DbRow>('taxes'),
  invoices: new BaseRepository<DbRow>('invoices'),
  invoiceItems: new BaseRepository<DbRow>('invoice_items'),
  payments: new BaseRepository<DbRow>('payments'),
  expenseCategories: new BaseRepository<DbRow>('expense_categories'),
  expenses: new BaseRepository<DbRow>('expenses'),
  stockMovements: new BaseRepository<DbRow>('stock_movements'),
  cashAccounts: new BaseRepository<DbRow>('cash_accounts'),
  cashTransactions: new BaseRepository<DbRow>('cash_transactions'),
  cheques: new BaseRepository<DbRow>('cheques'),
  notifications: new BaseRepository<DbRow>('notifications'),
  settings: new BaseRepository<DbRow>('settings'),
  reportCache: new BaseRepository<DbRow>('reports_cache'),
  syncQueue: new SyncQueueRepository(),
  activityLogs: new ActivityLogRepository(),
};
