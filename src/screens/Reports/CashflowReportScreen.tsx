import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import { CashTransactionRow, listCashTransactions } from '../../services/CashBankService';
import { useAuthStore } from '../../store/useAuthStore';

type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'Custom Range';
type TransactionType = 'All' | 'Sale' | 'Payment-in' | 'Payment-out' | 'Purchase' | 'Expense' | 'Adjustment';
type CashAccount = 'All Accounts' | 'Cash In-Hand' | 'Bank' | 'Mobile Banking';
type ZeroValueMode = 'Show' | 'Hide';
type OpeningClosingMode = 'Considered' | 'Ignored';
type FlowDirection = 'in' | 'out';
type ActiveTab = 'Money In' | 'Money Out';

type CashflowTransaction = {
  id: string;
  partyName: string;
  dateLabel: string;
  dateValue: Date;
  transactionType: Exclude<TransactionType, 'All'>;
  cashAccount: Exclude<CashAccount, 'All Accounts'>;
  direction: FlowDirection;
  amount: number;
};

type FilterSection = {
  title: string;
  options: string[];
  value: string;
  onSelect: (value: string) => void;
};

const BLUE = '#087EA3';
const SCREEN_BLUE = '#DFF1FF';
const GREEN = '#0BAF78';
const RED = '#E35D7A';
const datePresets: DatePreset[] = ['Today', 'This Week', 'This Month', 'Last Month', 'Custom Range'];
const transactionTypes: TransactionType[] = ['All', 'Sale', 'Payment-in', 'Payment-out', 'Purchase', 'Expense', 'Adjustment'];
const cashAccounts: CashAccount[] = ['All Accounts', 'Cash In-Hand', 'Bank', 'Mobile Banking'];
const zeroValueModes: ZeroValueMode[] = ['Show', 'Hide'];
const openingClosingModes: OpeningClosingMode[] = ['Considered', 'Ignored'];
const openingCashBase = 0;

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function CashflowReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [transactions, setTransactions] = useState<CashflowTransaction[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [transactionType, setTransactionType] = useState<TransactionType>('All');
  const [cashAccount, setCashAccount] = useState<CashAccount>('All Accounts');
  const [zeroValueMode, setZeroValueMode] = useState<ZeroValueMode>('Show');
  const [openingClosingMode, setOpeningClosingMode] = useState<OpeningClosingMode>('Considered');
  const [activeTab, setActiveTab] = useState<ActiveTab>('Money In');

  const dateRange = useMemo(() => getDateRange(datePreset), [datePreset]);
  const dateLabel = useMemo(() => `${formatDate(dateRange.from)} TO ${formatDate(dateRange.to)}`, [dateRange]);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      listCashTransactions(companyId, {
        startDate: dateRange.from.toISOString(),
        endDate: dateRange.to.toISOString(),
      })
        .then((rows) => setTransactions(rows.map(mapCashTransaction)))
        .catch(() => setTransactions([]));
    }, [companyId, dateRange]),
  );

  const filteredTransactions = useMemo(() => {
    return transactions.filter((transaction) => {
      const dateMatches = isWithinRange(transaction.dateValue, dateRange.from, dateRange.to);
      const typeMatches = transactionType === 'All' || transaction.transactionType === transactionType;
      const accountMatches = cashAccount === 'All Accounts' || transaction.cashAccount === cashAccount;
      const zeroMatches = zeroValueMode === 'Show' || transaction.amount !== 0;
      return dateMatches && typeMatches && accountMatches && zeroMatches;
    });
  }, [cashAccount, dateRange, transactionType, transactions, zeroValueMode]);

  const moneyInTransactions = filteredTransactions.filter((transaction) => transaction.direction === 'in');
  const moneyOutTransactions = filteredTransactions.filter((transaction) => transaction.direction === 'out');
  const totalMoneyIn = moneyInTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const totalMoneyOut = moneyOutTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const openingCash = openingClosingMode === 'Considered' ? openingCashBase : 0;
  const closingCash = openingCash + totalMoneyIn - totalMoneyOut;
  const visibleTransactions = activeTab === 'Money In' ? moneyInTransactions : moneyOutTransactions;

  const filterSections: FilterSection[] = [
    {
      title: 'Transaction Type',
      options: transactionTypes,
      value: transactionType,
      onSelect: (value) => setTransactionType(value as TransactionType),
    },
    {
      title: 'Cash Account',
      options: cashAccounts,
      value: cashAccount,
      onSelect: (value) => setCashAccount(value as CashAccount),
    },
    {
      title: '0 Value Txns',
      options: zeroValueModes,
      value: zeroValueMode,
      onSelect: (value) => setZeroValueMode(value as ZeroValueMode),
    },
    {
      title: 'Opening/Closing Cash',
      options: openingClosingModes,
      value: openingClosingMode,
      onSelect: (value) => setOpeningClosingMode(value as OpeningClosingMode),
    },
  ];

  const chips = [
    `Txn Type - ${transactionType}`,
    `Cash Account - ${cashAccount}`,
    `0 Value Txns - ${zeroValueMode}`,
    `Opening/Closing Cash - ${openingClosingMode}`,
  ];

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('cashflow_reports', type === 'PDF' ? 'pdf' : 'excel', {
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.blueHeader}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={26} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.blueHeaderTitle} numberOfLines={1} allowFontScaling={false}>Cashflow Report</Text>
        <TouchableOpacity style={styles.searchButton} activeOpacity={0.75} onPress={() => setFilterVisible(true)}>
          <Ionicons name="search-outline" size={25} color={COLORS.white} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('PDF')}>
          <Text style={styles.exportTextWhite} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.xlsButton} activeOpacity={0.75} onPress={() => exportReport('XLS')}>
          <Text style={styles.exportTextWhite} allowFontScaling={false}>xls</Text>
          <View style={styles.exportDot} />
        </TouchableOpacity>
      </View>

      <View style={styles.dateRow}>
        <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={() => setDateSheetVisible(true)}>
          <Text style={styles.dateText} numberOfLines={1} allowFontScaling={false}>{datePreset}</Text>
          <Ionicons name="chevron-down" size={20} color={BLUE} />
        </TouchableOpacity>
        <View style={styles.dateDivider} />
        <Ionicons name="calendar-outline" size={24} color={BLUE} />
        <Text style={styles.dateRange} numberOfLines={1} allowFontScaling={false}>{dateLabel}</Text>
      </View>

      <View style={styles.filterArea}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle} allowFontScaling={false}>Filters Applied:</Text>
          <TouchableOpacity style={styles.filterButton} activeOpacity={0.75} onPress={() => setFilterVisible(true)}>
            <Ionicons name="filter-outline" size={20} color={BLUE} />
            <Text style={styles.filterButtonText} allowFontScaling={false}>Filters</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {chips.map((chip) => (
            <FilterChip key={chip} label={chip} />
          ))}
        </ScrollView>
      </View>

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.formulaText} allowFontScaling={false}>Closing Cash = Opening Cash + Money In - Money Out</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.summaryScrollContent}>
          <View style={styles.formulaCard}>
            <FormulaMetric label="Closing Cash" value={money(closingCash)} tone={closingCash >= 0 ? 'green' : 'red'} />
            <FormulaSymbol value="=" />
            <FormulaMetric label="Opening Cash" value={money(openingCash)} tone="neutral" />
            <FormulaSymbol value="+" />
            <FormulaMetric label="Money In" value={money(totalMoneyIn)} tone="green" />
            <FormulaSymbol value="-" />
            <FormulaMetric label="Money Out" value={money(totalMoneyOut)} tone="red" />
          </View>
        </ScrollView>

        <View style={styles.transactionCard}>
          <View style={styles.tabRow}>
            <TabButton label="Money In" active={activeTab === 'Money In'} onPress={() => setActiveTab('Money In')} />
            <TabButton label="Money Out" active={activeTab === 'Money Out'} onPress={() => setActiveTab('Money Out')} />
          </View>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeadText, styles.nameColumn]} allowFontScaling={false}>Name & Date</Text>
            <Text style={[styles.tableHeadText, styles.typeColumn]} allowFontScaling={false}>Txn Type</Text>
            <Text style={[styles.tableHeadText, styles.amountColumn]} allowFontScaling={false}>{activeTab}</Text>
          </View>
          {visibleTransactions.length ? (
            <ScrollView style={styles.transactionScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {visibleTransactions.map((transaction) => (
                <TouchableOpacity
                  key={transaction.id}
                  style={styles.transactionRow}
                  activeOpacity={0.78}
                  onPress={() => Alert.alert('Cashflow entry', `${transaction.partyName}\n${transaction.transactionType}\n${transaction.dateLabel}`)}
                >
                  <View style={styles.nameColumn}>
                    <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{transaction.partyName}</Text>
                    <Text style={styles.transactionDate} allowFontScaling={false}>{transaction.dateLabel}</Text>
                  </View>
                  <Text style={[styles.transactionType, styles.typeColumn]} numberOfLines={1} allowFontScaling={false}>
                    {transaction.transactionType}
                  </Text>
                  <Text
                    style={[
                      styles.transactionAmount,
                      styles.amountColumn,
                      transaction.direction === 'in' ? styles.greenText : styles.redText,
                    ]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {transaction.direction === 'in' ? money(transaction.amount) : `- ${money(transaction.amount)}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle} allowFontScaling={false}>No transactions found</Text>
              <Text style={styles.emptySubtitle} allowFontScaling={false}>Change filters to view cashflow transactions.</Text>
            </View>
          )}
        </View>

        <View style={styles.bottomSummary}>
          <Text style={styles.summaryHeading} allowFontScaling={false}>Summary</Text>
          <SummaryLine label="Total Money In" value={`+ ${money(totalMoneyIn)}`} tone="green" />
          <SummaryLine label="Total Money Out" value={`- ${money(totalMoneyOut)}`} tone="red" highlight />
        </View>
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
      <FilterSheet visible={filterVisible} sections={filterSections} onClose={() => setFilterVisible(false)} />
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

function FormulaMetric({ label, value, tone }: { label: string; value: string; tone: 'green' | 'red' | 'neutral' }) {
  return (
    <View style={styles.formulaMetric}>
      <Text style={styles.formulaLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Text
        style={[styles.formulaValue, tone === 'green' && styles.greenText, tone === 'red' && styles.redText]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {value}
      </Text>
    </View>
  );
}

function FormulaSymbol({ value }: { value: string }) {
  return <Text style={styles.formulaSymbol} allowFontScaling={false}>{value}</Text>;
}

function TabButton({ label, active, onPress }: { label: ActiveTab; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.tabButton, active && styles.tabButtonActive]} activeOpacity={0.8} onPress={onPress}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function SummaryLine({
  label,
  value,
  tone,
  highlight,
}: {
  label: string;
  value: string;
  tone: 'green' | 'red';
  highlight?: boolean;
}) {
  return (
    <View style={[styles.summaryLine, highlight && styles.summaryLineHighlight]}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, tone === 'green' ? styles.greenText : styles.redText]} allowFontScaling={false}>{value}</Text>
    </View>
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
          <View style={styles.optionSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>Select Date Range</Text>
            {datePresets.map((preset) => (
              <TouchableOpacity key={preset} style={styles.radioRow} activeOpacity={0.75} onPress={() => onSelect(preset)}>
                <Text style={styles.radioLabel} allowFontScaling={false}>{preset}</Text>
                <Ionicons name={current === preset ? 'radio-button-on' : 'radio-button-off'} size={28} color={current === preset ? BLUE : '#7A8291'} />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function FilterSheet({ visible, sections, onClose }: { visible: boolean; sections: FilterSection[]; onClose: () => void }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeSection = sections[activeIndex] || sections[0];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.filterSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Filters</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={28} color="#8D93A3" />
              </TouchableOpacity>
            </View>
            <View style={styles.filterBody}>
              <View style={styles.sheetTabs}>
                {sections.map((section, index) => (
                  <TouchableOpacity
                    key={section.title}
                    style={[styles.filterTab, activeIndex === index && styles.filterTabActive]}
                    activeOpacity={0.75}
                    onPress={() => setActiveIndex(index)}
                  >
                    <Text style={[styles.filterTabText, activeIndex === index && styles.filterTabTextActive]} numberOfLines={2} allowFontScaling={false}>
                      {section.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <ScrollView style={styles.optionPane} showsVerticalScrollIndicator={false}>
                {activeSection?.options.map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={styles.radioRow}
                    activeOpacity={0.75}
                    onPress={() => activeSection.onSelect(option)}
                  >
                    <Text style={styles.radioLabel} numberOfLines={1} allowFontScaling={false}>{option}</Text>
                    <Ionicons name={activeSection.value === option ? 'radio-button-on' : 'radio-button-off'} size={28} color={activeSection.value === option ? BLUE : '#7A8291'} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.applyButton} activeOpacity={0.78} onPress={onClose}>
                <Text style={styles.applyText} allowFontScaling={false}>Apply</Text>
              </TouchableOpacity>
            </View>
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

  if (preset === 'Today') return normalizeRange(today, today);
  if (preset === 'This Week') {
    start.setDate(today.getDate() - today.getDay());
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
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate()),
    to: new Date(to.getFullYear(), to.getMonth(), to.getDate()),
  };
}

function isWithinRange(date: Date, from: Date, to: Date) {
  const current = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return current >= from.getTime() && current <= to.getTime();
}

function formatDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function mapCashTransaction(row: CashTransactionRow): CashflowTransaction {
  const date = new Date(row.transaction_date);
  const accountName = row.account_name || 'Cash In-Hand';
  return {
    id: row.id,
    partyName: row.reference_no || row.notes || accountName,
    dateLabel: formatShortDate(row.transaction_date).toUpperCase(),
    dateValue: Number.isNaN(date.getTime()) ? new Date() : date,
    transactionType: transactionTypeFor(row),
    cashAccount: accountLabelFor(accountName, row.method),
    direction: row.direction,
    amount: Number(row.amount || 0),
  };
}

function transactionTypeFor(row: CashTransactionRow): Exclude<TransactionType, 'All'> {
  if (row.expense_id) return 'Expense';
  if (row.payment_id && row.direction === 'in') return 'Payment-in';
  if (row.payment_id && row.direction === 'out') return 'Payment-out';
  if (row.invoice_id && row.direction === 'in') return 'Sale';
  if (row.invoice_id && row.direction === 'out') return 'Purchase';
  return 'Adjustment';
}

function accountLabelFor(accountName: string, method: string): Exclude<CashAccount, 'All Accounts'> {
  const value = `${accountName} ${method}`.toLowerCase();
  if (value.includes('bank')) return 'Bank';
  if (value.includes('mobile')) return 'Mobile Banking';
  return 'Cash In-Hand';
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: '2-digit' });
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  blueHeader: {
    height: 70,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  blueHeaderTitle: { flex: 1, color: COLORS.white, fontSize: 21, fontWeight: '900', marginLeft: 6, marginRight: 8 },
  searchButton: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  xlsButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportTextWhite: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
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
  datePreset: { width: 132, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 14 },
  dateText: { color: '#5A6170', fontSize: 13, fontWeight: '900' },
  dateDivider: { width: 1, height: 31, backgroundColor: '#DDE2E8', marginRight: 18 },
  dateRange: { flex: 1, color: '#384253', fontSize: 13, fontWeight: '800', marginLeft: 14 },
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
  screenBlue: { flex: 1, backgroundColor: SCREEN_BLUE },
  content: { padding: 16, paddingBottom: 28 },
  formulaText: { color: '#516171', fontSize: 13, fontWeight: '900', marginBottom: 10 },
  summaryScrollContent: { paddingRight: 6 },
  formulaCard: {
    minWidth: 700,
    minHeight: 112,
    borderRadius: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  formulaMetric: { width: 130 },
  formulaLabel: { color: '#767D8C', fontSize: 13, fontWeight: '900', marginBottom: 14 },
  formulaValue: { color: '#2D3340', fontSize: 17, fontWeight: '900' },
  formulaSymbol: { color: '#767D8C', fontSize: 18, fontWeight: '900', marginHorizontal: 14, marginTop: 28 },
  greenText: { color: GREEN },
  redText: { color: RED },
  transactionCard: {
    borderRadius: 12,
    backgroundColor: COLORS.white,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  tabRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#EEF0F4' },
  tabButton: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabButtonActive: { borderBottomColor: '#D72752' },
  tabText: { color: '#9298A8', fontSize: 17, fontWeight: '900' },
  tabTextActive: { color: '#D72752' },
  tableHeader: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22 },
  tableHeadText: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  nameColumn: { flex: 1.18, minWidth: 0 },
  typeColumn: { flex: 0.86, textAlign: 'center' },
  amountColumn: { flex: 0.86, textAlign: 'right' },
  transactionScroll: { maxHeight: 462 },
  transactionRow: {
    minHeight: 82,
    borderTopWidth: 1,
    borderTopColor: '#EEF0F4',
    paddingHorizontal: 22,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  partyName: { color: '#333948', fontSize: 16, fontWeight: '900', marginBottom: 12 },
  transactionDate: { color: '#8B93A0', fontSize: 12, fontWeight: '800' },
  transactionType: { color: '#737B88', fontSize: 13, fontWeight: '900' },
  transactionAmount: { fontSize: 13, fontWeight: '900' },
  emptyState: { minHeight: 260, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  emptyTitle: { color: '#3E4652', fontSize: 16, fontWeight: '900' },
  emptySubtitle: { color: '#8B93A0', fontSize: 12, fontWeight: '800', marginTop: 8, textAlign: 'center' },
  bottomSummary: { backgroundColor: COLORS.white, marginTop: 18, padding: 18, borderRadius: 6 },
  summaryHeading: { color: '#29465F', fontSize: 18, fontWeight: '900', marginBottom: 14 },
  summaryLine: {
    minHeight: 54,
    borderTopWidth: 1,
    borderTopColor: '#DDE2E8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  summaryLineHighlight: { backgroundColor: '#F6F6F7' },
  summaryLabel: { flex: 1, color: '#29465F', fontSize: 15, fontWeight: '900', marginRight: 10 },
  summaryValue: { color: '#29465F', fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'flex-end' },
  optionSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 28,
  },
  sheetTitle: { color: '#273342', fontSize: 18, fontWeight: '900' },
  radioRow: {
    minHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF0F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  radioLabel: { flex: 1, color: '#424B59', fontSize: 14, fontWeight: '800' },
  filterSheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHeader: {
    minHeight: 62,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF0F4',
  },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  filterBody: { minHeight: 320, flexDirection: 'row' },
  sheetTabs: { width: 142, backgroundColor: '#F6F7F9', paddingVertical: 10 },
  filterTab: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 12, borderLeftWidth: 3, borderLeftColor: 'transparent' },
  filterTabActive: { backgroundColor: COLORS.white, borderLeftColor: BLUE },
  filterTabText: { color: '#6D7582', fontSize: 12, fontWeight: '900', lineHeight: 16 },
  filterTabTextActive: { color: BLUE },
  optionPane: { flex: 1, paddingHorizontal: 18, paddingTop: 8 },
  sheetActions: {
    borderTopWidth: 1,
    borderTopColor: '#EEF0F4',
    padding: 16,
    backgroundColor: COLORS.white,
  },
  applyButton: { height: 48, borderRadius: 8, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  applyText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
});
