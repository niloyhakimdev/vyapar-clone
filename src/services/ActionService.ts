import { Alert } from 'react-native';
import {
  ExportFilters,
  ExportFormat,
  ExportModule,
  exportData,
  printUtilityFile,
  shareUtilityFile,
} from './UtilitiesService';

export async function exportReport(module: ExportModule, format: ExportFormat, filters: ExportFilters = {}) {
  const result = await exportData(module, format, filters);
  Alert.alert('Export ready', `${result.fileName} saved offline.`);
  return result;
}

export async function exportAndShareReport(module: ExportModule, format: ExportFormat, filters: ExportFilters = {}) {
  const result = await exportData(module, format, filters);
  await shareUtilityFile(result.fileUri, result.fileName);
  return result;
}

export async function exportAndPrintReport(module: ExportModule, filters: ExportFilters = {}) {
  const result = await exportData(module, 'pdf', filters);
  await printUtilityFile(result.fileUri);
  return result;
}

export function showAccessRestricted() {
  Alert.alert('Access restricted', 'Your role does not have permission for this action.');
}

export function showOfflineOnlyMessage(feature = 'This feature') {
  Alert.alert('Offline mode', `${feature} is available locally on this device.`);
}
