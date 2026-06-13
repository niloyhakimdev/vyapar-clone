import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const schema = appSchema({
  version: 1,
  tables: [
    tableSchema({
      name: 'parties',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'phone', type: 'string', isOptional: true },
        { name: 'opening_balance', type: 'number' },
        { name: 'balance_type', type: 'string' }, // 'payable' or 'receivable'
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'items',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'code', type: 'string', isOptional: true },
        { name: 'category', type: 'string', isOptional: true },
        { name: 'sale_price', type: 'number' },
        { name: 'purchase_price', type: 'number' },
        { name: 'current_stock', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'transactions',
      columns: [
        { name: 'type', type: 'string' }, // 'sale', 'purchase', 'payment_in', 'payment_out'
        { name: 'party_id', type: 'string', isIndexed: true, isOptional: true },
        { name: 'total_amount', type: 'number' },
        { name: 'paid_amount', type: 'number' },
        { name: 'balance_due', type: 'number' },
        { name: 'payment_method', type: 'string' }, // 'cash', 'bank'
        { name: 'date', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
  ],
});