export type SyncStatus = 'synced' | 'pending' | 'failed' | 'conflict';
export type EntityStatus = 'active' | 'inactive' | 'deleted';
export type PartyType = 'customer' | 'supplier';
export type InvoiceType =
  | 'sale'
  | 'purchase'
  | 'sale_return'
  | 'purchase_return'
  | 'sale_order'
  | 'purchase_order'
  | 'estimate'
  | 'delivery_note';
export type PaymentDirection = 'in' | 'out';
export type StockMovementType = 'sale' | 'purchase' | 'sale_return' | 'purchase_return' | 'adjustment' | 'opening';
export type QueueOperation = 'create' | 'update' | 'delete';
export type QueueState = 'pending' | 'syncing' | 'failed' | 'conflict' | 'synced';

export type BaseEntity = {
  id: string;
  company_id: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  version: number;
  sync_status: SyncStatus;
  is_deleted: number;
};

export type UserEntity = BaseEntity & {
  name: string;
  phone: string;
  email?: string | null;
  role_id: string;
  pin_hash?: string | null;
  token?: string | null;
  status: EntityStatus;
};

export type CompanyEntity = BaseEntity & {
  name: string;
  business_type: string;
  owner_name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  currency: string;
  timezone: string;
  tax_number?: string | null;
  logo_uri?: string | null;
};

export type BusinessCardTheme = 'modern' | 'luxury' | 'minimal' | 'dark' | 'corporate' | 'bengali';

export type BusinessProfileEntity = {
  id: string;
  company_id: string;
  business_name: string;
  owner_name: string;
  email?: string | null;
  phone1?: string | null;
  phone2?: string | null;
  logo?: string | null;
  address?: string | null;
  description?: string | null;
  business_type?: string | null;
  business_category?: string | null;
  signature?: string | null;
  card_theme: BusinessCardTheme;
  created_at: string;
  updated_at: string;
  sync_status: SyncStatus;
};

export type PartyEntity = BaseEntity & {
  type: PartyType;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  opening_balance: number;
  current_balance: number;
  credit_limit: number;
  status: EntityStatus;
};

export type ProductEntity = BaseEntity & {
  category_id?: string | null;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  unit: string;
  sale_price: number;
  purchase_price: number;
  current_stock: number;
  low_stock_qty: number;
  batch_enabled: number;
  serial_enabled: number;
  status: EntityStatus;
};

export type InvoiceEntity = BaseEntity & {
  type: InvoiceType;
  invoice_no: string;
  party_id?: string | null;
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
  status: 'draft' | 'hold' | 'posted' | 'cancelled' | 'converted' | 'closed';
  notes?: string | null;
};

export type InvoiceItemEntity = BaseEntity & {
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

export type SyncQueueEntity = {
  id: string;
  company_id: string;
  entity_type: string;
  entity_id: string;
  operation: QueueOperation;
  endpoint: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  payload: string;
  state: QueueState;
  retry_count: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
  synced_at?: string | null;
};
