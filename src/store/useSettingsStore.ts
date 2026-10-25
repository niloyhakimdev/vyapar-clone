import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance, I18nManager } from 'react-native';
import { create } from 'zustand';
import i18n from '../i18n';
import { COLORS, SIZES } from '../constants/theme';
import { getStoredSession } from '../offline/tokenStorage';
import { getSettingValue, setSettingValue } from '../services/SettingsPersistenceService';
import {
  TeamUserRecord,
  TeamUserStatus,
  createTeamUser,
  listTeamUsers,
  resetTeamUserPin as resetTeamUserPinRecord,
  updateTeamUser as updateTeamUserRecord,
} from '../services/TeamService';

export type AppLanguage = 'en' | 'bn' | 'hi' | 'ar';
export type ThemeMode = 'light' | 'dark' | 'system';
export type TaxMode = 'inclusive' | 'exclusive';
export type PrinterType = 'Bluetooth' | 'USB' | 'Network';
export type PaperSize = 'A4' | 'A5' | 'Thermal 58mm' | 'Thermal 80mm';
export type PermissionKey =
  | 'salesAccess'
  | 'purchaseAccess'
  | 'partiesAccess'
  | 'expenseAccess'
  | 'cashBankAccess'
  | 'reportsAccess'
  | 'stockAccess'
  | 'utilitiesAccess'
  | 'settingsAccess'
  | 'createPermission'
  | 'deletePermission'
  | 'editPermission'
  | 'exportPermission'
  | 'importPermission'
  | 'backupRestorePermission'
  | 'stockAdjustPermission'
  | 'manageTeamPermission';

export type CompanySettings = {
  companyName: string;
  businessType: string;
  ownerName: string;
  phoneNumber: string;
  email: string;
  address: string;
  city: string;
  country: string;
  currency: string;
  timezone: string;
  taxNumber: string;
  logoUri: string;
};

export type InvoiceSettings = {
  invoicePrefix: string;
  startingInvoiceNumber: number;
  footerNote: string;
  termsAndConditions: string;
  showLogoOnInvoice: boolean;
  showSignature: boolean;
  showTaxBreakdown: boolean;
  defaultPaymentTerms: string;
  paperSize: PaperSize;
  autoPrint: boolean;
};

export type TaxSettings = {
  enabled: boolean;
  defaultTaxId: string;
  taxes: TaxRecord[];
};

export type TaxRecord = {
  id: string;
  name: string;
  percentage: number;
  mode: TaxMode;
};

export type RoleRecord = {
  id: string;
  name: string;
  permissions: Record<PermissionKey, boolean>;
  system?: boolean;
};

export type UserRecord = {
  id: string;
  name: string;
  phone: string;
  email: string;
  roleId: string;
  status: TeamUserStatus;
};

export type UserRoleSettings = {
  activeUserId: string;
  roles: RoleRecord[];
  users: UserRecord[];
};

export type PrinterRecord = {
  id: string;
  name: string;
  type: PrinterType;
  address: string;
  connected: boolean;
};

export type PrinterSettings = {
  selectedPrinterId: string;
  receiptPaperSize: PaperSize;
  thermalPrinterSupport: boolean;
  printers: PrinterRecord[];
  lastScanAt: string;
};

export type ThemeSettings = {
  mode: ThemeMode;
  primaryColor: string;
  accentColor: string;
  fontSize: 'Small' | 'Medium' | 'Large';
  compactMode: boolean;
};

export type AppSettings = {
  company: CompanySettings;
  invoice: InvoiceSettings;
  tax: TaxSettings;
  userRoles: UserRoleSettings;
  printer: PrinterSettings;
  theme: ThemeSettings;
  language: AppLanguage;
  updatedAt: string;
};

type SettingsState = {
  settings: AppSettings;
  hydrated: boolean;
  saving: boolean;
  loadSettings: () => Promise<void>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  updateCompany: (patch: Partial<CompanySettings>) => Promise<void>;
  resetCompany: () => Promise<void>;
  updateInvoice: (patch: Partial<InvoiceSettings>) => Promise<void>;
  updateTaxEnabled: (enabled: boolean) => Promise<void>;
  addTax: (tax: Omit<TaxRecord, 'id'>) => Promise<boolean>;
  updateTax: (id: string, patch: Partial<Omit<TaxRecord, 'id'>>) => Promise<boolean>;
  deleteTax: (id: string) => Promise<void>;
  setDefaultTax: (id: string) => Promise<void>;
  updateRolePermission: (roleId: string, permission: PermissionKey, value: boolean) => Promise<void>;
  addRole: (name: string) => Promise<boolean>;
  addTeamUser: (input: { name: string; phone: string; roleId: string; pin: string; email?: string }) => Promise<boolean>;
  assignUserRole: (userId: string, roleId: string) => Promise<void>;
  updateTeamUserStatus: (userId: string, status: TeamUserStatus) => Promise<boolean>;
  resetTeamUserPin: (userId: string, pin: string) => Promise<boolean>;
  setActiveUser: (userId: string) => Promise<void>;
  scanPrinters: (type: PrinterType) => Promise<void>;
  connectPrinter: (id: string) => Promise<void>;
  disconnectPrinter: (id: string) => Promise<void>;
  updatePrinterSettings: (patch: Partial<Omit<PrinterSettings, 'printers'>>) => Promise<void>;
  updateTheme: (patch: Partial<ThemeSettings>) => Promise<void>;
  setLanguage: (language: AppLanguage) => Promise<void>;
};

const SETTINGS_KEY = '@erp_app_settings_v1';
const LANGUAGE_KEY = '@app_language';
const SETTINGS_DB_KEY = 'app:settings';

const allPermissions: Record<PermissionKey, boolean> = {
  salesAccess: true,
  purchaseAccess: true,
  partiesAccess: true,
  expenseAccess: true,
  cashBankAccess: true,
  reportsAccess: true,
  stockAccess: true,
  utilitiesAccess: true,
  settingsAccess: true,
  createPermission: true,
  deletePermission: true,
  editPermission: true,
  exportPermission: true,
  importPermission: true,
  backupRestorePermission: true,
  stockAdjustPermission: true,
  manageTeamPermission: true,
};

const managerPermissions: Record<PermissionKey, boolean> = {
  ...allPermissions,
  deletePermission: false,
  backupRestorePermission: false,
};

const employeePermissions: Record<PermissionKey, boolean> = {
  salesAccess: true,
  purchaseAccess: false,
  partiesAccess: true,
  expenseAccess: true,
  cashBankAccess: false,
  reportsAccess: false,
  stockAccess: true,
  utilitiesAccess: false,
  settingsAccess: false,
  createPermission: true,
  deletePermission: false,
  editPermission: true,
  exportPermission: false,
  importPermission: false,
  backupRestorePermission: false,
  stockAdjustPermission: false,
  manageTeamPermission: false,
};

const cashierPermissions: Record<PermissionKey, boolean> = {
  ...employeePermissions,
  cashBankAccess: true,
  expenseAccess: false,
  stockAccess: false,
  reportsAccess: true,
};

export const defaultSettings: AppSettings = {
  company: {
    companyName: 'My Business',
    businessType: 'Retail',
    ownerName: '',
    phoneNumber: '',
    email: '',
    address: '',
    city: 'Dhaka',
    country: 'Bangladesh',
    currency: 'BDT',
    timezone: 'Asia/Dhaka',
    taxNumber: '',
    logoUri: '',
  },
  invoice: {
    invoicePrefix: 'SALE',
    startingInvoiceNumber: 4,
    footerNote: 'Thank you for your business.',
    termsAndConditions: 'Goods once sold will not be returned without approval.',
    showLogoOnInvoice: true,
    showSignature: true,
    showTaxBreakdown: true,
    defaultPaymentTerms: 'Due on receipt',
    paperSize: 'A4',
    autoPrint: false,
  },
  tax: {
    enabled: false,
    defaultTaxId: 'vat-5',
    taxes: [
      { id: 'vat-5', name: 'VAT', percentage: 5, mode: 'exclusive' },
      { id: 'gst-10', name: 'GST', percentage: 10, mode: 'exclusive' },
    ],
  },
  userRoles: {
    activeUserId: '',
    roles: [
      { id: 'owner', name: 'Owner', permissions: { ...allPermissions }, system: true },
      {
        id: 'manager',
        name: 'Manager',
        permissions: { ...managerPermissions },
        system: true,
      },
      { id: 'employee', name: 'Employee', permissions: { ...employeePermissions }, system: true },
      {
        id: 'cashier',
        name: 'Cashier',
        permissions: { ...cashierPermissions },
        system: true,
      },
    ],
    users: [],
  },
  printer: {
    selectedPrinterId: '',
    receiptPaperSize: 'Thermal 80mm',
    thermalPrinterSupport: true,
    printers: [],
    lastScanAt: '',
  },
  theme: {
    mode: 'light',
    primaryColor: '#087EA3',
    accentColor: '#D72752',
    fontSize: 'Medium',
    compactMode: false,
  },
  language: 'en',
  updatedAt: '',
};

export const permissionLabels: Record<PermissionKey, string> = {
  salesAccess: 'Sales Access',
  purchaseAccess: 'Purchase Access',
  partiesAccess: 'Parties Access',
  expenseAccess: 'Expense Access',
  cashBankAccess: 'Cash/Bank Access',
  reportsAccess: 'Reports Access',
  stockAccess: 'Stock Access',
  utilitiesAccess: 'Utilities Access',
  settingsAccess: 'Settings Access',
  createPermission: 'Create Entries',
  deletePermission: 'Delete Permission',
  editPermission: 'Edit Permission',
  exportPermission: 'Export Data',
  importPermission: 'Import Data',
  backupRestorePermission: 'Backup/Restore',
  stockAdjustPermission: 'Stock Adjustment',
  manageTeamPermission: 'Manage Team',
};

const permissionKeys = Object.keys(permissionLabels) as PermissionKey[];

export function getActiveRole(settings: AppSettings) {
  const activeUser = settings.userRoles.users.find((user) => user.id === settings.userRoles.activeUserId);
  return settings.userRoles.roles.find((role) => role.id === activeUser?.roleId) || settings.userRoles.roles[0];
}

export function hasPermission(settings: AppSettings, permission: PermissionKey) {
  const role = getActiveRole(settings);
  return role?.permissions?.[permission] ?? false;
}

export function getDefaultTax(settings: AppSettings) {
  return settings.tax.taxes.find((tax) => tax.id === settings.tax.defaultTaxId) || settings.tax.taxes[0];
}

export function calculateDefaultTax(settings: AppSettings, amount: number) {
  if (!settings.tax.enabled) return 0;
  const tax = getDefaultTax(settings);
  if (!tax || tax.percentage <= 0) return 0;
  if (tax.mode === 'inclusive') {
    return (amount * tax.percentage) / (100 + tax.percentage);
  }
  return (amount * tax.percentage) / 100;
}

export function getInvoiceNumber(settings: AppSettings) {
  return `${settings.invoice.invoicePrefix}${String(settings.invoice.startingInvoiceNumber).padStart(3, '0')}`;
}

export function resolveThemeMode(mode: ThemeMode) {
  if (mode === 'system') {
    return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
  }
  return mode;
}

export function applyRuntimeSettings(settings: AppSettings) {
  const mode = resolveThemeMode(settings.theme.mode);
  COLORS.primary = settings.theme.primaryColor;
  COLORS.secondary = settings.theme.accentColor;
  COLORS.background = mode === 'dark' ? '#111827' : '#F0F4F8';
  COLORS.textDark = mode === 'dark' ? '#F8FAFC' : '#1C1C1E';
  COLORS.textLight = mode === 'dark' ? '#CBD5E1' : '#8E8E93';
  SIZES.fontSmall = settings.theme.fontSize === 'Large' ? 13 : settings.theme.fontSize === 'Small' ? 11 : 12;
  SIZES.fontMedium = settings.theme.fontSize === 'Large' ? 15 : settings.theme.fontSize === 'Small' ? 13 : 14;
  SIZES.fontLarge = settings.theme.fontSize === 'Large' ? 20 : settings.theme.fontSize === 'Small' ? 16 : 18;
  SIZES.padding = settings.theme.compactMode ? 12 : 16;
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(settings.language === 'ar');
  if (i18n.language !== settings.language) {
    void i18n.changeLanguage(settings.language);
  }
}

function mergeSettings(value: Partial<AppSettings>): AppSettings {
  const mergedRoles = mergeRoles(value.userRoles?.roles);

  return {
    ...defaultSettings,
    ...value,
    company: { ...defaultSettings.company, ...value.company },
    invoice: { ...defaultSettings.invoice, ...value.invoice },
    tax: {
      ...defaultSettings.tax,
      ...value.tax,
      taxes: value.tax?.taxes?.length ? value.tax.taxes : defaultSettings.tax.taxes,
    },
    userRoles: {
      ...defaultSettings.userRoles,
      ...value.userRoles,
      roles: mergedRoles,
      users: value.userRoles?.users?.map(normalizeSettingsUser) ?? defaultSettings.userRoles.users,
    },
    printer: {
      ...defaultSettings.printer,
      ...value.printer,
      printers: value.printer?.printers ?? defaultSettings.printer.printers,
    },
    theme: { ...defaultSettings.theme, ...value.theme },
    language: value.language ?? defaultSettings.language,
  };
}

function mergeRoles(roles?: RoleRecord[]) {
  const roleMap = new Map<string, RoleRecord>();
  defaultSettings.userRoles.roles.forEach((role) => {
    roleMap.set(role.id, { ...role, permissions: { ...allPermissions, ...role.permissions } });
  });
  roles?.forEach((role) => {
    const id = normalizeRoleId(role.id);
    const base = roleMap.get(id);
    roleMap.set(id, {
      ...base,
      ...role,
      id,
      permissions: {
        ...(base?.permissions ?? employeePermissions),
        ...role.permissions,
      },
    });
  });
  return Array.from(roleMap.values()).map((role) =>
    role.id === 'owner'
      ? {
          ...role,
          permissions: {
            ...role.permissions,
            settingsAccess: true,
            manageTeamPermission: true,
            backupRestorePermission: true,
          },
        }
      : role,
  );
}

function normalizeSettingsUser(user: UserRecord): UserRecord {
  return {
    ...user,
    email: user.email ?? '',
    roleId: normalizeRoleId(user.roleId),
    status: user.status === 'inactive' ? 'inactive' : 'active',
  };
}

function teamUserToSettingsUser(user: TeamUserRecord): UserRecord {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    roleId: normalizeRoleId(user.roleId),
    status: user.status,
  };
}

function normalizeRoleId(value: unknown) {
  const role = String(value ?? 'employee').trim().toLowerCase();
  if (role === 'staff') return 'employee';
  return role || 'employee';
}

async function loadSettingsWithTeamUsers() {
  const settings = await loadPersistedSettings();
  const session = await getStoredSession();
  if (!session?.companyId) return settings;
  const users = await listTeamUsers(session.companyId);
  return mergeSettings({
    ...settings,
    userRoles: {
      ...settings.userRoles,
      activeUserId: session.userId,
      users: users.map(teamUserToSettingsUser),
    },
  });
}

async function persistSettings(settings: AppSettings) {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  await AsyncStorage.setItem(LANGUAGE_KEY, settings.language);
  const companyId = await getActiveCompanyId();
  if (companyId) {
    await setSettingValue(companyId, SETTINGS_DB_KEY, settings);
  }
}

async function loadPersistedSettings() {
  const companyId = await getActiveCompanyId();
  const language = await AsyncStorage.getItem(LANGUAGE_KEY);
  if (companyId) {
    const dbSettings = await getSettingValue<Partial<AppSettings> | null>(companyId, SETTINGS_DB_KEY, null);
    if (dbSettings) {
      return mergeSettings({ ...dbSettings, language: (dbSettings.language || language || defaultSettings.language) as AppLanguage });
    }
  }
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  const parsed = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};
  return mergeSettings({ ...parsed, language: (parsed.language || language || defaultSettings.language) as AppLanguage });
}

async function getActiveCompanyId() {
  return (await getStoredSession())?.companyId ?? null;
}

function withTimestamp(settings: AppSettings): AppSettings {
  return { ...settings, updatedAt: new Date().toISOString() };
}

async function commitSettings(set: (state: Partial<SettingsState>) => void, settings: AppSettings) {
  const updated = withTimestamp(settings);
  set({ settings: updated, saving: true });
  applyRuntimeSettings(updated);
  try {
    await persistSettings(updated);
  } finally {
    set({ saving: false });
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: defaultSettings,
  hydrated: false,
  saving: false,

  loadSettings: async () => {
    const settings = await loadSettingsWithTeamUsers();
    set({ settings, hydrated: true });
    applyRuntimeSettings(settings);
  },

  saveSettings: async (settings) => commitSettings(set, mergeSettings(settings)),

  updateCompany: async (patch) => {
    const current = get().settings;
    await commitSettings(set, { ...current, company: { ...current.company, ...patch } });
  },

  resetCompany: async () => {
    const current = get().settings;
    await commitSettings(set, { ...current, company: { ...defaultSettings.company } });
  },

  updateInvoice: async (patch) => {
    const current = get().settings;
    await commitSettings(set, { ...current, invoice: { ...current.invoice, ...patch } });
  },

  updateTaxEnabled: async (enabled) => {
    const current = get().settings;
    await commitSettings(set, { ...current, tax: { ...current.tax, enabled } });
  },

  addTax: async (tax) => {
    if (!tax.name.trim() || tax.percentage < 0 || tax.percentage > 100) return false;
    const current = get().settings;
    const newTax: TaxRecord = { ...tax, id: `tax-${Date.now()}` };
    await commitSettings(set, { ...current, tax: { ...current.tax, taxes: [...current.tax.taxes, newTax], defaultTaxId: current.tax.defaultTaxId || newTax.id } });
    return true;
  },

  updateTax: async (id, patch) => {
    if (patch.percentage !== undefined && (patch.percentage < 0 || patch.percentage > 100)) return false;
    const current = get().settings;
    const taxes = current.tax.taxes.map((tax) => (tax.id === id ? { ...tax, ...patch } : tax));
    await commitSettings(set, { ...current, tax: { ...current.tax, taxes } });
    return true;
  },

  deleteTax: async (id) => {
    const current = get().settings;
    const taxes = current.tax.taxes.filter((tax) => tax.id !== id);
    const defaultTaxId = current.tax.defaultTaxId === id ? taxes[0]?.id ?? '' : current.tax.defaultTaxId;
    await commitSettings(set, { ...current, tax: { ...current.tax, taxes, defaultTaxId } });
  },

  setDefaultTax: async (id) => {
    const current = get().settings;
    await commitSettings(set, { ...current, tax: { ...current.tax, defaultTaxId: id } });
  },

  updateRolePermission: async (roleId, permission, value) => {
    if (roleId === 'owner' && !value && ['settingsAccess', 'manageTeamPermission', 'backupRestorePermission'].includes(permission)) {
      return;
    }
    const current = get().settings;
    const roles = current.userRoles.roles.map((role) =>
      role.id === roleId ? { ...role, permissions: { ...role.permissions, [permission]: value } } : role,
    );
    await commitSettings(set, { ...current, userRoles: { ...current.userRoles, roles } });
  },

  addRole: async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    const current = get().settings;
    if (current.userRoles.roles.some((role) => role.name.toLowerCase() === trimmed.toLowerCase())) return false;
    const role: RoleRecord = { id: `role-${Date.now()}`, name: trimmed, permissions: { ...employeePermissions } };
    await commitSettings(set, { ...current, userRoles: { ...current.userRoles, roles: [...current.userRoles.roles, role] } });
    return true;
  },

  addTeamUser: async (input) => {
    const companyId = await getActiveCompanyId();
    if (!companyId) return false;
    try {
      const user = await createTeamUser({ ...input, companyId });
      const current = get().settings;
      const users = [...current.userRoles.users.filter((item) => item.id !== user.id), teamUserToSettingsUser(user)];
      await commitSettings(set, { ...current, userRoles: { ...current.userRoles, users } });
      return true;
    } catch {
      return false;
    }
  },

  assignUserRole: async (userId, roleId) => {
    const current = get().settings;
    const companyId = await getActiveCompanyId();
    if (companyId) {
      const updated = await updateTeamUserRecord({ companyId, userId, roleId });
      const users = current.userRoles.users.map((user) => (user.id === userId ? teamUserToSettingsUser(updated) : user));
      await commitSettings(set, { ...current, userRoles: { ...current.userRoles, users } });
      return;
    }
    const users = current.userRoles.users.map((user) => (user.id === userId ? { ...user, roleId: normalizeRoleId(roleId) } : user));
    await commitSettings(set, { ...current, userRoles: { ...current.userRoles, users } });
  },

  updateTeamUserStatus: async (userId, status) => {
    const companyId = await getActiveCompanyId();
    if (!companyId) return false;
    try {
      const current = get().settings;
      const updated = await updateTeamUserRecord({ companyId, userId, status });
      const users = current.userRoles.users.map((user) => (user.id === userId ? teamUserToSettingsUser(updated) : user));
      await commitSettings(set, { ...current, userRoles: { ...current.userRoles, users } });
      return true;
    } catch {
      return false;
    }
  },

  resetTeamUserPin: async (userId, pin) => {
    const companyId = await getActiveCompanyId();
    if (!companyId) return false;
    try {
      await resetTeamUserPinRecord(companyId, userId, pin);
      return true;
    } catch {
      return false;
    }
  },

  setActiveUser: async (userId) => {
    const current = get().settings;
    await commitSettings(set, { ...current, userRoles: { ...current.userRoles, activeUserId: userId } });
  },

  scanPrinters: async (type) => {
    const current = get().settings;
    const now = new Date().toISOString();
    await commitSettings(set, { ...current, printer: { ...current.printer, lastScanAt: `${type}:${now}` } });
  },

  connectPrinter: async (id) => {
    const current = get().settings;
    const printers = current.printer.printers.map((printer) => ({ ...printer, connected: printer.id === id }));
    await commitSettings(set, { ...current, printer: { ...current.printer, printers, selectedPrinterId: id } });
  },

  disconnectPrinter: async (id) => {
    const current = get().settings;
    const printers = current.printer.printers.map((printer) => (printer.id === id ? { ...printer, connected: false } : printer));
    await commitSettings(set, {
      ...current,
      printer: {
        ...current.printer,
        printers,
        selectedPrinterId: current.printer.selectedPrinterId === id ? '' : current.printer.selectedPrinterId,
      },
    });
  },

  updatePrinterSettings: async (patch) => {
    const current = get().settings;
    await commitSettings(set, { ...current, printer: { ...current.printer, ...patch } });
  },

  updateTheme: async (patch) => {
    const current = get().settings;
    await commitSettings(set, { ...current, theme: { ...current.theme, ...patch } });
  },

  setLanguage: async (language) => {
    try {
      if (i18n.language !== language) {
        await i18n.changeLanguage(language);
      }
    } catch (e) {
      console.warn('Failed to change i18n language', e);
    }
    const current = get().settings;
    await commitSettings(set, { ...current, language });
  },
}));

export const settingsPermissionKeys = permissionKeys;
