import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import { DocumentRow, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type FilterTab = 'user' | 'type' | 'party' | 'status';
type TxnFilter = 'Purchase' | 'Dr. Note / Purchase Return' | 'Purchase & Dr. Note';
type StatusFilter = 'All Status' | 'Paid' | 'Partial' | 'Unpaid' | 'Refunded' | 'Pending';
type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'This Year' | 'Custom Range';

type ReportTxn = {
  id: string;
  kind: 'purchase' | 'return';
  partyName: string;
  label: string;
  date: string;
  dateValue: Date;
  amount: number;
  balance: number;
  status: StatusFilter;
};

const datePresets: DatePreset[] = ['Today', 'This Week', 'This Month', 'Last Month', 'This Year', 'Custom Range'];
const txnFilters: TxnFilter[] = ['Purchase', 'Dr. Note / Purchase Return', 'Purchase & Dr. Note'];
const statusFilters: StatusFilter[] = ['All Status', 'Paid', 'Partial', 'Unpaid', 'Refunded', 'Pending'];

export default function PurchaseReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('user');
  const [userFilter, setUserFilter] = useState('All Users');
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('Purchase & Dr. Note');
  const [partyFilter, setPartyFilter] = useState('All Party');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All Status');
  const [draftUser, setDraftUser] = useState(userFilter);
  const [draftTxn, setDraftTxn] = useState<TxnFilter>(txnFilter);
  const [draftParty, setDraftParty] = useState(partyFilter);
  const [draftStatus, setDraftStatus] = useState<StatusFilter>(statusFilter);
  const [partyQuery, setPartyQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      listDocuments(companyId, ['purchase', 'purchase_return']).then(setDocuments).catch(() => setDocuments([]));
    }, [companyId]),
  );

  const dateRange = useMemo(() => getDateRange(datePreset), [datePreset]);

  const transactions = useMemo<ReportTxn[]>(() => {
    return documents.map((record) => {
      const isReturn = record.type === 'purchase_return';
      const paymentStatus = record.payment_status === 'paid' ? 'Paid' : record.payment_status === 'partial' ? 'Partial' : 'Unpaid';
      return {
        id: record.id,
        kind: isReturn ? 'return' as const : 'purchase' as const,
        partyName: record.party_name || 'Cash Purchase',
        label: isReturn ? record.invoice_no : 'PURCHASE',
        date: formatShortDate(record.invoice_date),
        dateValue: new Date(record.invoice_date),
        amount: record.total,
        balance: record.balance_due,
        status: isReturn && record.payment_status === 'paid' ? 'Refunded' as const : paymentStatus as StatusFilter,
      };
    });
  }, [documents]);

  const parties = useMemo(() => {
    const names = Array.from(new Set(transactions.map((txn) => txn.partyName)));
    return ['All Party', ...names];
  }, [transactions]);

  const partyOptions = useMemo(() => {
    const query = partyQuery.trim().toLowerCase();
    if (!query) return parties;
    return parties.filter((party) => party.toLowerCase().includes(query));
  }, [parties, partyQuery]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((txn) => {
      const dateMatches = Number.isNaN(txn.dateValue.getTime()) || (txn.dateValue >= dateRange.from && txn.dateValue <= dateRange.to);
      const typeMatches =
        txnFilter === 'Purchase & Dr. Note' ||
        (txnFilter === 'Purchase' && txn.kind === 'purchase') ||
        (txnFilter === 'Dr. Note / Purchase Return' && txn.kind === 'return');
      const partyMatches = partyFilter === 'All Party' || txn.partyName === partyFilter;
      const statusMatches = statusFilter === 'All Status' || txn.status === statusFilter;
      return dateMatches && typeMatches && partyMatches && statusMatches;
    });
  }, [dateRange, partyFilter, statusFilter, transactions, txnFilter]);

  const totalPurchase = useMemo(() => filteredTransactions.reduce((sum, txn) => sum + txn.amount, 0), [filteredTransactions]);
  const balanceDue = useMemo(() => filteredTransactions.reduce((sum, txn) => sum + txn.balance, 0), [filteredTransactions]);

  const openFilters = () => {
    setDraftUser(userFilter);
    setDraftTxn(txnFilter);
    setDraftParty(partyFilter);
    setDraftStatus(statusFilter);
    setPartyQuery('');
    setFilterTab('user');
    setFilterVisible(true);
  };

  const applyFilters = () => {
    setUserFilter(draftUser);
    setTxnFilter(draftTxn);
    setPartyFilter(draftParty);
    setStatusFilter(draftStatus);
    setFilterVisible(false);
  };

  const resetFilters = () => {
    setDraftUser('All Users');
    setDraftTxn('Purchase & Dr. Note');
    setDraftParty('All Party');
    setDraftStatus('All Status');
    setPartyQuery('');
  };

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('purchase_reports', type === 'PDF' ? 'pdf' : 'excel', {
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
    });
  };

  const openTransaction = (txn: ReportTxn) => {
    if (txn.kind === 'purchase') {
      navigation.navigate('PurchaseDetails', { purchaseId: txn.id });
      return;
    }
    navigation.navigate('PurchaseReturnDetail', { returnId: txn.id });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>Purchase Report</Text>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('PDF')}>
          <Text style={styles.exportText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.xlsButton} activeOpacity={0.75} onPress={() => exportReport('XLS')}>
          <Text style={styles.exportText} allowFontScaling={false}>xls</Text>
          <View style={styles.exportDot} />
        </TouchableOpacity>
      </View>

      <View style={styles.dateRow}>
        <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={() => setDateSheetVisible(true)}>
          <Text style={styles.dateText} allowFontScaling={false}>{datePreset}</Text>
          <Ionicons name="chevron-down" size={21} color="#087EA3" />
        </TouchableOpacity>
        <View style={styles.dateDivider} />
        <Ionicons name="calendar-outline" size={24} color="#087EA3" />
        <Text style={styles.dateRange} numberOfLines={1} allowFontScaling={false}>{formatDate(dateRange.from)} TO {formatDate(dateRange.to)}</Text>
      </View>

      <View style={styles.filterArea}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle} allowFontScaling={false}>Filters Applied:</Text>
          <TouchableOpacity style={styles.filterButton} activeOpacity={0.75} onPress={openFilters}>
            <Ionicons name="filter-outline" size={20} color="#087EA3" />
            <Text style={styles.filterButtonText} allowFontScaling={false}>Filters</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label={`Txns Type - ${txnFilter}`} />
          <FilterChip label={`Party - ${partyFilter}`} />
          <FilterChip label={`User - ${userFilter}`} />
          <FilterChip label={`Status - ${statusFilter}`} />
        </ScrollView>
      </View>

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <SummaryCard label="No of Txns" value={String(filteredTransactions.length)} />
          <SummaryCard label="Total Purchase" value={money(totalPurchase)} />
          <SummaryCard label="Balance Due" value={money(balanceDue)} danger />
        </View>

        {filteredTransactions.map((txn) => (
          <TouchableOpacity key={`${txn.kind}-${txn.id}`} style={styles.reportCard} activeOpacity={0.84} onPress={() => openTransaction(txn)}>
            <View style={styles.reportTop}>
              <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{txn.partyName}</Text>
              <View style={styles.reportMeta}>
                <Text style={styles.txnLabel} allowFontScaling={false}>{txn.label}</Text>
                <Text style={styles.txnDate} allowFontScaling={false}>{txn.date.toUpperCase()}</Text>
              </View>
            </View>
            <View style={styles.metricRow}>
              <Metric label="Amount" value={money(txn.amount)} />
              <Metric label="Balance" value={money(txn.balance)} />
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <DatePresetSheet
        visible={dateSheetVisible}
        current={datePreset}
        onClose={() => setDateSheetVisible(false)}
        onSelect={(preset) => {
          setDatePreset(preset);
          setDateSheetVisible(false);
        }}
      />

      <Modal visible={filterVisible} transparent animationType="fade" onRequestClose={() => setFilterVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setFilterVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.filterSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>Filters</Text>
                <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={() => setFilterVisible(false)}>
                  <Ionicons name="close" size={28} color="#8D93A3" />
                </TouchableOpacity>
              </View>

              <View style={styles.sheetBody}>
                <View style={styles.sheetTabs}>
                  <FilterTabButton label="By User" active={filterTab === 'user'} onPress={() => setFilterTab('user')} />
                  <FilterTabButton label="By Txns Type" active={filterTab === 'type'} onPress={() => setFilterTab('type')} />
                  <FilterTabButton label="By Party" active={filterTab === 'party'} onPress={() => setFilterTab('party')} />
                  <FilterTabButton label="By Payment Status" active={filterTab === 'status'} onPress={() => setFilterTab('status')} />
                </View>

                <View style={styles.optionPane}>
                  {filterTab === 'user' ? (
                    ['All Users', 'Admin'].map((option) => (
                      <RadioRow key={option} label={option} selected={draftUser === option} onPress={() => setDraftUser(option)} />
                    ))
                  ) : null}

                  {filterTab === 'type' ? (
                    txnFilters.map((option) => (
                      <RadioRow key={option} label={option} selected={draftTxn === option} onPress={() => setDraftTxn(option)} />
                    ))
                  ) : null}

                  {filterTab === 'party' ? (
                    <>
                      <View style={styles.searchBox}>
                        <Ionicons name="search-outline" size={19} color="#8D93A3" />
                        <TextInput
                          style={styles.searchInput}
                          value={partyQuery}
                          onChangeText={setPartyQuery}
                          placeholder="Search party"
                          placeholderTextColor="#9CA3AF"
                          allowFontScaling={false}
                        />
                      </View>
                      <ScrollView showsVerticalScrollIndicator={false}>
                        {partyOptions.map((option) => (
                          <RadioRow key={option} label={option} selected={draftParty === option} onPress={() => setDraftParty(option)} />
                        ))}
                      </ScrollView>
                    </>
                  ) : null}

                  {filterTab === 'status' ? (
                    statusFilters.map((option) => (
                      <RadioRow key={option} label={option} selected={draftStatus === option} onPress={() => setDraftStatus(option)} />
                    ))
                  ) : null}
                </View>
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.resetButton} activeOpacity={0.78} onPress={resetFilters}>
                  <Text style={styles.resetText} allowFontScaling={false}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.applyButton} activeOpacity={0.78} onPress={applyFilters}>
                  <Text style={styles.applyText} allowFontScaling={false}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

function FilterChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function SummaryCard({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, danger && styles.dangerValue]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.metricValue} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function FilterTabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.filterTab, active && styles.filterTabActive]} activeOpacity={0.75} onPress={onPress}>
      <Text style={[styles.filterTabText, active && styles.filterTabTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function RadioRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.radioRow} activeOpacity={0.75} onPress={onPress}>
      <Text style={styles.radioLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={28} color={selected ? '#0788D8' : '#7A8291'} />
    </TouchableOpacity>
  );
}

function DatePresetSheet({
  visible,
  current,
  onClose,
  onSelect,
}: {
  visible: boolean;
  current: DatePreset;
  onClose: () => void;
  onSelect: (preset: DatePreset) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.dateSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>Select Date Range</Text>
            {datePresets.map((preset) => (
              <RadioRow key={preset} label={preset} selected={current === preset} onPress={() => onSelect(preset)} />
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function getDateRange(preset: DatePreset) {
  const today = new Date();
  const start = new Date(today);
  const end = new Date(today);

  if (preset === 'Today') {
    return normalizeRange(start, end);
  }

  if (preset === 'This Week') {
    start.setDate(today.getDate() - today.getDay());
    end.setDate(start.getDate() + 6);
    return normalizeRange(start, end);
  }

  if (preset === 'Last Month') {
    start.setMonth(today.getMonth() - 1, 1);
    end.setMonth(today.getMonth(), 0);
    return normalizeRange(start, end);
  }

  if (preset === 'This Year') {
    start.setMonth(0, 1);
    end.setMonth(11, 31);
    return normalizeRange(start, end);
  }

  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
}

function normalizeRange(from: Date, to: Date) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0);
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999);
  return { from: start, to: end };
}

function formatDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function parseBusinessDate(value: string) {
  const monthMap: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };
  const parts = value.replace(/,/g, '').trim().split(/\s+/);
  const day = Number(parts[0]);
  const month = monthMap[(parts[1] || '').slice(0, 3).toLowerCase()];
  const rawYear = Number(parts[2]);
  if (!day || month === undefined || !rawYear) return null;
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  return new Date(year, month, day, 12, 0, 0, 0);
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: '2-digit' });
}

function money(amount: number) {
  return `৳ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 70,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900', marginLeft: 6 },
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  xlsButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  exportDot: { position: 'absolute', top: -4, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: '#F01842' },
  dateRow: {
    height: 52,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE2E8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  datePreset: { width: 190, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  dateText: { color: '#5A6170', fontSize: 13, fontWeight: '900' },
  dateDivider: { width: 1, height: 31, backgroundColor: '#DDE2E8', marginRight: 20 },
  dateRange: { flex: 1, color: '#384253', fontSize: 13, fontWeight: '800', marginLeft: 16 },
  filterArea: { backgroundColor: COLORS.white, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16 },
  filterTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterTitle: { color: '#273342', fontSize: 17, fontWeight: '900' },
  filterButton: {
    height: 42,
    minWidth: 128,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E0E5EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  filterButtonText: { color: '#7D8492', fontSize: 14, fontWeight: '900' },
  chipRow: { gap: 14, paddingTop: 18 },
  chip: { maxWidth: 300, height: 38, borderRadius: 19, backgroundColor: '#F2F3F5', paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  screenBlue: { flex: 1, backgroundColor: '#DFF1FF' },
  content: { padding: 16, paddingBottom: 28 },
  summaryRow: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  summaryCard: {
    flex: 1,
    minHeight: 114,
    borderRadius: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 18,
    justifyContent: 'space-between',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  summaryLabel: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  summaryValue: { color: '#2D3340', fontSize: 16, fontWeight: '900' },
  dangerValue: { color: '#E35D7A' },
  reportCard: {
    minHeight: 198,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  reportTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  partyName: { flex: 1, color: '#273342', fontSize: 17, fontWeight: '900' },
  reportMeta: { alignItems: 'flex-end' },
  txnLabel: { color: '#8A91A0', fontSize: 13, fontWeight: '900' },
  txnDate: { color: '#8A91A0', fontSize: 12, fontWeight: '900', marginTop: 12 },
  metricRow: { flexDirection: 'row', gap: 24, marginTop: 36 },
  metric: { flex: 1 },
  metricLabel: { color: '#8B91A0', fontSize: 13, fontWeight: '900' },
  metricValue: { color: '#727887', fontSize: 13, fontWeight: '900', marginTop: 11 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  filterSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, minHeight: 560, overflow: 'hidden' },
  sheetHeader: { height: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#E9EDF2' },
  sheetTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900' },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { height: 334, flexDirection: 'row' },
  sheetTabs: { width: 160, backgroundColor: '#F2F3F7' },
  filterTab: { minHeight: 72, paddingHorizontal: 20, justifyContent: 'center' },
  filterTabActive: { backgroundColor: COLORS.white },
  filterTabText: { color: '#858B99', fontSize: 14, fontWeight: '900', lineHeight: 20 },
  filterTabTextActive: { color: '#273342' },
  optionPane: { flex: 1, backgroundColor: COLORS.white, paddingHorizontal: 22, paddingTop: 18 },
  radioRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  radioLabel: { flex: 1, color: '#4D5361', fontSize: 15, fontWeight: '900' },
  searchBox: { height: 46, borderRadius: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E4E9EF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 8 },
  searchInput: { flex: 1, color: '#273342', fontSize: 13, fontWeight: '800', paddingHorizontal: 8 },
  sheetActions: { height: 118, flexDirection: 'row', alignItems: 'center', gap: 28, paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: '#E9EDF2' },
  resetButton: { flex: 1, height: 58, borderRadius: 29, backgroundColor: '#F0F1F6', alignItems: 'center', justifyContent: 'center' },
  applyButton: { flex: 1, height: 58, borderRadius: 29, backgroundColor: '#EF1744', alignItems: 'center', justifyContent: 'center' },
  resetText: { color: '#858B99', fontSize: 15, fontWeight: '900' },
  applyText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  dateSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18 },
});
