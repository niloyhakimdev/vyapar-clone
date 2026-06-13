import { execute, queryAll, queryFirst } from '../database/sqlite';
import { TableName, tableColumns } from '../database/sqliteSchema';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type DbRow = Record<string, unknown> & { id: string };
export type ListOptions = {
  where?: Partial<Record<string, unknown>>;
  orderBy?: string;
  order?: 'ASC' | 'DESC';
  limit?: number;
  offset?: number;
  includeDeleted?: boolean;
};

export class BaseRepository<T extends DbRow> {
  constructor(public readonly table: TableName) {}

  get columns() {
    return [...tableColumns[this.table]];
  }

  async findById(id: string) {
    return queryFirst<T>(`SELECT * FROM ${this.table} WHERE id = ? LIMIT 1`, [id]);
  }

  async list(options: ListOptions = {}) {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (!options.includeDeleted && this.columns.includes('is_deleted')) {
      clauses.push('is_deleted = 0');
    }
    for (const [key, value] of Object.entries(options.where ?? {})) {
      this.assertColumn(key);
      clauses.push(`${key} = ?`);
      params.push(value);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const orderBy = options.orderBy && this.columns.includes(options.orderBy as any) ? `ORDER BY ${options.orderBy} ${options.order ?? 'DESC'}` : '';
    const limit = options.limit ? `LIMIT ${Number(options.limit)}` : '';
    const offset = options.offset ? `OFFSET ${Number(options.offset)}` : '';
    return queryAll<T>(`SELECT * FROM ${this.table} ${where} ${orderBy} ${limit} ${offset}`, params);
  }

  async create(input: Partial<T>) {
    const now = nowIso();
    const row = {
      ...input,
      id: input.id ?? createId(this.table),
      created_at: input.created_at ?? now,
      updated_at: input.updated_at ?? now,
      version: input.version ?? 1,
      sync_status: input.sync_status ?? 'synced',
      is_deleted: input.is_deleted ?? 0,
    } as Partial<T>;
    const columns = Object.keys(row).filter((key) => this.columns.includes(key as any));
    const placeholders = columns.map(() => '?').join(', ');
    const values = columns.map((key) => toSqlValue((row as Record<string, unknown>)[key]));
    await execute(`INSERT INTO ${this.table} (${columns.join(', ')}) VALUES (${placeholders})`, values);
    const created = await this.findById(String(row.id));
    if (!created) throw new Error(`Failed to create ${this.table} row.`);
    return created;
  }

  async update(id: string, patch: Partial<T>) {
    const now = nowIso();
    const nextPatch = { ...patch, updated_at: now } as Record<string, unknown>;
    const columns = Object.keys(nextPatch).filter((key) => key !== 'id' && this.columns.includes(key as any));
    if (!columns.length) {
      const current = await this.findById(id);
      if (!current) throw new Error(`${this.table} row not found.`);
      return current;
    }
    const assignments = columns.map((column) => `${column} = ?`);
    const values = columns.map((column) => toSqlValue(nextPatch[column]));
    values.push(id);
    await execute(`UPDATE ${this.table} SET ${assignments.join(', ')}, version = version + 1 WHERE id = ?`, values);
    const updated = await this.findById(id);
    if (!updated) throw new Error(`${this.table} row not found after update.`);
    return updated;
  }

  async softDelete(id: string) {
    return this.update(id, { is_deleted: 1, deleted_at: nowIso(), sync_status: 'synced' } as unknown as Partial<T>);
  }

  async hardDelete(id: string) {
    await execute(`DELETE FROM ${this.table} WHERE id = ?`, [id]);
  }

  async upsert(input: Partial<T> & { id: string }) {
    const existing = await this.findById(input.id);
    return existing ? this.update(input.id, input) : this.create(input);
  }

  assertColumn(column: string) {
    if (!this.columns.includes(column as any)) {
      throw new Error(`Invalid column "${column}" for table "${this.table}".`);
    }
  }
}

function toSqlValue(value: unknown) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return value as string | number | null;
}
