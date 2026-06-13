import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { convertDocument, DocumentRow, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type EstimateTab = 'all' | 'open' | 'closed';
type EstimateStatus = 'open' | 'closed' | 'converted';

const statusColors: Record<EstimateStatus, { bg: string; text: string }> = {
  open: { bg: '#FFF2D8', text: '#C78011' },
  closed: { bg: '#E8EDF3', text: '#687080' },
  converted: { bg: '#DDF8EE', text: '#0A8F61' },
};

export default function EstimateDetailsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const [estimates, setEstimates] = useState<DocumentRow[]>([]);
  const [activeTab, setActiveTab] = useState<EstimateTab>('all');
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      listDocuments(companyId, 'estimate').then(setEstimates).catch(() => setEstimates([]));
    }, [companyId]),
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return estimates.filter((estimate) => {
      const tabMatch =
        activeTab === 'all' ||
        (activeTab === 'open' && statusKey(estimate.status) === 'open') ||
        (activeTab === 'closed' && (estimate.status === 'closed' || estimate.status === 'converted'));
      const searchMatch =
        !text ||
        (estimate.party_name || '').toLowerCase().includes(text) ||
        estimate.invoice_no.toLowerCase().includes(text) ||
        (estimate.reference_no || '').toLowerCase().includes(text);
      return tabMatch && searchMatch;
    });
  }, [activeTab, estimates, query]);

  const convertToSale = async (estimate: DocumentRow) => {
    if (!companyId) return;
    const sale = await convertDocument(companyId, estimate.id, 'sale', userId);
    await listDocuments(companyId, 'estimate').then(setEstimates);
    navigation.navigate('InvoicePreview', { saleId: sale?.document.id });
  };

  const renderTab = (tab: EstimateTab, label: string) => {
    const active = activeTab === tab;
    return (
      <TouchableOpacity key={tab} style={[styles.tab, active && styles.tabActive]} activeOpacity={0.75} onPress={() => setActiveTab(tab)}>
        <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('estimate_quote.details_title')}</Text>
      </View>

      <View style={styles.tabs}>
        {renderTab('all', t('estimate_quote.tabs.all'))}
        {renderTab('open', t('estimate_quote.tabs.open'))}
        {renderTab('closed', t('estimate_quote.tabs.closed'))}
      </View>

      <View style={styles.screen}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={27} color="#087EA3" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t('estimate_quote.search_estimates')}
            placeholderTextColor="#9AA1AD"
            allowFontScaling={false}
          />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {filtered.map((estimate) => {
            const status = statusKey(estimate.status);
            const colors = statusColors[status];
            return (
              <TouchableOpacity
                key={estimate.id}
                style={styles.card}
                activeOpacity={0.82}
                onPress={() => navigation.navigate('EstimateDetail', { estimateId: estimate.id })}
              >
                <View style={styles.cardTop}>
                  <View style={styles.nameRow}>
                    <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{estimate.party_name || 'Walk-in Customer'}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
                      <Text style={[styles.statusText, { color: colors.text }]} allowFontScaling={false}>
                        {t(`estimate_quote.status.${status}`)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.refText} allowFontScaling={false}>#{estimate.invoice_no}</Text>
                </View>

                <View style={styles.amountRow}>
                  <View>
                    <Text style={styles.amountText} allowFontScaling={false}>{money(estimate.total)}</Text>
                    <Text style={styles.balanceLabel} allowFontScaling={false}>{t('estimate_quote.balance')}</Text>
                    <Text style={styles.balanceText} allowFontScaling={false}>{money(estimate.balance_due)}</Text>
                  </View>
                  <View style={styles.rightSide}>
                    <Text style={styles.dateText} allowFontScaling={false}>{formatShortDate(estimate.invoice_date)}</Text>
                    <TouchableOpacity
                      style={[styles.convertButton, estimate.status === 'converted' && styles.convertDisabled]}
                      activeOpacity={0.75}
                      disabled={estimate.status === 'converted'}
                      onPress={() => convertToSale(estimate)}
                    >
                      <Text style={styles.convertText} allowFontScaling={false}>{t('estimate_quote.convert')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.84} onPress={() => navigation.navigate('EstimateQuotation')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>{t('estimate_quote.add_estimate')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function statusKey(status: string): EstimateStatus {
  if (status === 'converted') return 'converted';
  if (status === 'closed' || status === 'cancelled') return 'closed';
  return 'open';
}

function money(amount: number) {
  return `৳ ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: '2-digit' });
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 70, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: '#E7EDF3' },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900', marginLeft: 8 },
  tabs: { minHeight: 74, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 30, backgroundColor: COLORS.white },
  tab: { height: 40, borderRadius: 20, paddingHorizontal: 18, borderWidth: 1.6, borderColor: '#D8D9E0', alignItems: 'center', justifyContent: 'center' },
  tabActive: { borderColor: '#E91E4D', backgroundColor: '#FFF1F5' },
  tabText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  tabTextActive: { color: '#E91E4D' },
  screen: { flex: 1, backgroundColor: '#E5F4FF' },
  searchBox: { height: 58, borderRadius: 10, backgroundColor: COLORS.white, margin: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 },
  searchInput: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingLeft: 12 },
  content: { paddingHorizontal: 16, paddingBottom: 112 },
  card: { backgroundColor: COLORS.white, borderRadius: 12, padding: 18, marginBottom: 14, elevation: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  nameRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  customerName: { flexShrink: 1, color: '#273342', fontSize: 15, fontWeight: '900', marginRight: 10 },
  statusBadge: { minHeight: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  refText: { color: '#8A91A0', fontSize: 12, fontWeight: '900' },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  amountText: { color: '#273342', fontSize: 16, fontWeight: '900' },
  balanceLabel: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 18 },
  balanceText: { color: '#687080', fontSize: 13, fontWeight: '900', marginTop: 6 },
  rightSide: { alignItems: 'flex-end', justifyContent: 'space-between' },
  dateText: { color: '#8A91A0', fontSize: 12, fontWeight: '800' },
  convertButton: { height: 44, borderRadius: 22, paddingHorizontal: 20, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  convertDisabled: { opacity: 0.5 },
  convertText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  fab: { position: 'absolute', alignSelf: 'center', bottom: 22, height: 58, borderRadius: 29, backgroundColor: '#EF1744', paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 5 },
  fabText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
});
