import { apiClient } from '../api/apiClient';
import { API_ENDPOINTS } from '../api/endpoints';
import { isApiConfigured } from '../config/env';
import { initializeSqliteDatabase } from '../database/sqlite';
import { enqueueEntityMutation } from '../offline/offlineQueue';
import { clearStoredSession, getStoredSession, saveSession, StoredSession } from '../offline/tokenStorage';
import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { createId } from '../utils/id';
import { hashSecret, legacyHashSecret } from '../utils/hash';

type RegisterInput = {
  businessName: string;
  phone: string;
  pin: string;
};

type CloudAuthResponse = Partial<StoredSession> & {
  user_id?: string;
  company_id?: string;
  role_id?: string;
  business_name?: string;
  phone_number?: string;
  access_token?: string | null;
  token?: string | null;
  user?: Partial<DbRow> & { id?: string };
  company?: Partial<DbRow> & { id?: string };
};

export async function restoreAuthSession() {
  await initializeSqliteDatabase();
  return getStoredSession();
}

export async function registerLocalBusiness(input: RegisterInput) {
  await initializeSqliteDatabase();
  const businessName = input.businessName.trim();
  const phone = input.phone.trim();
  const pin = input.pin.trim();
  if (!businessName) throw new Error('Business name is required.');
  if (!phone) throw new Error('Phone number is required.');
  if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be exactly 6 digits.');
  const companyId = createId('company');
  const userId = createId('user');
  const company = await repositories.companies.create({
    id: companyId,
    company_id: companyId,
    name: businessName,
    owner_name: businessName,
    phone,
    sync_status: 'pending',
  } as Partial<DbRow>);
  const user = await repositories.users.create({
    id: userId,
    company_id: companyId,
    name: businessName,
    phone,
    role_id: 'owner',
    pin_hash: hashSecret(pin),
    status: 'active',
    sync_status: 'pending',
  } as Partial<DbRow>);
  await repositories.activityLogs.record({
    companyId,
    userId,
    entityType: 'users',
    entityId: user.id,
    action: 'create_owner',
    message: `Created owner account for ${businessName}.`,
  });
  const localSession: StoredSession = {
    token: null,
    userId,
    companyId,
    roleId: 'owner',
    businessName,
    phoneNumber: phone,
  };
  const cloudSession = await tryCloudRegister({ businessName, phone, pin, company, user, fallback: localSession });
  if (cloudSession) {
    await repositories.companies.update(companyId, { sync_status: 'synced' } as Partial<DbRow>);
    await repositories.users.update(userId, { token: cloudSession.token, sync_status: 'synced' } as Partial<DbRow>);
    await saveSession(cloudSession);
    return cloudSession;
  }
  await enqueueEntityMutation({ companyId, entityType: 'companies', entityId: companyId, operation: 'create', payload: company });
  await enqueueEntityMutation({ companyId, entityType: 'users', entityId: userId, operation: 'create', payload: user });
  await saveSession(localSession);
  return localSession;
}

export async function loginWithPin(pin: string, phone?: string) {
  await initializeSqliteDatabase();
  const nextPin = pin.trim();
  if (!/^\d{6}$/.test(nextPin)) throw new Error('Enter your 6-digit PIN.');
  const nextPhone = phone?.trim();
  const candidates = await repositories.users.list({
    where: nextPhone ? { phone: nextPhone, pin_hash: hashSecret(nextPin), status: 'active' } : { pin_hash: hashSecret(nextPin), status: 'active' },
    limit: 1,
  });
  let user = candidates[0];
  if (!user) {
    // Check legacy hash for accounts created before sha-256 upgrade
    const legacyCandidates = await repositories.users.list({
      where: nextPhone ? { phone: nextPhone, pin_hash: legacyHashSecret(nextPin), status: 'active' } : { pin_hash: legacyHashSecret(nextPin), status: 'active' },
      limit: 1,
    });
    if (legacyCandidates[0]) {
      user = legacyCandidates[0];
      // Seamlessly upgrade PIN hash to SHA-256
      try {
        await repositories.users.update(user.id, { pin_hash: hashSecret(nextPin), sync_status: 'pending' } as Partial<DbRow>);
      } catch {
        // Continue even if update fails
      }
    }
  }
  if (!user) {
    const cloudSession = await tryCloudLogin(nextPin, nextPhone);
    if (!cloudSession) throw new Error('Invalid login credentials.');
    await saveSession(cloudSession);
    return cloudSession;
  }
  const companyId = String(user.company_id);
  const company = await repositories.companies.findById(companyId);
  const session: StoredSession = {
    token: typeof user.token === 'string' ? user.token : null,
    userId: String(user.id),
    companyId,
    roleId: normalizeRoleId(user.role_id),
    businessName: String(company?.name ?? 'Business'),
    phoneNumber: String(user.phone ?? ''),
  };
  const cloudSession = await tryCloudLogin(nextPin, nextPhone ?? session.phoneNumber, session);
  const nextSession = cloudSession ?? session;
  await saveSession(nextSession);
  return nextSession;
}

export async function logoutSession() {
  await clearStoredSession();
}

function normalizeRoleId(value: unknown) {
  const role = String(value ?? 'employee').trim().toLowerCase();
  if (role === 'owner') return 'owner';
  if (role === 'manager') return 'manager';
  if (role === 'cashier') return 'cashier';
  if (role === 'staff') return 'employee';
  return role || 'employee';
}

async function tryCloudRegister(input: {
  businessName: string;
  phone: string;
  pin: string;
  company: DbRow;
  user: DbRow;
  fallback: StoredSession;
}) {
  if (!isApiConfigured()) return null;
  try {
    const response = await apiClient.request<CloudAuthResponse>(API_ENDPOINTS.register, {
      method: 'POST',
      body: {
        company: input.company,
        user: { ...input.user, pin_hash: undefined },
        pin_hash: hashSecret(input.pin),
      },
    });
    return hydrateCloudSession(response, input.fallback, hashSecret(input.pin));
  } catch {
    return null;
  }
}

async function tryCloudLogin(pin: string, phone?: string, fallback?: StoredSession) {
  if (!isApiConfigured() || !phone) return null;
  try {
    const response = await apiClient.request<CloudAuthResponse>(API_ENDPOINTS.login, {
      method: 'POST',
      body: { phone, pin },
    });
    return hydrateCloudSession(response, fallback, hashSecret(pin));
  } catch {
    return null;
  }
}

async function hydrateCloudSession(response: CloudAuthResponse, fallback?: StoredSession, pinHash?: string): Promise<StoredSession | null> {
  const userId = stringValue(response.userId ?? response.user_id ?? response.user?.id ?? fallback?.userId);
  const companyId = stringValue(response.companyId ?? response.company_id ?? response.company?.id ?? response.user?.company_id ?? fallback?.companyId);
  if (!userId || !companyId) return null;
  const companyName = stringValue(response.businessName ?? response.business_name ?? response.company?.name ?? fallback?.businessName) || 'Business';
  const phone = stringValue(response.phoneNumber ?? response.phone_number ?? response.user?.phone ?? fallback?.phoneNumber);
  const roleId = normalizeRoleId(response.roleId ?? response.role_id ?? response.user?.role_id ?? fallback?.roleId);
  const token = stringValue(response.token ?? response.access_token ?? fallback?.token) || null;

  await repositories.companies.upsert({
    ...(response.company ?? {}),
    id: companyId,
    company_id: companyId,
    name: companyName,
    sync_status: 'synced',
  } as Partial<DbRow> & { id: string });
  await repositories.users.upsert({
    ...(response.user ?? {}),
    id: userId,
    company_id: companyId,
    name: response.user?.name ?? companyName,
    phone,
    role_id: roleId,
    pin_hash: response.user?.pin_hash ?? pinHash,
    status: response.user?.status ?? 'active',
    token,
    sync_status: 'synced',
  } as Partial<DbRow> & { id: string });

  return {
    token,
    userId,
    companyId,
    roleId,
    businessName: companyName,
    phoneNumber: phone,
  };
}

function stringValue(value: unknown) {
  if (value === null || value === undefined) return '';
  return String(value);
}

export type GoogleUserInput = {
  email: string;
  name?: string;
  photoUrl?: string;
};

export async function loginWithGoogle(input: GoogleUserInput) {
  await initializeSqliteDatabase();
  const email = input.email.trim().toLowerCase();
  if (!email) throw new Error('Email is required for Google login.');
  const displayName = input.name?.trim() || email.split('@')[0] || 'User';

  const existingUsers = await repositories.users.list({
    where: { email, status: 'active' },
    limit: 1,
  });

  let user = existingUsers[0];
  let companyId: string;
  let businessName: string;

  if (user) {
    companyId = String(user.company_id);
    const company = await repositories.companies.findById(companyId);
    businessName = String(company?.name ?? `${displayName}'s Business`);
  } else {
    companyId = createId('company');
    const userId = createId('user');
    businessName = `${displayName}'s Business`;

    await repositories.companies.create({
      id: companyId,
      company_id: companyId,
      name: businessName,
      owner_name: displayName,
      email,
      phone: '',
      sync_status: 'pending',
    } as Partial<DbRow>);

    user = await repositories.users.create({
      id: userId,
      company_id: companyId,
      name: displayName,
      email,
      phone: '',
      role_id: 'owner',
      pin_hash: 'google_auth',
      status: 'active',
      sync_status: 'pending',
    } as Partial<DbRow>);

    await repositories.businessProfiles.upsert({
      id: createId('biz_profile'),
      company_id: companyId,
      business_name: businessName,
      owner_name: displayName,
      email,
      phone1: '',
      logo: input.photoUrl || '',
      sync_status: 'pending',
    });

    await repositories.activityLogs.record({
      companyId,
      userId,
      entityType: 'users',
      entityId: user.id,
      action: 'google_login',
      message: `Signed in with Google as ${email}.`,
    });
  }

  const session: StoredSession = {
    token: null,
    userId: String(user.id),
    companyId,
    roleId: 'owner',
    businessName,
    phoneNumber: String(user.phone ?? ''),
  };

  await saveSession(session);
  return session;
}
