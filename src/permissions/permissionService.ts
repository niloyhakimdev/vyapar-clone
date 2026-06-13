import { getSettingValue } from '../services/SettingsPersistenceService';

export type PermissionKey =
  | 'sales'
  | 'purchase'
  | 'expense'
  | 'reports'
  | 'stock'
  | 'settings'
  | 'delete'
  | 'edit';

export type RoleDefinition = {
  name: string;
  permissions: Record<PermissionKey, boolean>;
};

export const DEFAULT_ROLES: Record<string, RoleDefinition> = {
  Owner: {
    name: 'Owner',
    permissions: { sales: true, purchase: true, expense: true, reports: true, stock: true, settings: true, delete: true, edit: true },
  },
  Manager: {
    name: 'Manager',
    permissions: { sales: true, purchase: true, expense: true, reports: true, stock: true, settings: false, delete: false, edit: true },
  },
  Staff: {
    name: 'Staff',
    permissions: { sales: true, purchase: false, expense: false, reports: false, stock: true, settings: false, delete: false, edit: true },
  },
  Cashier: {
    name: 'Cashier',
    permissions: { sales: true, purchase: false, expense: true, reports: false, stock: false, settings: false, delete: false, edit: false },
  },
};

export async function getRoles(companyId: string) {
  return getSettingValue<Record<string, RoleDefinition>>(companyId, 'roles', DEFAULT_ROLES);
}

export async function hasPermission(companyId: string, roleId: string, permission: PermissionKey) {
  const roles = await getRoles(companyId);
  return roles[roleId]?.permissions[permission] ?? false;
}

export async function assertPermission(companyId: string, roleId: string, permission: PermissionKey) {
  if (!(await hasPermission(companyId, roleId, permission))) {
    throw new Error('You do not have permission to perform this action.');
  }
}
