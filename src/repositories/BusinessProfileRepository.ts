import { execute, queryFirst } from '../database/sqlite';
import { BusinessCardTheme, BusinessProfileEntity, SyncStatus } from '../types/domain';
import { createId } from '../utils/id';
import { nowIso } from '../utils/dates';

export type BusinessProfileInput = {
  id?: string;
  company_id: string;
  business_name: string;
  owner_name?: string | null;
  email?: string | null;
  phone1?: string | null;
  phone2?: string | null;
  logo?: string | null;
  address?: string | null;
  description?: string | null;
  business_type?: string | null;
  business_category?: string | null;
  signature?: string | null;
  card_theme?: BusinessCardTheme;
  created_at?: string;
  updated_at?: string;
  sync_status?: SyncStatus;
};

export class BusinessProfileRepository {
  findById(id: string) {
    return queryFirst<BusinessProfileEntity>('SELECT * FROM business_profiles WHERE id = ? LIMIT 1', [id]);
  }

  findByCompanyId(companyId: string) {
    return queryFirst<BusinessProfileEntity>('SELECT * FROM business_profiles WHERE company_id = ? ORDER BY updated_at DESC LIMIT 1', [companyId]);
  }

  async upsert(input: BusinessProfileInput & { id?: string }) {
    const now = nowIso();
    const existing = input.id ? await this.findById(input.id) : await this.findByCompanyId(input.company_id);
    const id = existing?.id ?? input.id ?? createId('business_profile');
    const createdAt = existing?.created_at ?? input.created_at ?? now;
    const updatedAt = input.updated_at ?? now;
    await execute(
      `INSERT INTO business_profiles (
        id, company_id, business_name, owner_name, email, phone1, phone2, logo, address, description,
        business_type, business_category, signature, card_theme, created_at, updated_at, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        business_name = excluded.business_name,
        owner_name = excluded.owner_name,
        email = excluded.email,
        phone1 = excluded.phone1,
        phone2 = excluded.phone2,
        logo = excluded.logo,
        address = excluded.address,
        description = excluded.description,
        business_type = excluded.business_type,
        business_category = excluded.business_category,
        signature = excluded.signature,
        card_theme = excluded.card_theme,
        updated_at = excluded.updated_at,
        sync_status = excluded.sync_status`,
      [
        id,
        input.company_id,
        input.business_name,
        input.owner_name ?? null,
        input.email ?? null,
        input.phone1 ?? null,
        input.phone2 ?? null,
        input.logo ?? null,
        input.address ?? null,
        input.description ?? null,
        input.business_type ?? null,
        input.business_category ?? null,
        input.signature ?? null,
        input.card_theme ?? 'modern',
        createdAt,
        updatedAt,
        input.sync_status ?? 'synced',
      ],
    );
    const profile = await this.findById(id);
    if (!profile) throw new Error('Failed to save business profile.');
    return profile;
  }

  async update(id: string, patch: Partial<BusinessProfileInput>) {
    const existing = await this.findById(id);
    if (!existing) throw new Error('Business profile not found.');
    return this.upsert({
      ...existing,
      ...patch,
      id,
      company_id: existing.company_id,
      business_name: patch.business_name ?? existing.business_name,
      sync_status: patch.sync_status ?? 'synced',
      updated_at: nowIso(),
    });
  }

  async markSyncStatus(id: string, syncStatus: SyncStatus) {
    await execute('UPDATE business_profiles SET sync_status = ?, updated_at = ? WHERE id = ?', [syncStatus, nowIso(), id]);
    return this.findById(id);
  }

  async softDelete(id: string) {
    return this.markSyncStatus(id, 'synced');
  }
}
