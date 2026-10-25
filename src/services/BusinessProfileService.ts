import { enqueueEntityMutation } from '../offline/offlineQueue';
import { repositories } from '../repositories/Repositories';
import { BusinessCardTheme, BusinessProfileEntity } from '../types/domain';
import { required } from '../utils/validation';

export type BusinessProfile = {
  id: string;
  businessName: string;
  ownerName: string;
  email: string;
  phone1: string;
  phone2: string;
  logo: string;
  address: string;
  description: string;
  businessType: string;
  businessCategory: string;
  signature: string;
  cardTheme: BusinessCardTheme;
  createdAt: string;
  updatedAt: string;
  syncStatus: string;
};

export type BusinessProfileDraft = Omit<BusinessProfile, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus'> & {
  id?: string;
};

export type BusinessProfileFallback = {
  businessName?: string | null;
  ownerName?: string | null;
  email?: string | null;
  phone?: string | null;
  logo?: string | null;
  address?: string | null;
  businessType?: string | null;
  businessCategory?: string | null;
};

export const cardThemes: BusinessCardTheme[] = ['modern', 'luxury', 'minimal', 'dark', 'corporate', 'bengali'];

export async function loadBusinessProfile(companyId: string, fallback: BusinessProfileFallback = {}) {
  const existing = await repositories.businessProfiles.findByCompanyId(companyId);
  if (existing) return mapBusinessProfile(existing);
  return saveBusinessProfile(companyId, {
    businessName: fallback.businessName || 'My Business',
    ownerName: fallback.ownerName || fallback.businessName || '',
    email: fallback.email || '',
    phone1: fallback.phone || '',
    phone2: '',
    logo: fallback.logo || '',
    address: fallback.address || '',
    description: '',
    businessType: fallback.businessType || 'Retail',
    businessCategory: fallback.businessCategory || '',
    signature: '',
    cardTheme: 'modern',
  });
}

export async function saveBusinessProfile(companyId: string, draft: BusinessProfileDraft) {
  const validation = required(draft.businessName, 'Business name');
  if (!validation.ok) throw new Error(validation.message);
  const saved = await repositories.businessProfiles.upsert({
    id: draft.id,
    company_id: companyId,
    business_name: (draft.businessName || '').trim(),
    owner_name: (draft.ownerName || '').trim(),
    email: (draft.email || '').trim(),
    phone1: (draft.phone1 || '').trim(),
    phone2: (draft.phone2 || '').trim(),
    logo: (draft.logo || '').trim(),
    address: (draft.address || '').trim(),
    description: (draft.description || '').trim(),
    business_type: (draft.businessType || 'Retail').trim(),
    business_category: (draft.businessCategory || '').trim(),
    signature: (draft.signature || '').trim(),
    card_theme: draft.cardTheme || 'modern',
    sync_status: 'synced',
  });
  await repositories.companies.upsert({
    id: companyId,
    company_id: companyId,
    name: saved.business_name,
    owner_name: saved.owner_name ?? '',
    phone: saved.phone1 ?? '',
    email: saved.email ?? '',
    address: saved.address ?? '',
    business_type: saved.business_type ?? 'Retail',
    logo_uri: saved.logo ?? '',
    sync_status: 'synced',
  } as any);
  await enqueueEntityMutation({
    companyId,
    entityType: 'business_profiles',
    entityId: saved.id,
    operation: draft.id ? 'update' : 'create',
    payload: saved,
  });
  await enqueueEntityMutation({
    companyId,
    entityType: 'companies',
    entityId: companyId,
    operation: 'update',
    payload: {
      id: companyId,
      name: saved.business_name,
      owner_name: saved.owner_name,
      phone: saved.phone1,
      email: saved.email,
      address: saved.address,
      business_type: saved.business_type,
      logo_uri: saved.logo,
    },
  });
  await repositories.activityLogs.record({
    companyId,
    entityType: 'business_profiles',
    entityId: saved.id,
    action: 'update',
    message: `Updated business profile for ${saved.business_name}.`,
  });
  return mapBusinessProfile(saved);
}

export async function removeBusinessLogo(companyId: string, profileId: string) {
  const existing = await repositories.businessProfiles.findById(profileId);
  if (!existing) throw new Error('Business profile not found.');
  return saveBusinessProfile(companyId, { ...mapBusinessProfile(existing), logo: '' });
}

export function mapBusinessProfile(row: BusinessProfileEntity): BusinessProfile {
  return {
    id: row.id,
    businessName: row.business_name || 'My Business',
    ownerName: row.owner_name || '',
    email: row.email || '',
    phone1: row.phone1 || '',
    phone2: row.phone2 || '',
    logo: row.logo || '',
    address: row.address || '',
    description: row.description || '',
    businessType: row.business_type || 'Retail',
    businessCategory: row.business_category || '',
    signature: row.signature || '',
    cardTheme: row.card_theme || 'modern',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status,
  };
}

export function getBusinessInitials(profile: Pick<BusinessProfile, 'businessName'> | null) {
  return String(profile?.businessName || 'B')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'B';
}
