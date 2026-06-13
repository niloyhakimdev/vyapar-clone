import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';

import { schema } from './schema';
import Party from './models/Party';
import Item from './models/Item';
import Transaction from './models/Transaction';

const adapter = new SQLiteAdapter({
  schema,
  // (Optional) JSDI setup ekhon dorkar nei, default SQLite is fine for now
  jsi: true, 
  onSetUpError: error => {
    console.error("Database setup error:", error);
  }
});

export const database = new Database({
  adapter,
  modelClasses: [
    Party,
    Item,
    Transaction,
  ],
});