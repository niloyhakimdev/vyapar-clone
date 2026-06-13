import { TableName } from '../database/sqliteSchema';

export const API_ENDPOINTS = {
  login: '/auth/login',
  register: '/auth/register',
  logout: '/auth/logout',
  refresh: '/auth/refresh',
  syncChanges: '/sync/changes',
} as const;

export type SyncableEntity = Exclude<TableName, 'sync_queue' | 'sync_logs' | 'activity_logs' | 'reports_cache'>;

export const ENTITY_ENDPOINTS: Record<SyncableEntity, string> = {
  users: '/users',
  business_profiles: '/business-profiles',
  companies: '/companies',
  customers: '/customers',
  suppliers: '/suppliers',
  product_categories: '/product-categories',
  products: '/products',
  taxes: '/taxes',
  invoices: '/invoices',
  invoice_items: '/invoice-items',
  payments: '/payments',
  expense_categories: '/expense-categories',
  expenses: '/expenses',
  stock_movements: '/stock-movements',
  cash_accounts: '/cash-accounts',
  cash_transactions: '/cash-transactions',
  cheques: '/cheques',
  notifications: '/notifications',
  settings: '/settings',
  backups: '/backups',
  import_logs: '/import-logs',
  export_logs: '/export-logs',
};

export function buildEntityEndpoint(entityType: SyncableEntity, entityId?: string) {
  const base = ENTITY_ENDPOINTS[entityType];
  return entityId ? `${base}/${encodeURIComponent(entityId)}` : base;
}
