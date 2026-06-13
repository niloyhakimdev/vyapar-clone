import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import { getProfitLoss, getStockReport } from '../../services/ReportService';
import { useAuthStore } from '../../store/useAuthStore';

type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'This Year' | 'Custom Range';
type AmountTone = 'positive' | 'negative' | 'neutral';

type ReportRowData = {
  label: string;
  value: number;
  tone: AmountTone;
};

type ReportSectionData = {
  title: string;
  rows: ReportRowData[];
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

const normalizeRange = (from: Date, to: Date) => ({
  from: new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0),
  to: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
});

const money = (amount: number) =>
  `৳ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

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

export default function ProfitLossReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [totals, setTotals] = useState({ revenue: 0, cost: 0, expenses: 0, grossProfit: 0, netProfit: 0 });
  const [closingStockValue, setClosingStockValue] = useState(0);
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);

  const dateRange = useMemo(() => getPresetRange(datePreset), [datePreset]);
  const dateRangeLabel = useMemo(() => `${formatDate(dateRange.from)} TO ${formatDate(dateRange.to)}`, [dateRange]);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      const filters = { startDate: dateRange.from.toISOString(), endDate: dateRange.to.toISOString() };
      Promise.all([getProfitLoss(companyId, filters), getStockReport(companyId)])
        .then(([profitLoss, stockRows]) => {
          setTotals(profitLoss);
          setClosingStockValue(
            stockRows.reduce((sum, row) => sum + Number(row.stock_value ?? 0), 0),
          );
        })
        .catch(() => {
          setTotals({ revenue: 0, cost: 0, expenses: 0, grossProfit: 0, netProfit: 0 });
          setClosingStockValue(0);
        });
    }, [companyId, dateRange]),
  );

  const report = useMemo(() => {
    const saleTotal = totals.revenue;
    const purchaseTotal = totals.cost;
    const purchaseReturnTotal = 0;
    const directExpenseTotal = 0;
    const indirectExpenseTotal = totals.expenses;

    const saleFixedAsset = 0;
    const saleReturns = 0;
    const purchaseFixedAsset = 0;
    const paymentOutDiscount = 0;
    const openingStock = 0;
    const openingFixedAssetStock = 0;
    const closingFixedAssetStock = 0;
    const taxPayable = 0;
    const tcsPayable = 0;
    const tdsPayable = 0;
    const taxReceivable = 0;
    const tcsReceivable = 0;
    const tdsReceivable = 0;
    const otherIncome = 0;
    const loanInterestExpense = 0;
    const loanProcessingFeeExpense = 0;
    const chargesOnLoanExpense = 0;

    const grossProfit =
      saleTotal
      + saleFixedAsset
      + purchaseReturnTotal
      + paymentOutDiscount
      + closingStockValue
      + closingFixedAssetStock
      + taxReceivable
      + tcsReceivable
      + tdsReceivable
      - saleReturns
      - purchaseTotal
      - purchaseFixedAsset
      - openingStock
      - openingFixedAssetStock
      - directExpenseTotal
      - taxPayable
      - tcsPayable
      - tdsPayable;

    const netProfit =
      grossProfit
      + otherIncome
      - indirectExpenseTotal
      - loanInterestExpense
      - loanProcessingFeeExpense
      - chargesOnLoanExpense;

    const sections: ReportSectionData[] = [
      {
        title: 'Particulars',
        rows: [
          { label: 'Sale (+)', value: saleTotal, tone: 'positive' },
          { label: 'Sale FA (+)', value: saleFixedAsset, tone: 'positive' },
          { label: 'Cr. Note/Sale Return (-)', value: saleReturns, tone: 'negative' },
          { label: 'Purchase (-)', value: purchaseTotal, tone: 'negative' },
          { label: 'Purchase FA (-)', value: purchaseFixedAsset, tone: 'negative' },
          { label: 'Dr. Note/Purchase Return (+)', value: purchaseReturnTotal, tone: 'positive' },
          { label: 'Payment Out Discount (+)', value: paymentOutDiscount, tone: 'positive' },
        ],
      },
      {
        title: 'Stocks',
        rows: [
          { label: 'Opening Stock (-)', value: openingStock, tone: 'negative' },
          { label: 'Closing Stock (+)', value: closingStockValue, tone: 'positive' },
          { label: 'Opening FA Stock (-)', value: openingFixedAssetStock, tone: 'negative' },
          { label: 'Closing FA Stock (+)', value: closingFixedAssetStock, tone: 'positive' },
        ],
      },
      {
        title: 'Direct Expenses (-)',
        rows: [
          { label: 'Other Direct Expense', value: directExpenseTotal, tone: 'negative' },
        ],
      },
      {
        title: 'Tax Payable (-)',
        rows: [
          { label: 'Tax Payable', value: taxPayable, tone: 'negative' },
          { label: 'TCS Payable', value: tcsPayable, tone: 'negative' },
          { label: 'TDS Payable', value: tdsPayable, tone: 'negative' },
        ],
      },
      {
        title: 'Tax Receivable (+)',
        rows: [
          { label: 'Tax Receivable', value: taxReceivable, tone: 'positive' },
          { label: 'TCS Receivable', value: tcsReceivable, tone: 'positive' },
          { label: 'TDS Receivable', value: tdsReceivable, tone: 'positive' },
        ],
      },
      {
        title: 'Other Income (+)',
        rows: [
          { label: 'Other Income', value: otherIncome, tone: 'positive' },
        ],
      },
      {
        title: 'Indirect Expenses (-)',
        rows: [
          { label: 'Other Expense', value: indirectExpenseTotal, tone: 'negative' },
          { label: 'Loan Interest Expense', value: loanInterestExpense, tone: 'negative' },
          { label: 'Loan Processing Fee Expense', value: loanProcessingFeeExpense, tone: 'negative' },
          { label: 'Charges on Loan Expense', value: chargesOnLoanExpense, tone: 'negative' },
        ],
      },
    ];

    return {
      grossProfit: totals.grossProfit,
      netProfit: totals.netProfit,
      sections,
      totals: {
        sales: saleTotal,
        purchases: purchaseTotal,
        purchaseReturns: purchaseReturnTotal,
        directExpenses: directExpenseTotal,
        indirectExpenses: indirectExpenseTotal,
      },
    };
  }, [closingStockValue, totals]);

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('profit_loss_reports', type === 'PDF' ? 'pdf' : 'excel', {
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
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>Profit And Loss Report</Text>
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

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <SummaryCard label="Gross Profit" value={report.grossProfit} />
          <SummaryCard label="Net Profit" value={report.netProfit} />
        </View>

        <View style={styles.reportCard}>
          <View style={styles.tableHeader}>
            <Text style={styles.tableHeaderText} allowFontScaling={false}>Particulars</Text>
            <Text style={styles.tableHeaderAmount} allowFontScaling={false}>Amount</Text>
          </View>

          <ReportRows section={report.sections[0]} showTitle={false} />
          <ReportRows section={report.sections[1]} />
          <ReportRows section={report.sections[2]} />
          <ReportRows section={report.sections[3]} />
          <ReportRows section={report.sections[4]} />

          <ProfitBar label="Gross Profit" value={report.grossProfit} />
          <ReportRows section={report.sections[5]} compactTop />
          <ReportRows section={report.sections[6]} />
          <ProfitBar label="Net Profit" value={report.netProfit} isLast />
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

function SummaryCard({ label, value }: { label: string; value: number }) {
  const positive = value >= 0;
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, positive ? styles.positiveAmount : styles.negativeAmount]} numberOfLines={1} allowFontScaling={false}>
        {money(Math.abs(value))}
      </Text>
    </View>
  );
}

function ReportRows({ section, showTitle = true, compactTop = false }: { section: ReportSectionData; showTitle?: boolean; compactTop?: boolean }) {
  return (
    <View style={[styles.sectionBlock, compactTop && styles.compactSection]}>
      {showTitle ? <Text style={styles.sectionTitle} allowFontScaling={false}>{section.title}</Text> : null}
      {section.rows.map((row) => (
        <PnlRow key={row.label} row={row} />
      ))}
    </View>
  );
}

function PnlRow({ row }: { row: ReportRowData }) {
  const amountColor = row.tone === 'negative' ? styles.negativeAmount : row.tone === 'positive' ? styles.positiveAmount : styles.neutralAmount;
  return (
    <View style={styles.pnlRow}>
      <Text style={styles.pnlLabel} numberOfLines={2} allowFontScaling={false}>{row.label}</Text>
      <Text style={[styles.pnlAmount, amountColor]} numberOfLines={1} allowFontScaling={false}>{money(row.value)}</Text>
    </View>
  );
}

function ProfitBar({ label, value, isLast }: { label: string; value: number; isLast?: boolean }) {
  const positive = value >= 0;
  return (
    <View style={[styles.profitBar, positive ? styles.profitPositive : styles.profitNegative, isLast && styles.lastProfitBar]}>
      <Text style={[styles.profitBarText, positive ? styles.positiveAmount : styles.negativeAmount]} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.profitBarText, positive ? styles.positiveAmount : styles.negativeAmount]} allowFontScaling={false}>
        {money(Math.abs(value))}
      </Text>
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
  screenBlue: { flex: 1, backgroundColor: '#DFF1FF' },
  content: { padding: 16, paddingBottom: 28 },
  summaryRow: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  summaryCard: {
    flex: 1,
    minHeight: 104,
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
  summaryValue: { fontSize: 18, fontWeight: '900' },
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
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  tableHeaderText: { flex: 1, color: '#767D8C', fontSize: 15, fontWeight: '900' },
  tableHeaderAmount: { color: '#767D8C', fontSize: 15, fontWeight: '900' },
  sectionBlock: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: '#ECF0F4' },
  compactSection: { paddingTop: 18 },
  sectionTitle: { color: '#313846', fontSize: 17, fontWeight: '900', marginBottom: 16 },
  pnlRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14 },
  pnlLabel: { flex: 1, color: '#303642', fontSize: 16, fontWeight: '900', lineHeight: 21 },
  pnlAmount: { minWidth: 128, textAlign: 'right', fontSize: 16, fontWeight: '900' },
  positiveAmount: { color: '#12A875' },
  negativeAmount: { color: '#E15B78' },
  neutralAmount: { color: '#303642' },
  profitBar: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#ECF0F4',
  },
  lastProfitBar: { borderBottomWidth: 0 },
  profitPositive: { backgroundColor: '#CDF4E4' },
  profitNegative: { backgroundColor: '#FFE0E6' },
  profitBarText: { fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  dateSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18 },
  sheetTitle: { color: '#273342', fontSize: 22, fontWeight: '900', marginBottom: 8 },
  radioRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  radioLabel: { flex: 1, color: '#4D5361', fontSize: 15, fontWeight: '900' },
});
