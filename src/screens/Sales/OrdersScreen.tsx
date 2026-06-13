import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DocumentRow, convertDocument, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type OrderTab = 'all' | 'open' | 'closed' | 'partial';
type SaleOrderStatus = 'open' | 'closed' | 'partial';

const statusColors: Record<SaleOrderStatus, { bg: string; text: string }> = {
  open: { bg: '#FFF2D8', text: '#C78011' },
  closed: { bg: '#DDF8EE', text: '#0A8F61' },
  partial: { bg: '#E5F5FF', text: '#087EA3' },
};

export default function OrdersScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const [orders, setOrders] = useState<DocumentRow[]>([]);
  const [activeTab, setActiveTab] = useState<OrderTab>('all');
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setOrders([]);
        return;
      }
      listDocuments(companyId, 'sale_order')
        .then(setOrders)
        .catch(() => setOrders([]));
    }, [companyId]),
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return orders.filter((order) => {
      const status = getOrderStatus(order);
      const tabMatch = activeTab === 'all' || status === activeTab;
      const searchMatch =
        !text ||
        (order.party_name || '').toLowerCase().includes(text) ||
        order.invoice_no.toLowerCase().includes(text);
      return tabMatch && searchMatch;
    });
  }, [activeTab, orders, query]);

  const convertToSale = async (order: DocumentRow) => {
    if (!companyId) return;
    const sale = await convertDocument(companyId, order.id, 'sale', userId);
    await listDocuments(companyId, 'sale_order').then(setOrders).catch(() => undefined);
    navigation.navigate('InvoicePreview', { invoiceId: sale?.document.id });
  };

  const renderTab = (tab: OrderTab, label: string) => {
    const active = activeTab === tab;
    return (
      <TouchableOpacity key={tab} style={[styles.filterTab, active && styles.filterTabActive]} activeOpacity={0.75} onPress={() => setActiveTab(tab)}>
        <Text style={[styles.filterText, active && styles.filterTextActive]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sale_order.orders_title')}</Text>
      </View>

      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
          {renderTab('all', t('sale_order.filters.all'))}
          {renderTab('open', t('sale_order.filters.open'))}
          {renderTab('closed', t('sale_order.filters.closed'))}
          {renderTab('partial', t('sale_order.filters.partial'))}
        </ScrollView>
      </View>

      <View style={styles.screen}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={27} color="#087EA3" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t('sale_order.search_order')}
            placeholderTextColor="#9AA1AD"
            allowFontScaling={false}
          />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {filtered.map((order) => {
            const status = getOrderStatus(order);
            const colors = statusColors[status];
            return (
              <TouchableOpacity key={order.id} style={styles.card} activeOpacity={0.82} onPress={() => navigation.navigate('SaleOrderDetail', { orderId: order.id })}>
                <View style={styles.cardTop}>
                  <View style={styles.nameRow}>
                    <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{order.party_name || 'Walk-in Customer'}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                      <Text style={[styles.statusText, { color: colors.text }]} allowFontScaling={false}>{t(`sale_order.status.${status}`)}</Text>
                    </View>
                  </View>
                  <View style={styles.cardRight}>
                    <Text style={styles.refText} allowFontScaling={false}>#{order.invoice_no}</Text>
                    <Text style={styles.dateText} allowFontScaling={false}>{formatDate(order.invoice_date)}</Text>
                  </View>
                </View>

                <Text style={styles.totalText} allowFontScaling={false}>{money(order.total)}</Text>

                <View style={styles.metricRow}>
                  <Metric label={t('sale_order.advance_amount')} value={money(order.paid_amount)} />
                  <Metric label={t('sale_order.balance_due')} value={money(order.balance_due)} />
                  <Metric label={t('sale_order.due_date')} value={formatDate(order.due_date || order.invoice_date)} />
                </View>

                <TouchableOpacity
                  style={[styles.convertButton, status === 'closed' && styles.convertDisabled]}
                  activeOpacity={0.75}
                  disabled={status === 'closed'}
                  onPress={() => convertToSale(order)}
                >
                  <Text style={styles.convertText} allowFontScaling={false}>{t('sale_order.convert_to_sale')}</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.84} onPress={() => navigation.navigate('SaleOrder')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>{t('sale_order.add_sale_order')}</Text>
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

function getOrderStatus(order: DocumentRow): SaleOrderStatus {
  if (order.status === 'converted' || order.status === 'closed' || order.payment_status === 'paid') return 'closed';
  if (order.paid_amount > 0 || order.payment_status === 'partial') return 'partial';
  return 'open';
}

function formatDate(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return value || '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  return `${day} ${month}, ${String(date.getFullYear()).slice(2)}`;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 70, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: '#E7EDF3' },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900', marginLeft: 8 },
  filterWrap: { height: 66, backgroundColor: COLORS.white, justifyContent: 'center' },
  filterContent: { paddingHorizontal: 16, gap: 12, alignItems: 'center' },
  filterTab: { height: 40, borderRadius: 20, paddingHorizontal: 18, borderWidth: 1.5, borderColor: '#D8D9E0', alignItems: 'center', justifyContent: 'center' },
  filterTabActive: { borderColor: '#E91E4D', backgroundColor: '#FFF1F5' },
  filterText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  filterTextActive: { color: '#E91E4D' },
  screen: { flex: 1, backgroundColor: '#E5F4FF' },
  searchBox: { height: 58, borderRadius: 10, backgroundColor: COLORS.white, margin: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 },
  searchInput: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingLeft: 12 },
  content: { paddingHorizontal: 16, paddingBottom: 112 },
  card: { backgroundColor: COLORS.white, borderRadius: 12, padding: 18, marginBottom: 14, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  nameRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  customerName: { flexShrink: 1, color: '#273342', fontSize: 15, fontWeight: '900', marginRight: 10 },
  statusBadge: { minHeight: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  cardRight: { alignItems: 'flex-end' },
  refText: { color: '#8A91A0', fontSize: 12, fontWeight: '900' },
  dateText: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 12 },
  totalText: { color: '#273342', fontSize: 16, fontWeight: '900', marginTop: 8 },
  metricRow: { flexDirection: 'row', gap: 14, marginTop: 18 },
  metric: { flex: 1, minWidth: 0 },
  metricLabel: { color: '#8A91A0', fontSize: 12, fontWeight: '800' },
  metricValue: { color: '#596170', fontSize: 12, fontWeight: '900', marginTop: 8 },
  convertButton: { alignSelf: 'flex-end', height: 44, borderRadius: 22, paddingHorizontal: 20, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  convertDisabled: { opacity: 0.5 },
  convertText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  fab: { position: 'absolute', alignSelf: 'center', bottom: 22, height: 58, borderRadius: 29, backgroundColor: '#EF1744', paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 5 },
  fabText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
});
