import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DocumentRow, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type SaleReturnStatus = 'refunded' | 'pending' | 'partial_refund';

const statusColors: Record<SaleReturnStatus, { bg: string; text: string }> = {
  refunded: { bg: '#DDF8EE', text: '#0A8F61' },
  pending: { bg: '#FFF0E8', text: '#E05E49' },
  partial_refund: { bg: '#E2F6FF', text: '#0D83B7' },
};

export default function SaleReturnListScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [returns, setReturns] = useState<DocumentRow[]>([]);
  const currentMonth = getMonthRange(new Date());

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setReturns([]);
        return;
      }
      listDocuments(companyId, 'sale_return')
        .then(setReturns)
        .catch(() => setReturns([]));
    }, [companyId]),
  );

  const dateRange = getMonthRangeLabel(new Date());
  const visibleReturns = returns.filter((item) => isInsideDateRange(item.invoice_date, currentMonth.start, currentMonth.end));

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sale_return.title')}</Text>
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={styles.timeFilter}
          activeOpacity={0.75}
          onPress={() => Alert.alert('Date filter', 'This month filter is applied to saved offline sale-return rows.')}
        >
          <Text style={styles.timeText} allowFontScaling={false}>{t('sale_return.this_month')}</Text>
          <Ionicons name="chevron-down" size={20} color="#087EA3" />
        </TouchableOpacity>
        <View style={styles.filterDivider} />
        <Ionicons name="calendar-outline" size={23} color="#087EA3" />
        <Text style={styles.rangeText} allowFontScaling={false}>{dateRange}</Text>
      </View>

      <View style={styles.screen}>
        {visibleReturns.length ? (
          <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
            {visibleReturns.map((item) => {
              const status = getSaleReturnStatus(item);
              const colors = statusColors[status];
              return (
                <View key={item.id} style={styles.returnCard}>
                  <View style={styles.cardTop}>
                    <View style={styles.leftInfo}>
                      <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{item.party_name || 'Walk-in Customer'}</Text>
                      <Text style={styles.dateText} allowFontScaling={false}>{formatDate(item.invoice_date)}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                      <Text style={[styles.statusText, { color: colors.text }]} allowFontScaling={false}>
                        {t(`sale_return.status.${status}`)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaText} allowFontScaling={false}>{t('sale_return.return_no', { no: item.invoice_no })}</Text>
                    <Text style={styles.amountText} allowFontScaling={false}>{money(item.total)}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Text style={styles.balanceLabel} allowFontScaling={false}>{t('sale_return.remaining_balance')}</Text>
                    <Text style={styles.balanceAmount} allowFontScaling={false}>{money(item.balance_due)}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.emptyWrap}>
            <View style={styles.illustration}>
              <Ionicons name="documents-outline" size={92} color="#B7DDF8" />
              <View style={styles.illustrationLineOne} />
              <View style={styles.illustrationLineTwo} />
              <View style={styles.illustrationDot} />
            </View>
            <Text style={styles.emptyTitle} allowFontScaling={false}>{t('sale_return.no_data_title')}</Text>
            <Text style={styles.emptySubtitle} allowFontScaling={false}>{t('sale_return.no_data_subtitle')}</Text>
          </View>
        )}

        <TouchableOpacity style={styles.fab} activeOpacity={0.84} onPress={() => navigation.navigate('CreditNote')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>{t('sale_return.add_sale_return')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getSaleReturnStatus(record: DocumentRow): SaleReturnStatus {
  if (record.payment_status === 'paid') return 'refunded';
  if (record.payment_status === 'partial') return 'partial_refund';
  return 'pending';
}

function formatDate(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return value || '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function getMonthRangeLabel(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return `${formatDate(start.toISOString())} TO ${formatDate(end.toISOString())}`;
}

function getMonthRange(date: Date) {
  return {
    start: new Date(date.getFullYear(), date.getMonth(), 1),
    end: new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999),
  };
}

function isInsideDateRange(value: string, start: Date, end: Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return date >= start && date <= end;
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
  headerTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900', marginLeft: 8 },
  filterRow: {
    height: 58,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 26,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE5ED',
  },
  timeFilter: { width: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  timeText: { color: '#596170', fontSize: 13, fontWeight: '900' },
  filterDivider: { width: 1, height: 34, backgroundColor: '#D7DDE4', marginRight: 18 },
  rangeText: { flex: 1, color: '#596170', fontSize: 13, fontWeight: '900', marginLeft: 18 },
  screen: { flex: 1, backgroundColor: '#E5F4FF' },
  listContent: { padding: 14, paddingBottom: 106 },
  returnCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  leftInfo: { flex: 1, minWidth: 0 },
  customerName: { color: '#273342', fontSize: 16, fontWeight: '900' },
  dateText: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 6 },
  statusBadge: { minHeight: 28, borderRadius: 14, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.3 },
  metaRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  metaText: { color: '#687080', fontSize: 12, fontWeight: '900' },
  amountText: { color: '#273342', fontSize: 15, fontWeight: '900' },
  balanceLabel: { color: '#8A91A0', fontSize: 12, fontWeight: '800' },
  balanceAmount: { color: '#E05E49', fontSize: 13, fontWeight: '900' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 78 },
  illustration: { width: 136, height: 112, alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  illustrationLineOne: { position: 'absolute', width: 54, height: 5, borderRadius: 3, backgroundColor: '#B7DDF8', top: 42, left: 40 },
  illustrationLineTwo: { position: 'absolute', width: 42, height: 5, borderRadius: 3, backgroundColor: '#B7DDF8', top: 60, left: 40 },
  illustrationDot: { position: 'absolute', width: 24, height: 7, borderRadius: 4, backgroundColor: '#0D86D9', bottom: 25, right: 37 },
  emptyTitle: { color: '#343B49', fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptySubtitle: { color: '#697284', fontSize: 14, fontWeight: '700', textAlign: 'center', lineHeight: 22, marginTop: 14 },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 22,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EF1744',
    paddingHorizontal: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 5,
  },
  fabText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
});
