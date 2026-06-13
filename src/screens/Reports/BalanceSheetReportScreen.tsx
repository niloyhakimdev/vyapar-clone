import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import { CashAccountRow, ChequeRow, listCashAccounts, listCheques } from '../../services/CashBankService';
import { DocumentRow, listDocuments } from '../../services/DocumentService';
import { getBalanceSheet } from '../../services/ReportService';
import { useAuthStore } from '../../store/useAuthStore';

type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'This Year' | 'Custom Range';
type SheetTab = 'liabilities' | 'assets';
type AmountTone = 'positive' | 'negative' | 'neutral';

type SheetRow = {
  id: string;
  label: string;
  value: number;
  tone?: AmountTone;
  children?: SheetRow[];
};

type SheetSection = {
  id: string;
  rows: SheetRow[];
};

const datePresets: DatePreset[] = ['Today', 'This Week', 'This Month', 'Last Month', 'This Year', 'Custom Range'];
const monthLookup: Record<string, number> = {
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

const formatDate = (date: Date) =>
  `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;

const getPresetRange = (preset: DatePreset) => {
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
  if (preset === 'This Year') {
    start.setMonth(0, 1);
    end.setMonth(11, 31);
    return normalizeRange(start, end);
  }
  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
};

const parseBusinessDate = (value: string) => {
  const match = value.replace(',', '').match(/(\d{1,2})\s+([a-zA-Z]+)\s+(\d{2,4})/);
  if (!match) return undefined;
  const day = Number(match[1]);
  const month = monthLookup[match[2].slice(0, 3).toLowerCase()];
  const rawYear = Number(match[3]);
  if (!day || month === undefined || !rawYear) return undefined;
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  return new Date(year, month, day);
};

const isWithinRange = (value: string, from: Date, to: Date) => {
  const date = parseBusinessDate(value);
  if (!date) return true;
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return day >= from.getTime() && day <= to.getTime();
};

const isWithinIsoRange = (value: string, from: Date, to: Date) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return true;
  return parsed >= from && parsed <= to;
};

const normalizeRange = (from: Date, to: Date) => ({
  from: new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0),
  to: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
});
const money = (amount: number) =>
  `৳ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const formatMoney = (amount: number) => `${amount < 0 ? '- ' : ''}${money(Math.abs(amount))}`;
const zeroRows = (labels: string[]): SheetRow[] => labels.map((label) => ({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, value: 0 }));

export default function BalanceSheetReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [accounts, setAccounts] = useState<CashAccountRow[]>([]);
  const [cheques, setCheques] = useState<ChequeRow[]>([]);
  const [summary, setSummary] = useState({ assets: 0, liabilities: 0, equity: 0, cash: 0, stock: 0, receivable: 0, payable: 0 });
  const [activeTab, setActiveTab] = useState<SheetTab>('liabilities');
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({
    'reserves-surplus': true,
    'equity-capital': true,
    'sundry-creditors': true,
    'other-current-liabilities': true,
    receivables: true,
    'bank-accounts': true,
  });
  const [refreshTick, setRefreshTick] = useState(0);

  const dateRange = useMemo(() => getPresetRange(datePreset), [datePreset]);
  const dateRangeLabel = useMemo(() => `${formatDate(dateRange.from)} TO ${formatDate(dateRange.to)}`, [dateRange]);

  useFocusEffect(
    useCallback(() => {
      setRefreshTick((value) => value + 1);
      if (!companyId) return;
      Promise.all([
        listDocuments(companyId, ['sale', 'purchase', 'purchase_return', 'purchase_order']),
        listCashAccounts(companyId),
        listCheques(companyId),
        getBalanceSheet(companyId),
      ])
        .then(([invoiceRows, accountRows, chequeRows, balance]) => {
          setDocuments(invoiceRows);
          setAccounts(accountRows);
          setCheques(chequeRows);
          setSummary(balance);
        })
        .catch(() => {
          setDocuments([]);
          setAccounts([]);
          setCheques([]);
          setSummary({ assets: 0, liabilities: 0, equity: 0, cash: 0, stock: 0, receivable: 0, payable: 0 });
        });
    }, [companyId]),
  );

  const report = useMemo(() => {
    const sales = documents.filter((sale) => sale.type === 'sale' && isWithinIsoRange(sale.invoice_date, dateRange.from, dateRange.to));
    const purchases = documents.filter((purchase) => purchase.type === 'purchase' && isWithinIsoRange(purchase.invoice_date, dateRange.from, dateRange.to));
    const purchaseReturns = documents.filter((item) => item.type === 'purchase_return' && isWithinIsoRange(item.invoice_date, dateRange.from, dateRange.to));
    const purchaseOrders = documents.filter((order) => order.type === 'purchase_order' && isWithinIsoRange(order.invoice_date, dateRange.from, dateRange.to));
    const expenseItems: Array<{ categoryId: string; amount: number }> = [];
    const categoryTypeById = new Map<string, string>();
    const banks = accounts.filter((account) => account.type === 'bank');
    const loans = accounts.filter((account) => account.type === 'loan');
    const cashBalance = accounts.filter((account) => account.type === 'cash').reduce((sum, account) => sum + Number(account.current_balance ?? 0), 0);

    const saleTotal = sales.reduce((sum, sale) => sum + sale.total, 0);
    const receivables = sales.reduce((sum, sale) => sum + sale.balance_due, 0) || summary.receivable;
    const purchaseTotal = purchases.reduce((sum, purchase) => sum + purchase.total, 0);
    const purchaseReturnTotal = purchaseReturns.reduce((sum, item) => sum + item.total, 0);
    const sundryCreditors = purchases.reduce((sum, purchase) => sum + purchase.balance_due, 0) || summary.payable;
    const advancePayments = purchaseOrders.reduce((sum, order) => sum + order.paid_amount, 0);
    const directExpenses = expenseItems
      .filter((item) => categoryTypeById.get(item.categoryId) === 'direct')
      .reduce((sum, item) => sum + item.amount, 0);
    const indirectExpenses = expenseItems
      .filter((item) => categoryTypeById.get(item.categoryId) === 'indirect')
      .reduce((sum, item) => sum + item.amount, 0);
    const closingStockValue = summary.stock;

    const grossProfit = saleTotal + purchaseReturnTotal + closingStockValue - purchaseTotal - directExpenses;
    const netProfit = grossProfit - indirectExpenses;
    const bankTotal = banks.reduce((sum, bank) => sum + bank.current_balance, 0);
    const cashAsset = Math.max(cashBalance, 0);
    const cashShortfall = Math.max(-cashBalance, 0);
    const incomingCheques = cheques.filter((cheque) => cheque.direction === 'in' && cheque.status !== 'bounced' && cheque.status !== 'cancelled');
    const outgoingCheques = cheques.filter((cheque) => cheque.direction === 'out' && cheque.status !== 'bounced' && cheque.status !== 'cancelled');
    const incomingChequeTotal = incomingCheques.reduce((sum, cheque) => sum + cheque.amount, 0);
    const outgoingChequeTotal = outgoingCheques.reduce((sum, cheque) => sum + cheque.amount, 0);
    const loanTotal = loans.reduce((sum, loan) => sum + loan.current_balance, 0);

    const baseAssets = closingStockValue + receivables + advancePayments + bankTotal + cashAsset + incomingChequeTotal;
    const baseLiabilities = Math.max(netProfit, 0) + loanTotal + sundryCreditors + cashShortfall + outgoingChequeTotal;
    const equityCapital = Math.max(baseAssets - baseLiabilities, 0);
    const balancingAsset = Math.max(baseLiabilities - baseAssets, 0);
    const totalAssets = baseAssets + balancingAsset;
    const totalLiabilities = baseLiabilities + equityCapital;

    const liabilitySections: SheetSection[] = [
      {
        id: 'owners-equity',
        rows: [
          { id: 'owners-equity-row', label: "Owner's Equity", value: 0 },
          {
            id: 'reserves-surplus',
            label: 'Reserves & Surplus',
            value: Math.max(netProfit, 0),
            tone: 'positive',
            children: [{ id: 'current-period-profit', label: 'Current Period Profit', value: Math.max(netProfit, 0), tone: 'positive' }],
          },
          {
            id: 'equity-capital',
            label: 'Equity / Capital',
            value: equityCapital,
            children: [{ id: 'balancing-capital', label: 'Balancing Capital', value: equityCapital }],
          },
        ],
      },
      {
        id: 'long-term-liabilities',
        rows: [
          {
            id: 'loan-accounts',
            label: 'Loan Accounts',
            value: loanTotal,
            children: loans.map((loan) => ({ id: loan.id, label: loan.name, value: loan.current_balance })),
          },
          { id: 'long-term-liabilities-row', label: 'Long Term Liabilities', value: 0 },
        ],
      },
      {
        id: 'current-liabilities',
        rows: [
          {
            id: 'sundry-creditors',
            label: 'Sundry Creditors',
            value: sundryCreditors,
            children: purchases
              .filter((purchase) => purchase.balance_due > 0)
              .map((purchase) => ({ id: purchase.id, label: purchase.party_name || 'Cash Purchase', value: purchase.balance_due, tone: 'negative' })),
          },
          { id: 'outward-duties-taxes', label: 'Outward Duties & Taxes', value: 0 },
          {
            id: 'other-current-liabilities',
            label: 'Other Current Liabilities',
            value: cashShortfall + outgoingChequeTotal,
            children: [
              ...(cashShortfall ? [{ id: 'cash-shortfall', label: 'Cash Shortfall', value: cashShortfall, tone: 'negative' as AmountTone }] : []),
              ...outgoingCheques.map((cheque) => ({ id: cheque.id, label: `Cheque - ${cheque.cheque_no}`, value: cheque.amount, tone: 'negative' as AmountTone })),
            ],
          },
        ],
      },
      {
        id: 'other-liabilities',
        rows: [
          { id: 'tax-payables', label: 'Tax Payables', value: 0 },
          { id: 'tds-tcs-payables', label: 'TDS / TCS Payables', value: 0 },
          { id: 'misc-liabilities', label: 'Misc Liabilities', value: 0 },
        ],
      },
    ];

    const assetSections: SheetSection[] = [
      {
        id: 'fixed-assets',
        rows: [
          { id: 'fixed-assets-row', label: 'Fixed Assets', value: 0, children: zeroRows(['Furniture', 'Equipment', 'Machinery']) },
          { id: 'furniture', label: 'Furniture', value: 0 },
          { id: 'equipment', label: 'Equipment', value: 0 },
          { id: 'machinery', label: 'Machinery', value: 0 },
        ],
      },
      {
        id: 'current-assets',
        rows: [
          {
            id: 'inventory-stock',
            label: 'Inventory / Stock',
            value: 0,
            children: [{ id: 'closing-stock-child', label: 'Closing Stock', value: closingStockValue, tone: 'positive' }],
          },
          { id: 'closing-stock', label: 'Closing Stock', value: closingStockValue, tone: 'positive' },
          {
            id: 'receivables',
            label: 'Receivables',
            value: receivables,
            tone: 'positive',
            children: sales
              .filter((sale) => sale.balance_due > 0)
              .map((sale) => ({ id: sale.id, label: sale.party_name || 'Cash Sale', value: sale.balance_due, tone: 'positive' as AmountTone })),
          },
          {
            id: 'advance-payments',
            label: 'Advance Payments',
            value: advancePayments,
            children: purchaseOrders.map((order) => ({ id: order.id, label: order.party_name || 'Cash Purchase', value: order.paid_amount })),
          },
        ],
      },
      {
        id: 'bank-cash',
        rows: [
          { id: 'cash-in-hand', label: 'Cash In Hand', value: cashAsset },
          {
            id: 'bank-accounts',
            label: 'Bank Accounts',
            value: bankTotal,
            tone: 'positive',
            children: banks.map((bank) => ({ id: bank.id, label: bank.name, value: bank.current_balance, tone: 'positive' as AmountTone })),
          },
          {
            id: 'cheques',
            label: 'Cheques',
            value: incomingChequeTotal,
            children: incomingCheques.map((cheque) => ({ id: cheque.id, label: `${cheque.cheque_no} - ${cheque.bank_name || 'Cheque'}`, value: cheque.amount })),
          },
        ],
      },
      {
        id: 'other-assets',
        rows: [
          { id: 'tax-receivable', label: 'Tax Receivable', value: 0 },
          { id: 'deposits', label: 'Deposits', value: 0 },
          { id: 'loans-given', label: 'Loans Given', value: 0 },
          { id: 'other-assets-row', label: 'Other Assets', value: balancingAsset },
        ],
      },
    ];

    return { totalAssets, totalLiabilities, liabilitySections, assetSections };
  }, [accounts, cheques, dateRange, documents, refreshTick, summary]);

  const activeSections = activeTab === 'liabilities' ? report.liabilitySections : report.assetSections;
  const activeTotal = activeTab === 'liabilities' ? report.totalLiabilities : report.totalAssets;
  const summaryTitle = activeTab === 'liabilities' ? 'Total Liabilities' : 'Total Assets';
  const summaryFormula =
    activeTab === 'liabilities'
      ? 'Equity / Capital + Long Term Liabilities + Current Liabilities + Other Liabilities'
      : 'Fixed Assets + Current Assets + Cash / Bank + Receivables + Other Assets';

  const toggleRow = (id: string) => {
    setExpandedRows((current) => ({ ...current, [id]: !current[id] }));
  };

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('balance_sheet_reports', type === 'PDF' ? 'pdf' : 'excel', {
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
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>Balance Sheet</Text>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('PDF')}>
          <Text style={styles.exportText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.xlsButton} activeOpacity={0.75} onPress={() => exportReport('XLS')}>
          <Text style={styles.exportText} allowFontScaling={false}>xls</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.dateRow}>
        <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={() => setDateSheetVisible(true)}>
          <Text style={styles.dateText} allowFontScaling={false}>{datePreset}</Text>
          <Ionicons name="chevron-down" size={21} color="#087EA3" />
        </TouchableOpacity>
        <View style={styles.dateDivider} />
        <Ionicons name="calendar-outline" size={24} color="#087EA3" />
        <Text style={styles.dateRange} numberOfLines={1} allowFontScaling={false}>{dateRangeLabel}</Text>
      </View>

      <View style={styles.tabRow}>
        <SheetTabButton label="Liabilities" active={activeTab === 'liabilities'} onPress={() => setActiveTab('liabilities')} />
        <SheetTabButton label="Assets" active={activeTab === 'assets'} onPress={() => setActiveTab('assets')} />
      </View>

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.totalCard}>
          <View style={styles.totalTopRow}>
            <Text style={styles.totalTitle} allowFontScaling={false}>{summaryTitle}</Text>
            <Text style={styles.totalAmount} numberOfLines={1} allowFontScaling={false}>{formatMoney(activeTotal)}</Text>
          </View>
          <Text style={styles.formulaText} allowFontScaling={false}>{summaryFormula}</Text>
        </View>

        <View style={styles.reportCard}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderText} allowFontScaling={false}>Particulars</Text>
            <Text style={styles.tableHeaderAmount} allowFontScaling={false}>Amount</Text>
          </View>
          {activeSections.map((section) => (
            <AccountingSection key={section.id} section={section} expandedRows={expandedRows} onToggle={toggleRow} />
          ))}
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
    </SafeAreaView>
  );
}

function SheetTabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.tabButton, active && styles.tabButtonActive]} activeOpacity={0.78} onPress={onPress}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function AccountingSection({
  section,
  expandedRows,
  onToggle,
}: {
  section: SheetSection;
  expandedRows: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  return (
    <View style={styles.sectionBlock}>
      {section.rows.map((row) => (
        <React.Fragment key={row.id}>
          <SheetDataRow row={row} expanded={!!expandedRows[row.id]} onToggle={() => onToggle(row.id)} />
          {row.children?.length && expandedRows[row.id]
            ? row.children.map((child) => <SheetDataRow key={child.id} row={child} child />)
            : null}
        </React.Fragment>
      ))}
    </View>
  );
}

function SheetDataRow({ row, expanded, onToggle, child }: { row: SheetRow; expanded?: boolean; onToggle?: () => void; child?: boolean }) {
  const hasChildren = !!row.children?.length;
  const tone = row.tone || (row.value > 0 ? 'neutral' : 'neutral');
  const amountStyle = tone === 'positive' ? styles.positiveAmount : tone === 'negative' ? styles.negativeAmount : styles.neutralAmount;
  return (
    <TouchableOpacity
      style={[styles.sheetRow, child && styles.childRow]}
      activeOpacity={hasChildren ? 0.75 : 1}
      onPress={hasChildren ? onToggle : undefined}
    >
      <View style={styles.rowLabelWrap}>
        {hasChildren ? (
          <Ionicons name={expanded ? 'chevron-down' : 'chevron-forward'} size={18} color="#087EA3" />
        ) : (
          <View style={child ? styles.childSpacer : styles.chevronSpacer} />
        )}
        <Text style={[styles.rowLabel, child && styles.childLabel]} numberOfLines={2} allowFontScaling={false}>{row.label}</Text>
      </View>
      <Text style={[styles.rowAmount, amountStyle]} numberOfLines={1} allowFontScaling={false}>{formatMoney(row.value)}</Text>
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
              <TouchableOpacity key={preset} style={styles.radioRow} activeOpacity={0.75} onPress={() => onSelect(preset)}>
                <Text style={styles.radioLabel} allowFontScaling={false}>{preset}</Text>
                <Ionicons name={current === preset ? 'radio-button-on' : 'radio-button-off'} size={28} color={current === preset ? '#0788D8' : '#7A8291'} />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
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
  headerTitle: { flex: 1, color: '#273342', fontSize: 21, fontWeight: '900', marginLeft: 6, marginRight: 10 },
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  xlsButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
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
  tabRow: {
    height: 58,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#DDE2E8',
  },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabButtonActive: { borderBottomColor: '#D9234E' },
  tabText: { color: '#7A8291', fontSize: 15, fontWeight: '900' },
  tabTextActive: { color: '#C51E45' },
  screenBlue: { flex: 1, backgroundColor: '#DFF1FF' },
  content: { padding: 16, paddingBottom: 28 },
  totalCard: {
    borderRadius: 10,
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  totalTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  totalTitle: { flex: 1, color: '#273342', fontSize: 17, fontWeight: '900' },
  totalAmount: { color: '#273342', fontSize: 16, fontWeight: '900' },
  formulaText: { color: '#5C6471', fontSize: 13, fontWeight: '800', lineHeight: 19, marginTop: 12 },
  reportCard: {
    borderRadius: 10,
    backgroundColor: COLORS.white,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  tableHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  tableHeaderText: { flex: 1, color: '#767D8C', fontSize: 15, fontWeight: '900' },
  tableHeaderAmount: { color: '#767D8C', fontSize: 15, fontWeight: '900' },
  sectionBlock: { borderBottomWidth: 1, borderBottomColor: '#ECF0F4' },
  sheetRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  childRow: {
    minHeight: 44,
    paddingLeft: 46,
    backgroundColor: '#FBFCFE',
  },
  rowLabelWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  chevronSpacer: { width: 18 },
  childSpacer: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#C8D0DA' },
  rowLabel: { flex: 1, color: '#303642', fontSize: 16, fontWeight: '900', lineHeight: 21 },
  childLabel: { color: '#667080', fontSize: 13, fontWeight: '800' },
  rowAmount: { minWidth: 120, textAlign: 'right', fontSize: 15, fontWeight: '900' },
  positiveAmount: { color: '#12A875' },
  negativeAmount: { color: '#E15B78' },
  neutralAmount: { color: '#303642' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  dateSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18 },
  sheetTitle: { color: '#273342', fontSize: 22, fontWeight: '900', marginBottom: 8 },
  radioRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  radioLabel: { flex: 1, color: '#4D5361', fontSize: 15, fontWeight: '900' },
});
