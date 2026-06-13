import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { listPayments, PaymentRow } from '../../services/PaymentService';
import { exportAndPrintReport, exportReport } from '../../services/ActionService';

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PaymentInTransactionsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [transactions, setTransactions] = useState<PaymentRow[]>([]);
  const monthRange = useMemo(() => getMonthRange(new Date()), []);
  const visibleTransactions = useMemo(
    () => transactions.filter((item) => isInsideDateRange(item.payment_date, monthRange.start, monthRange.end)),
    [monthRange, transactions],
  );
  const totalAmount = useMemo(() => visibleTransactions.reduce((sum, item) => sum + item.amount, 0), [visibleTransactions]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listPayments(companyId, 'in')
        .then((rows) => {
          if (active) setTransactions(rows);
        })
        .catch((error) => {
          console.warn('Failed to load payment-in transactions', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const openDetails = (transaction: PaymentRow) => {
    navigation.navigate('PaymentInDetails', { paymentId: transaction.id });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={26} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('payment_in.all_transactions')}</Text>
        <TouchableOpacity style={styles.exportButtonPdf} activeOpacity={0.75} onPress={() => exportReport('cashflow_reports', 'pdf')}>
          <Text style={styles.exportText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.exportButtonXls} activeOpacity={0.75} onPress={() => exportReport('cashflow_reports', 'excel')}>
          <Text style={styles.exportText} allowFontScaling={false}>xls</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.screen}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.filterCard}>
            <FilterRow label={t('payment_in.filters.user')} value={t('payment_in.filters.all_users')} onPress={() => Alert.alert('User filter', 'All local team users are included in this offline report.')} />
            <View style={styles.dateRow}>
              <TouchableOpacity
                style={styles.datePreset}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Date filter', 'This month filter is applied to saved offline payment-in rows.')}
              >
                <Text style={styles.datePresetText} allowFontScaling={false}>{t('payment_in.filters.this_month')}</Text>
                <Ionicons name="chevron-down" size={17} color="#687080" />
              </TouchableOpacity>
              <View style={styles.dateDivider} />
              <Ionicons name="calendar-outline" size={23} color="#087EA3" />
              <Text style={styles.dateRangeText} allowFontScaling={false}>{monthRange.label} {t('payment_in.filters.to')} {monthRange.endLabel}</Text>
            </View>
            <FilterRow label={t('payment_in.filters.type')} value={t('payment_in.title')} compact onPress={() => Alert.alert('Type filter', 'This screen already shows Payment-In rows only.')} />
            <FilterRow label={t('payment_in.filters.party_name')} value={t('payment_in.filters.all_parties')} onPress={() => Alert.alert('Party filter', 'Use party details or ledger screens to inspect one party at a time.')} />
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel} allowFontScaling={false}>{t('payment_in.total_received')}</Text>
            <Text style={styles.summaryValue} allowFontScaling={false}>{money(totalAmount)}</Text>
          </View>

          <View style={styles.listCard}>
            {visibleTransactions.map((transaction) => (
              <TouchableOpacity key={transaction.id} style={styles.transactionRow} activeOpacity={0.78} onPress={() => openDetails(transaction)}>
                <View style={styles.leftCol}>
                  <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{transaction.party_name || 'Walk-in Customer'}</Text>
                  <Text style={styles.dateText} allowFontScaling={false}>{formatDate(transaction.payment_date)}</Text>
                </View>
                <View style={styles.centerCol}>
                  <Text style={styles.receiptText} allowFontScaling={false}>
                    {t('payment_in.payin_no', { no: transaction.reference_no || transaction.id.slice(-5) })}
                  </Text>
                  <Text style={styles.linkedText} numberOfLines={1} allowFontScaling={false}>
                    {transaction.invoice_no || t('payment_in.linked_ledger')}
                  </Text>
                </View>
                <View style={styles.rightCol}>
                  <Text style={styles.totalText} numberOfLines={1} allowFontScaling={false}>
                    {t('payment_in.total_label')}: {money(transaction.amount)}
                  </Text>
                  <Text style={styles.balanceText} numberOfLines={2} allowFontScaling={false}>
                    {t('payment_in.balance_label')}: {transaction.method}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.84} onPress={() => navigation.navigate('PaymentIn')}>
          <View style={styles.fabIcon}>
            <Ionicons name="add" size={26} color="#EF1744" />
          </View>
          <Text style={styles.fabText} allowFontScaling={false}>{t('payment_in.add_payment_in')}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.printFab} activeOpacity={0.78} onPress={() => exportAndPrintReport('cashflow_reports')}>
          <MaterialCommunityIcons name="printer-outline" size={24} color={COLORS.white} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

function FilterRow({ label, value, compact, onPress }: { label: string; value: string; compact?: boolean; onPress?: () => void }) {
  return (
    <TouchableOpacity style={[styles.filterRow, compact && styles.filterRowCompact]} activeOpacity={0.75} onPress={onPress}>
      <Text style={styles.filterLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.filterValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
      <Ionicons name="chevron-down" size={17} color="#687080" />
    </TouchableOpacity>
  );
}

function getMonthRange(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return {
    start,
    end,
    label: formatDate(start.toISOString()),
    endLabel: formatDate(end.toISOString()),
  };
}

function isInsideDateRange(value: string, start: Date, end: Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return date >= start && date <= end;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#087EA3' },
  header: {
    height: 72,
    backgroundColor: '#087EA3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.white, fontSize: 22, fontWeight: '900', marginLeft: 8 },
  exportButtonPdf: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  exportButtonXls: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  screen: { flex: 1, backgroundColor: '#F3F5F7' },
  content: { paddingBottom: 118 },
  filterCard: { backgroundColor: '#F6F7F9', borderBottomWidth: 1, borderBottomColor: '#DCE1E6' },
  filterRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE1E6',
  },
  filterRowCompact: { minHeight: 52 },
  filterLabel: { width: 96, color: '#087EA3', fontSize: 13, fontWeight: '900' },
  filterValue: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800' },
  dateRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE1E6',
  },
  datePreset: { width: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  datePresetText: { color: '#273342', fontSize: 14, fontWeight: '900' },
  dateDivider: { width: 1, height: 34, backgroundColor: '#D1D7DE', marginRight: 18 },
  dateRangeText: { flex: 1, color: '#273342', fontSize: 13, fontWeight: '800', marginLeft: 14 },
  summaryCard: { backgroundColor: COLORS.white, marginHorizontal: 12, marginTop: 12, borderRadius: 10, padding: 16, elevation: 1 },
  summaryLabel: { color: '#687080', fontSize: 12, fontWeight: '800' },
  summaryValue: { color: '#14A86F', fontSize: 18, fontWeight: '900', marginTop: 6 },
  listCard: { backgroundColor: COLORS.white, marginHorizontal: 10, marginTop: 12, borderRadius: 8, overflow: 'hidden', elevation: 1 },
  transactionRow: {
    minHeight: 106,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E9ED',
  },
  leftCol: { flex: 1.05, minWidth: 0 },
  centerCol: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 8 },
  rightCol: { flex: 1.18, minWidth: 0, alignItems: 'flex-end' },
  partyName: { color: '#273342', fontSize: 15, fontWeight: '900' },
  dateText: { color: '#8A91A0', fontSize: 13, fontWeight: '800', marginTop: 10 },
  receiptText: { color: '#244C5B', fontSize: 14, fontWeight: '900' },
  linkedText: { color: '#9AA1AD', fontSize: 10, fontWeight: '700', marginTop: 11 },
  totalText: { color: '#1F3440', fontSize: 13, fontWeight: '900' },
  balanceText: { color: '#9298A8', fontSize: 12, fontWeight: '800', textAlign: 'right', marginTop: 9 },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 22,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EF1744',
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 5,
  },
  fabIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  fabText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  printFab: {
    position: 'absolute',
    right: 22,
    bottom: 24,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F79D1E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
});
