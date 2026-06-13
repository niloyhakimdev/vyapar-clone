import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import { DocumentRow, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type FilterTab = 'user' | 'type' | 'party';
type TxnFilter = 'Sale' | 'Credit Note' | 'Sale & Cr. Note';

const datePresets = ['Today', 'This Week', 'This Month', 'Last Month', 'Custom Range'];
const txnFilters: TxnFilter[] = ['Sale', 'Credit Note', 'Sale & Cr. Note'];

export default function SalesReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [sales, setSales] = useState<DocumentRow[]>([]);
  const [datePreset, setDatePreset] = useState('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('user');
  const [userFilter, setUserFilter] = useState('All Users');
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('Sale & Cr. Note');
  const [partyFilter, setPartyFilter] = useState('All parties');
  const [draftUser, setDraftUser] = useState(userFilter);
  const [draftTxn, setDraftTxn] = useState<TxnFilter>(txnFilter);
  const [draftParty, setDraftParty] = useState(partyFilter);
  const [partyQuery, setPartyQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      listDocuments(companyId, ['sale', 'sale_return']).then(setSales).catch(() => setSales([]));
    }, [companyId]),
  );

  const dateRange = useMemo(() => getDateRange(datePreset), [datePreset]);

  const parties = useMemo(() => {
    const names = Array.from(new Set(sales.map((sale) => sale.party_name || 'Cash Sale')));
    return ['All parties', ...names];
  }, [sales]);

  const partyOptions = useMemo(() => {
    const query = partyQuery.trim().toLowerCase();
    if (!query) return parties;
    return parties.filter((party) => party.toLowerCase().includes(query));
  }, [parties, partyQuery]);

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const date = new Date(sale.invoice_date);
      const typeMatches =
        txnFilter === 'Sale & Cr. Note' ||
        (txnFilter === 'Sale' && sale.type === 'sale') ||
        (txnFilter === 'Credit Note' && sale.type === 'sale_return');
      const partyMatches = partyFilter === 'All parties' || (sale.party_name || 'Cash Sale') === partyFilter;
      const dateMatches = Number.isNaN(date.getTime()) || (date >= dateRange.from && date <= dateRange.to);
      return typeMatches && partyMatches && dateMatches;
    });
  }, [dateRange, partyFilter, sales, txnFilter]);

  const totalSale = useMemo(() => filteredSales.reduce((sum, sale) => sum + sale.total, 0), [filteredSales]);
  const balanceDue = useMemo(() => filteredSales.reduce((sum, sale) => sum + sale.balance_due, 0), [filteredSales]);

  const openFilters = () => {
    setDraftUser(userFilter);
    setDraftTxn(txnFilter);
    setDraftParty(partyFilter);
    setPartyQuery('');
    setFilterTab('user');
    setFilterVisible(true);
  };

  const applyFilters = () => {
    setUserFilter(draftUser);
    setTxnFilter(draftTxn);
    setPartyFilter(draftParty);
    setFilterVisible(false);
  };

  const resetFilters = () => {
    setDraftUser('All Users');
    setDraftTxn('Sale & Cr. Note');
    setDraftParty('All parties');
    setPartyQuery('');
  };

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('sales_reports', type === 'PDF' ? 'pdf' : 'excel', {
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>Sale Report</Text>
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
          <FilterChip label={`URP User - ${userFilter}`} />
          <FilterChip label={`Txns Type - ${txnFilter}`} />
          {partyFilter !== 'All parties' ? <FilterChip label={`Party - ${partyFilter}`} /> : null}
        </ScrollView>
      </View>

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <SummaryCard label="No of Txns" value={String(filteredSales.length)} />
          <SummaryCard label="Total Sale" value={money(totalSale)} />
          <SummaryCard label="Balance Due" value={money(balanceDue)} green />
        </View>

        {filteredSales.map((sale) => (
          <TouchableOpacity key={sale.id} style={styles.reportCard} activeOpacity={0.84} onPress={() => navigation.navigate('SaleDetails', { saleId: sale.id })}>
            <View style={styles.reportTop}>
              <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{sale.party_name || 'Cash Sale'}</Text>
              <View style={styles.reportMeta}>
                <Text style={styles.saleNo} allowFontScaling={false}>{sale.type === 'sale_return' ? 'CREDIT NOTE' : 'SALE'} {sale.invoice_no}</Text>
                <Text style={styles.saleDate} allowFontScaling={false}>{formatShortDate(sale.invoice_date).toUpperCase()}</Text>
              </View>
            </View>
            <View style={styles.metricRow}>
              <Metric label="Amount" value={money(sale.total)} />
              <Metric label="Balance" value={money(sale.balance_due)} />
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

function SummaryCard({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, green && styles.greenValue]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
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
  current: string;
  onClose: () => void;
  onSelect: (preset: string) => void;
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

function money(amount: number) {
  return `৳ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getDateRange(preset: string) {
  const today = new Date();
  const start = new Date(today);
  const end = new Date(today);
  if (preset === 'Today') return normalizeRange(start, end);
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
  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
}

function normalizeRange(from: Date, to: Date) {
  return {
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0),
    to: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
  };
}

function formatDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: '2-digit' });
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
  greenValue: { color: '#10A875' },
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
  saleNo: { color: '#8A91A0', fontSize: 13, fontWeight: '900' },
  saleDate: { color: '#8A91A0', fontSize: 12, fontWeight: '900', marginTop: 12 },
  metricRow: { flexDirection: 'row', gap: 24, marginTop: 36 },
  metric: { flex: 1 },
  metricLabel: { color: '#8B91A0', fontSize: 13, fontWeight: '900' },
  metricValue: { color: '#727887', fontSize: 13, fontWeight: '900', marginTop: 11 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  filterSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, minHeight: 520, overflow: 'hidden' },
  sheetHeader: { height: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#E9EDF2' },
  sheetTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900' },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { height: 292, flexDirection: 'row' },
  sheetTabs: { width: 146, backgroundColor: '#F2F3F7' },
  filterTab: { minHeight: 72, paddingHorizontal: 20, justifyContent: 'center' },
  filterTabActive: { backgroundColor: COLORS.white },
  filterTabText: { color: '#858B99', fontSize: 15, fontWeight: '900', lineHeight: 20 },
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
