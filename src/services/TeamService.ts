import { repositories } from '../repositories/Repositories';
import { DbRow } from '../repositories/BaseRepository';
import { getStoredSession } from '../offline/tokenStorage';
import { enqueueEntityMutation } from '../offline/offlineQueue';
import { createId } from '../utils/id';
import { hashSecret } from '../utils/hash';

export type TeamUserStatus = 'active' | 'inactive';

export type TeamUserRecord = {
  id: string;
  name: string;
  phone: string;
  email: string;
  roleId: string;
  status: TeamUserStatus;
};

export type TeamUserInput = {
  companyId: string;
  name: string;
  phone: string;
  roleId: string;
  pin: string;
  email?: string;
};

export async function listTeamUsers(companyId: string): Promise<TeamUserRecord[]> {
  const rows = await repositories.users.list({
    where: { company_id: companyId },
    orderBy: 'created_at',
    order: 'ASC',
    includeDeleted: true,
  });
  return rows
    .filter((row) => Number(row.is_deleted ?? 0) === 0)
    .map(mapTeamUser);
}

export async function createTeamUser(input: TeamUserInput) {
  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  const roleId = normalizeRoleId(input.roleId);
  const pin = input.pin.trim();
  if (!name) throw new Error('Team member name is required.');
  if (!phone) throw new Error('Phone number is required.');
  if (!/^\d{6}$/.test(pin)) throw new Error('PIN must be exactly 6 digits.');
  const existing = await repositories.users.list({ where: { company_id: input.companyId, phone }, includeDeleted: true, limit: 1 });
  if (existing.some((user) => Number(user.is_deleted ?? 0) === 0)) {
    throw new Error('A team member with this phone already exists.');
  }
  const row = await repositories.users.create({
    id: createId('user'),
    company_id: input.companyId,
    name,
    phone,
    email: input.email?.trim() || null,
    role_id: roleId,
    pin_hash: hashSecret(pin),
    status: 'active',
    sync_status: 'pending',
  } as Partial<DbRow>);
  await recordTeamActivity(input.companyId, row.id, 'create', `Created team member ${name}.`, { roleId });
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'users', entityId: row.id, operation: 'create', payload: row });
  return mapTeamUser(row);
}

export async function updateTeamUser(input: {
  companyId: string;
  userId: string;
  name?: string;
  phone?: string;
  roleId?: string;
  email?: string;
  status?: TeamUserStatus;
}) {
  const current = await repositories.users.findById(input.userId);
  if (!current || String(current.company_id) !== input.companyId) throw new Error('Team member not found.');
  const nextRoleId = input.roleId ? normalizeRoleId(input.roleId) : normalizeRoleId(current.role_id);
  const nextStatus = input.status ?? normalizeStatus(current.status);
  await assertOwnerSafety(input.companyId, String(current.id), nextRoleId, nextStatus);
  const phone = input.phone === undefined ? current.phone : normalizePhone(input.phone);
  if (!phone) throw new Error('Phone number is required.');
  if (phone !== String(current.phone ?? '')) {
    const duplicate = await repositories.users.list({ where: { company_id: input.companyId, phone }, includeDeleted: true, limit: 1 });
    if (duplicate.some((user) => user.id !== input.userId && Number(user.is_deleted ?? 0) === 0)) {
      throw new Error('A team member with this phone already exists.');
    }
  }
  const updated = await repositories.users.update(input.userId, {
    name: input.name?.trim() || current.name,
    phone,
    email: input.email === undefined ? current.email : input.email.trim() || null,
    role_id: nextRoleId,
    status: nextStatus,
    sync_status: 'pending',
  } as Partial<DbRow>);
  await recordTeamActivity(input.companyId, input.userId, 'update', `Updated team member ${String(updated.name)}.`, { roleId: nextRoleId, status: nextStatus });
  await enqueueEntityMutation({ companyId: input.companyId, entityType: 'users', entityId: input.userId, operation: 'update', payload: updated });
  return mapTeamUser(updated);
}

export async function resetTeamUserPin(companyId: string, userId: string, pin: string) {
  const current = await repositories.users.findById(userId);
  if (!current || String(current.company_id) !== companyId) throw new Error('Team member not found.');
  const nextPin = pin.trim();
  if (!/^\d{6}$/.test(nextPin)) throw new Error('PIN must be exactly 6 digits.');
  const updated = await repositories.users.update(userId, { pin_hash: hashSecret(nextPin), sync_status: 'pending' } as Partial<DbRow>);
  await recordTeamActivity(companyId, userId, 'reset_pin', `Reset PIN for ${String(current.name)}.`);
  await enqueueEntityMutation({ companyId, entityType: 'users', entityId: userId, operation: 'update', payload: updated });
}

async function assertOwnerSafety(companyId: string, userId: string, nextRoleId: string, nextStatus: TeamUserStatus) {
  const users = await listTeamUsers(companyId);
  const activeOwners = users.filter((user) => user.status === 'active' && normalizeRoleId(user.roleId) === 'owner');
  const target = users.find((user) => user.id === userId);
  if (!target || normalizeRoleId(target.roleId) !== 'owner') return;
  const remainsOwner = nextRoleId === 'owner' && nextStatus === 'active';
  if (!remainsOwner && activeOwners.length <= 1) {
    throw new Error('At least one active Owner must remain.');
  }
}

async function recordTeamActivity(companyId: string, entityId: string, action: string, message: string, metadata?: Record<string, unknown>) {
  const session = await getStoredSession();
  await repositories.activityLogs.record({
    companyId,
    userId: session?.userId ?? null,
    entityType: 'users',
    entityId,
    action,
    message,
    metadata,
  });
}

function mapTeamUser(row: DbRow): TeamUserRecord {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    roleId: normalizeRoleId(row.role_id),
    status: normalizeStatus(row.status),
  };
}

function normalizePhone(value: unknown) {
  return String(value ?? '').trim();
}

export function normalizeRoleId(value: unknown) {
  const role = String(value ?? 'employee').trim().toLowerCase();
  if (role === 'owner') return 'owner';
  if (role === 'manager') return 'manager';
  if (role === 'cashier') return 'cashier';
  if (role === 'staff') return 'employee';
  return role || 'employee';
}

function normalizeStatus(value: unknown): TeamUserStatus {
  return String(value ?? 'active').toLowerCase() === 'inactive' ? 'inactive' : 'active';
}
