import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import {
  BackupPreview,
  BackupRecord,
  ExportFormat,
  ExportModule,
  ImportModule,
  ImportPreview,
  UtilityLog,
  applyImport,
  createBackup,
  exportData,
  getUtilityStatus,
  listBackups,
  listExportLogs,
  listImportLogs,
  pickBackupFilePreview,
  readBackupPreview,
  pickImportFile,
  printUtilityFile,
  restoreBackup,
  setAutoBackupEnabled,
  shareUtilityFile,
} from '../../services/UtilitiesService';

const BLUE = '#087EA3';
const SCREEN_BLUE = '#EAF6FF';
const RED = '#D72752';
const GREEN = '#0BAF78';
const MUTED = '#81889A';

const importModules: { label: string; value: ImportModule }[] = [
  { label: 'Items', value: 'items' },
  { label: 'Inventory', value: 'inventory' },
  { label: 'Parties', value: 'parties' },
  { label: 'Customers', value: 'customers' },
  { label: 'Suppliers', value: 'suppliers' },
  { label: 'Sales', value: 'sales' },
  { label: 'Purchases', value: 'purchases' },
  { label: 'Expenses', value: 'expenses' },
];

const exportModules: { label: string; value: ExportModule }[] = [
  { label: 'Sales reports', value: 'sales_reports' },
  { label: 'Purchase reports', value: 'purchase_reports' },
  { label: 'Inventory reports', value: 'inventory_reports' },
  { label: 'Cashflow reports', value: 'cashflow_reports' },
  { label: 'Profit/loss reports', value: 'profit_loss_reports' },
  { label: 'Party ledgers', value: 'party_ledgers' },
  { label: 'Full database export', value: 'full_database' },
];

const exportFormats: { label: string; value: ExportFormat }[] = [
  { label: 'Excel', value: 'excel' },
  { label: 'CSV', value: 'csv' },
  { label: 'PDF', value: 'pdf' },
  { label: 'JSON', value: 'json' },
];

export function BackupRestoreScreen({ navigation }: any) {
  const [loading, setLoading] = useState(false);
  const [autoBackup, setAutoBackup] = useState(false);
  const [lastBackup, setLastBackup] = useState<BackupRecord | null>(null);
  const [pendingSync, setPendingSync] = useState(0);
  const [history, setHistory] = useState<BackupRecord[]>([]);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const [status, backups] = await Promise.all([getUtilityStatus(), listBackups()]);
    setAutoBackup(status.autoBackup);
    setLastBackup(status.lastBackup ?? null);
    setPendingSync(status.pendingSyncCount);
    setHistory(backups);
  }, []);

  useEffect(() => {
    void load().catch((error) => setMessage(error instanceof Error ? error.message : 'Could not load utility status.'));
  }, [load]);

  const runBackup = async (cloud = false) => {
    setLoading(true);
    setMessage('');
    try {
      const backup = await createBackup(cloud ? 'cloud' : 'local');
      setMessage(cloud ? 'Cloud backup queued. It will upload when sync is available.' : 'Encrypted local backup created.');
      setLastBackup(backup);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Backup failed.');
    } finally {
      setLoading(false);
    }
  };

  const pickRestoreFile = async () => {
    setLoading(true);
    setMessage('');
    try {
      const nextPreview = await pickBackupFilePreview();
      if (nextPreview) {
        setPreview(nextPreview);
        setMessage('Backup validated. Review the preview before restoring.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Backup validation failed.');
    } finally {
      setLoading(false);
    }
  };

  const confirmRestore = () => {
    if (!preview) {
      setMessage('Select and validate a backup file first.');
      return;
    }
    Alert.alert('Restore backup', 'This will replace local company data with the selected backup. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restore',
        style: 'destructive',
        onPress: () => {
          void doRestore();
        },
      },
    ]);
  };

  const doRestore = async () => {
    if (!preview) return;
    setLoading(true);
    setMessage('');
    try {
      await restoreBackup(preview);
      setPreview(null);
      setMessage('Backup restored safely.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Restore failed and was rolled back.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAuto = async (value: boolean) => {
    setAutoBackup(value);
    try {
      await setAutoBackupEnabled(value);
      setMessage(value ? 'Auto backup enabled.' : 'Auto backup disabled.');
    } catch (error) {
      setAutoBackup(!value);
      setMessage(error instanceof Error ? error.message : 'Could not update auto backup.');
    }
  };

  const shareLastBackup = async () => {
    if (!lastBackup) {
      setMessage('No backup found to share. Please create a backup first.');
      return;
    }
    try {
      await shareUtilityFile(lastBackup.file_uri, lastBackup.file_name);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not share backup.');
    }
  };

  const handleShareBackup = async (backup: BackupRecord) => {
    try {
      await shareUtilityFile(backup.file_uri, backup.file_name);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not share backup.');
    }
  };

  const handleRestoreFromHistory = async (backup: BackupRecord) => {
    setLoading(true);
    setMessage('');
    try {
      const nextPreview = await readBackupPreview(backup.file_uri, backup.file_name);
      setPreview(nextPreview);
      setMessage('Backup validated. Tap "Restore Backup" below to restore.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Failed to read backup.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <UtilityShell navigation={navigation} title="Backup & Restore" loading={loading}>
      <Section title="Backup Status">
        <View style={styles.summaryGrid}>
          <SummaryTile label="Last Backup" value={lastBackup ? formatDate(lastBackup.created_at) : 'Never'} />
          <SummaryTile label="Backup Status" value={lastBackup?.status ?? 'Ready'} tone={lastBackup?.status === 'failed' ? 'danger' : 'success'} />
          <SummaryTile label="Pending Sync" value={String(pendingSync)} />
          <SummaryTile label="Storage" value={lastBackup?.storage_type ?? 'Local'} />
        </View>
        <ToggleRow label="Auto Backup" value={autoBackup} onValueChange={toggleAuto} />
      </Section>

      <Section title="Backup Actions">
        <ActionButton icon="shield-checkmark-outline" label="Manual Backup" onPress={() => runBackup(false)} />
        {lastBackup ? (
          <ActionButton
            icon="share-social-outline"
            label="Share / Save to Google Drive / Files"
            secondary
            onPress={shareLastBackup}
          />
        ) : null}
        <ActionButton icon="cloud-upload-outline" label="Cloud Backup" secondary onPress={() => runBackup(true)} />
      </Section>

      <Section title="Restore Backup">
        <ActionButton icon="folder-open-outline" label="Select Backup File" onPress={pickRestoreFile} />
        {preview ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle} allowFontScaling={false}>{preview.fileName}</Text>
            <Text style={styles.previewMeta} allowFontScaling={false}>
              {formatDate(preview.metadata.createdAt)}  |  {Object.values(preview.counts).reduce((sum, count) => sum + count, 0)} records
            </Text>
            <View style={styles.chipWrap}>
              {Object.entries(preview.counts).slice(0, 8).map(([table, count]) => (
                <View key={table} style={styles.smallChip}>
                  <Text style={styles.smallChipText} allowFontScaling={false}>{table}: {count}</Text>
                </View>
              ))}
            </View>
            <ActionButton icon="refresh-outline" label="Restore Backup" danger onPress={confirmRestore} />
          </View>
        ) : null}
      </Section>

      <Section title="Backup History">
        {history.length ? (
          history.map((backup) => (
            <HistoryRow
              key={backup.id}
              title={backup.file_name}
              subtitle={`${formatDate(backup.created_at)} | ${backup.storage_type}`}
              status={backup.status}
              onShare={() => handleShareBackup(backup)}
              onRestore={() => handleRestoreFromHistory(backup)}
            />
          ))
        ) : (
          <EmptyState text="No backups created yet." />
        )}
      </Section>
      <StatusMessage message={message} />
    </UtilityShell>
  );
}

export function ImportDataScreen({ navigation }: any) {
  const [module, setModule] = useState<ImportModule>('items');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [logs, setLogs] = useState<UtilityLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const loadLogs = useCallback(async () => setLogs(await listImportLogs()), []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const pickFile = async () => {
    setLoading(true);
    setMessage('');
    try {
      const nextPreview = await pickImportFile(module);
      if (nextPreview) {
        setPreview(nextPreview);
        setMessage('Dry run preview is ready.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import preview failed.');
    } finally {
      setLoading(false);
    }
  };

  const importNow = async () => {
    if (!preview) {
      setMessage('Choose a file and review the dry run first.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const result = await applyImport(preview);
      setMessage(`Imported ${result.successRows} rows. ${result.failedRows} rows need correction.`);
      setPreview(null);
      await loadLogs();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Import failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <UtilityShell navigation={navigation} title="Import Data" loading={loading}>
      <Section title="Import Module">
        <OptionGrid options={importModules} value={module} onSelect={(value) => {
          setModule(value);
          setPreview(null);
        }} />
      </Section>

      <Section title="Import File">
        <ActionButton icon="document-attach-outline" label="Select Excel / CSV / JSON" onPress={pickFile} />
        {preview ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewTitle} allowFontScaling={false}>{preview.fileName}</Text>
            <View style={styles.summaryGrid}>
              <SummaryTile label="Rows" value={String(preview.totalRows)} />
              <SummaryTile label="Valid" value={String(Math.max(preview.validRows, 0))} tone="success" />
              <SummaryTile label="Duplicates" value={String(preview.duplicateRows)} tone="danger" />
              <SummaryTile label="Errors" value={String(preview.errors.length)} tone={preview.errors.length ? 'danger' : 'success'} />
            </View>
            <Text style={styles.subheading} allowFontScaling={false}>Column Mapping</Text>
            <View style={styles.chipWrap}>
              {Object.entries(preview.mapping).map(([source, target]) => (
                <View key={`${source}-${target}`} style={styles.smallChip}>
                  <Text style={styles.smallChipText} allowFontScaling={false}>{source}{' -> '}{target}</Text>
                </View>
              ))}
            </View>
            {preview.errors.slice(0, 4).map((issue) => (
              <Text key={`${issue.row}-${issue.field}-${issue.message}`} style={styles.errorLine} allowFontScaling={false}>
                Row {issue.row}: {issue.message}
              </Text>
            ))}
            <ActionButton icon="checkmark-circle-outline" label="Apply Import" onPress={importNow} />
          </View>
        ) : null}
      </Section>

      <Section title="Import Logs">
        {logs.length ? logs.map((log) => <HistoryRow key={log.id} title={String(log.file_name ?? log.module)} subtitle={`${String(log.module)} | ${formatDate(String(log.created_at))}`} status={String(log.status ?? '')} />) : <EmptyState text="No import logs yet." />}
      </Section>
      <StatusMessage message={message} />
    </UtilityShell>
  );
}

export function ExportDataScreen({ navigation }: any) {
  const [module, setModule] = useState<ExportModule>('sales_reports');
  const [format, setFormat] = useState<ExportFormat>('excel');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [category, setCategory] = useState('');
  const [columns, setColumns] = useState('');
  const [logs, setLogs] = useState<UtilityLog[]>([]);
  const [lastExport, setLastExport] = useState<{ fileUri: string; fileName: string; format: ExportFormat } | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const selectedColumns = useMemo(() => columns.split(',').map((item) => item.trim()).filter(Boolean), [columns]);
  const loadLogs = useCallback(async () => setLogs(await listExportLogs()), []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const createExport = async () => {
    setLoading(true);
    setMessage('');
    try {
      const result = await exportData(module, format, {
        startDate: startDate.trim() || undefined,
        endDate: endDate.trim() || undefined,
        category: category.trim() || undefined,
        columns: selectedColumns.length ? selectedColumns : undefined,
      });
      setLastExport({ fileUri: result.fileUri, fileName: result.fileName, format: result.format });
      setMessage(`Export created with ${result.rowCount} rows.`);
      await loadLogs();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Export failed.');
    } finally {
      setLoading(false);
    }
  };

  const shareLast = async () => {
    if (!lastExport) {
      setMessage('Create an export first.');
      return;
    }
    await shareUtilityFile(lastExport.fileUri, lastExport.fileName);
  };

  const printLast = async () => {
    if (!lastExport) {
      setMessage('Create a PDF export first.');
      return;
    }
    if (lastExport.format !== 'pdf') {
      setMessage('Printing is available for PDF exports.');
      return;
    }
    await printUtilityFile(lastExport.fileUri);
  };

  return (
    <UtilityShell navigation={navigation} title="Export Data" loading={loading}>
      <Section title="Export Module">
        <OptionGrid options={exportModules} value={module} onSelect={setModule} />
      </Section>

      <Section title="Export Format">
        <OptionGrid options={exportFormats} value={format} onSelect={setFormat} />
      </Section>

      <Section title="Filters">
        <Field label="Start Date" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" />
        <Field label="End Date" value={endDate} onChangeText={setEndDate} placeholder="YYYY-MM-DD" />
        <Field label="Category" value={category} onChangeText={setCategory} placeholder="Optional category" />
        <Field label="Custom Columns" value={columns} onChangeText={setColumns} placeholder="Comma separated field names" />
      </Section>

      <Section title="Export Actions">
        <ActionButton icon="download-outline" label="Create Export" onPress={createExport} />
        <ActionButton icon="share-social-outline" label="Share Export" secondary onPress={shareLast} />
        <ActionButton icon="print-outline" label="Print PDF" secondary onPress={printLast} />
      </Section>

      <Section title="Export Logs">
        {logs.length ? logs.map((log) => <HistoryRow key={log.id} title={String(log.file_name ?? log.module)} subtitle={`${String(log.module)} | ${String(log.format ?? '')} | ${formatDate(String(log.created_at))}`} status={String(log.status ?? '')} />) : <EmptyState text="No export logs yet." />}
      </Section>
      <StatusMessage message={message} />
    </UtilityShell>
  );
}

function UtilityShell({ navigation, title, loading, children }: { navigation: any; title: string; loading: boolean; children: React.ReactNode }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconButton} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
        {loading ? <ActivityIndicator color={COLORS.white} /> : <View style={styles.headerSpacer} />}
      </View>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} allowFontScaling={false}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function SummaryTile({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'danger' }) {
  return (
    <View style={styles.summaryTile}>
      <Text style={styles.tileLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.tileValue, tone === 'success' && styles.greenText, tone === 'danger' && styles.redText]} numberOfLines={1} allowFontScaling={false}>
        {value}
      </Text>
    </View>
  );
}

function ActionButton({ icon, label, onPress, secondary, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; secondary?: boolean; danger?: boolean }) {
  return (
    <TouchableOpacity style={[styles.actionButton, secondary && styles.secondaryButton, danger && styles.dangerButton]} activeOpacity={0.78} onPress={onPress}>
      <Ionicons name={icon} size={20} color={secondary ? BLUE : COLORS.white} />
      <Text style={[styles.actionButtonText, secondary && styles.secondaryButtonText]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function ToggleRow({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel} allowFontScaling={false}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ false: '#D4DAE4', true: '#BFE7FF' }} thumbColor={value ? BLUE : COLORS.white} />
    </View>
  );
}

function OptionGrid<T extends string>({ options, value, onSelect }: { options: { label: string; value: T }[]; value: T; onSelect: (value: T) => void }) {
  return (
    <View style={styles.optionGrid}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <TouchableOpacity key={option.value} style={[styles.optionChip, active && styles.optionChipActive]} activeOpacity={0.78} onPress={() => onSelect(option.value)}>
            <Text style={[styles.optionChipText, active && styles.optionChipTextActive]} allowFontScaling={false}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Field({ label, value, onChangeText, placeholder }: { label: string; value: string; onChangeText: (value: string) => void; placeholder?: string }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel} allowFontScaling={false}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9AA3AF"
        autoCapitalize="none"
      />
    </View>
  );
}

function HistoryRow({
  title,
  subtitle,
  status,
  onShare,
  onRestore,
}: {
  title: string;
  subtitle: string;
  status: string;
  onShare?: () => void;
  onRestore?: () => void;
}) {
  const statusColor = status.includes('fail') ? RED : status.includes('queue') ? '#F59E0B' : GREEN;
  return (
    <View style={styles.historyRow}>
      <View style={styles.historyIcon}>
        <Ionicons name="document-text-outline" size={20} color={BLUE} />
      </View>
      <View style={styles.historyText}>
        <Text style={styles.historyTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
        <Text style={styles.historySub} numberOfLines={1} allowFontScaling={false}>{subtitle}</Text>
      </View>
      <Text style={[styles.statusText, { color: statusColor }]} allowFontScaling={false}>{status || 'completed'}</Text>
      {(onShare || onRestore) && (
        <View style={styles.historyActions}>
          {onShare ? (
            <TouchableOpacity style={styles.historyActionBtn} activeOpacity={0.7} onPress={onShare}>
              <Ionicons name="share-social-outline" size={17} color={BLUE} />
            </TouchableOpacity>
          ) : null}
          {onRestore ? (
            <TouchableOpacity style={styles.historyActionBtn} activeOpacity={0.7} onPress={onRestore}>
              <Ionicons name="refresh-outline" size={17} color={GREEN} />
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </View>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name="file-tray-outline" size={28} color="#A3ACBA" />
      <Text style={styles.emptyText} allowFontScaling={false}>{text}</Text>
    </View>
  );
}

function StatusMessage({ message }: { message: string }) {
  if (!message) return null;
  const isError = /fail|error|required|different|invalid|correction/i.test(message);
  return <Text style={[styles.statusMessage, isError && styles.statusError]} allowFontScaling={false}>{message}</Text>;
}

function formatDate(value: string) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: BLUE,
  },
  header: {
    minHeight: 68,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  iconButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '900',
  },
  headerSpacer: {
    width: 42,
  },
  screen: {
    flex: 1,
    backgroundColor: SCREEN_BLUE,
  },
  content: {
    padding: 14,
    paddingBottom: 30,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#263B46',
    fontSize: 17,
    fontWeight: '900',
    marginBottom: 8,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DDE8F2',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryTile: {
    width: '47%',
    minHeight: 72,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E5ECF4',
    padding: 10,
    justifyContent: 'center',
  },
  tileLabel: {
    color: MUTED,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 7,
  },
  tileValue: {
    color: '#1F2933',
    fontSize: 15,
    fontWeight: '900',
  },
  greenText: {
    color: GREEN,
  },
  redText: {
    color: RED,
  },
  toggleRow: {
    minHeight: 48,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLabel: {
    color: '#263B46',
    fontSize: 14,
    fontWeight: '900',
  },
  actionButton: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 14,
  },
  secondaryButton: {
    backgroundColor: '#EEF8FF',
    borderWidth: 1,
    borderColor: '#CBEAFF',
  },
  dangerButton: {
    backgroundColor: RED,
  },
  actionButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryButtonText: {
    color: BLUE,
  },
  previewBox: {
    marginTop: 12,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  previewTitle: {
    color: '#1F2933',
    fontSize: 14,
    fontWeight: '900',
  },
  previewMeta: {
    color: MUTED,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  smallChip: {
    borderRadius: 8,
    backgroundColor: '#EFF3F7',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  smallChipText: {
    color: '#5E6875',
    fontSize: 11,
    fontWeight: '800',
  },
  subheading: {
    color: '#263B46',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 12,
  },
  errorLine: {
    color: RED,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    borderRadius: 8,
    backgroundColor: '#F3F5F8',
    borderWidth: 1,
    borderColor: '#E1E7EF',
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  optionChipActive: {
    backgroundColor: '#E1F3FF',
    borderColor: BLUE,
  },
  optionChipText: {
    color: '#657084',
    fontSize: 12,
    fontWeight: '800',
  },
  optionChipTextActive: {
    color: BLUE,
    fontWeight: '900',
  },
  fieldWrap: {
    marginTop: 10,
  },
  fieldLabel: {
    color: BLUE,
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D2DAE5',
    paddingHorizontal: 12,
    color: '#1F2933',
    fontSize: 14,
    fontWeight: '700',
    backgroundColor: COLORS.white,
  },
  historyRow: {
    minHeight: 60,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1F5',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#EEF8FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  historyText: {
    flex: 1,
    minWidth: 0,
  },
  historyTitle: {
    color: '#1F2933',
    fontSize: 13,
    fontWeight: '900',
  },
  historySub: {
    color: MUTED,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '900',
    marginLeft: 8,
    textTransform: 'capitalize',
  },
  emptyState: {
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: MUTED,
    fontSize: 13,
    fontWeight: '800',
    marginTop: 8,
  },
  statusMessage: {
    color: GREEN,
    fontSize: 13,
    fontWeight: '900',
    marginTop: 2,
    marginBottom: 12,
    textAlign: 'center',
  },
  statusError: {
    color: RED,
  },
  historyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 6,
  },
  historyActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#EEF8FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D4E8F8',
  },
});
