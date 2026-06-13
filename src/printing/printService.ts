import { getSettingValue, setSettingValue } from '../services/SettingsPersistenceService';

export type PrinterConnectionType = 'bluetooth' | 'usb' | 'network';

export type PrinterConfig = {
  type: PrinterConnectionType;
  name: string;
  address: string;
  paperSize: '58mm' | '80mm' | 'A4';
  connected: boolean;
};

export async function savePrinterConfig(companyId: string, config: PrinterConfig) {
  await setSettingValue(companyId, 'printer:config', config);
  return config;
}

export async function getPrinterConfig(companyId: string) {
  return getSettingValue<PrinterConfig | null>(companyId, 'printer:config', null);
}

export async function connectPrinter(companyId: string, config: PrinterConfig) {
  const connected = { ...config, connected: true };
  await savePrinterConfig(companyId, connected);
  return connected;
}

export async function disconnectPrinter(companyId: string) {
  const current = await getPrinterConfig(companyId);
  if (!current) return null;
  const disconnected = { ...current, connected: false };
  await savePrinterConfig(companyId, disconnected);
  return disconnected;
}

export async function buildInvoicePrintPayload(companyId: string, invoiceId: string) {
  const printer = await getPrinterConfig(companyId);
  if (!printer?.connected) {
    throw new Error('No printer is connected.');
  }
  return { companyId, invoiceId, printer };
}
