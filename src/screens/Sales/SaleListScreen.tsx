import React, { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { DocumentRow, listDocuments, softDeleteDocument } from '../../services/DocumentService';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';

type SaleStatus = 'paid' | 'partial' | 'due';

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const statusColors: Record<SaleStatus, { bg: string; text: string }> = {
  paid: { bg: '#DDF8EE', text: '#0A8F61' },
  partial: { bg: '#E2F6FF', text: '#0D83B7' },
  due: { bg: '#FFF0E8', text: '#E05E49' },
};

export default function SaleListScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const [sales, setSales] = useState<DocumentRow[]>([]);
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [moreSale, setMoreSale] = useState<DocumentRow | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listDocuments(companyId, 'sale')
        .then((rows) => {
          if (active) setSales(rows);
        })
        .catch((error) => {
          console.warn('Failed to load sales', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const filteredSales = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return sales;
    return sales.filter(
      (sale) =>
        String(sale.party_name ?? '').toLowerCase().includes(text) ||
        sale.invoice_no.toLowerCase().includes(text) ||
        sale.invoice_date.toLowerCase().includes(text),
    );
  }, [query, sales]);

  const totalSale = useMemo(() => sales.reduce((sum, sale) => sum + sale.total, 0), [sales]);

  const openDetails = (sale: DocumentRow) => navigation.navigate('SaleDetails', { saleId: sale.id, invoiceId: sale.id });
  const openPreview = (sale: DocumentRow) => navigation.navigate('InvoicePreview', { saleId: sale.id, invoiceId: sale.id });

  const renderSaleCard = (sale: DocumentRow) => {
    const status = getSaleStatus(sale);
    const colors = statusColors[status];

    return (
      <TouchableOpacity key={sale.id} style={styles.saleCard} activeOpacity={0.84} onPress={() => openDetails(sale)}>
        <View style={styles.cardTop}>
          <View style={styles.nameStatusRow}>
            <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{sale.party_name || 'Cash Sale'}</Text>
            <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
              <Text style={[styles.statusText, { color: colors.text }]} allowFontScaling={false}>
                {t(`sales_invoice.status.${status}`)}
              </Text>
            </View>
          </View>
          <View style={styles.invoiceInfo}>
            <Text style={styles.invoiceNo} allowFontScaling={false}>{t('sales_invoice.sale_no', { no: sale.invoice_no })}</Text>
            <Text style={styles.invoiceDate} allowFontScaling={false}>{formatDate(sale.invoice_date)}</Text>
          </View>
        </View>

        <Text style={styles.amountText} allowFontScaling={false}>{money(sale.total)}</Text>
        <Text style={styles.balanceText} allowFontScaling={false}>
          {t('sales_invoice.balance')}: {money(Number(sale.balance_due ?? 0))}
        </Text>

        <View style={styles.cardActions}>
          <TouchableOpacity style={styles.iconButton} activeOpacity={0.75} onPress={() => openPreview(sale)}>
            <Ionicons name="print-outline" size={23} color="#687080" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} activeOpacity={0.75} onPress={() => openPreview(sale)}>
            <Ionicons name="share-social-outline" size={23} color="#687080" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} activeOpacity={0.75} onPress={() => setMoreSale(sale)}>
            <Ionicons name="ellipsis-vertical" size={22} color="#687080" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.sale_list')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSearchVisible((value) => !value)}>
          <Ionicons name="search-outline" size={27} color="#7C8592" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('sales_reports', 'pdf')}>
          <Text style={styles.pdfText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.screen}>
        {searchVisible ? (
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color="#087EA3" />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={t('sales_invoice.search_sales')}
              placeholderTextColor="#9AA1AD"
              allowFontScaling={false}
            />
          </View>
        ) : null}

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel} allowFontScaling={false}>{t('sales_invoice.total_sale')}</Text>
            <Text style={styles.summaryAmount} allowFontScaling={false}>{money(totalSale)}</Text>
          </View>

          {filteredSales.map(renderSaleCard)}
          {!filteredSales.length ? (
            <View style={styles.emptyState}>
              <Ionicons name="receipt-outline" size={34} color="#7C8592" />
              <Text style={styles.emptyText} allowFontScaling={false}>{t('home.add_sale')}</Text>
            </View>
          ) : null}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.86} onPress={() => navigation.navigate('SaleInvoice')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>{t('home.add_sale')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={!!moreSale} transparent animationType="fade" onRequestClose={() => setMoreSale(null)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMoreSale(null)}>
          <TouchableWithoutFeedback>
            <View style={styles.moreSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sales_invoice.more_options')}</Text>
              {[
                { key: 'details', icon: 'document-text-outline', action: () => moreSale && openDetails(moreSale) },
                { key: 'print_invoice', icon: 'print-outline', action: () => exportAndPrintReport('sales_reports') },
                { key: 'share_invoice', icon: 'share-social-outline', action: () => exportAndShareReport('sales_reports', 'pdf') },
                {
                  key: 'delete',
                  icon: 'trash-outline',
                  action: async () => {
                    if (!companyId || !moreSale) return;
                    await softDeleteDocument(companyId, moreSale.id, userId);
                    setSales((current) => current.filter((sale) => sale.id !== moreSale.id));
                  },
                },
              ].map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={styles.sheetRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    const action = item.action;
                    setMoreSale(null);
                    setTimeout(action, 0);
                  }}
                >
                  <Ionicons name={item.icon as any} size={21} color="#087EA3" />
                  <Text style={styles.sheetRowText} allowFontScaling={false}>{t(`sales_invoice.actions.${item.key}`)}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#A0A6B1" />
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const getSaleStatus = (sale: DocumentRow): SaleStatus => {
  if (sale.payment_status === 'paid') return 'paid';
  if (sale.payment_status === 'partial') return 'partial';
  return 'due';
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
};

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
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  pdfText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  screen: { flex: 1, backgroundColor: '#DFF1FF' },
  searchBox: {
    height: 48,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    elevation: 2,
  },
  searchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingHorizontal: 10 },
  content: { padding: 16, paddingBottom: 112 },
  summaryCard: {
    minHeight: 112,
    backgroundColor: COLORS.white,
    borderRadius: 7,
    padding: 22,
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    marginBottom: 16,
  },
  summaryLabel: { color: '#737B8A', fontSize: 14, fontWeight: '900' },
  summaryAmount: { color: '#2D3340', fontSize: 17, fontWeight: '900', marginTop: 12 },
  saleCard: {
    minHeight: 170,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  nameStatusRow: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  customerName: { maxWidth: 135, color: '#2D3340', fontSize: 17, fontWeight: '900', marginRight: 10 },
  statusBadge: { minHeight: 32, borderRadius: 16, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6 },
  invoiceInfo: { alignItems: 'flex-end' },
  invoiceNo: { color: '#8A91A0', fontSize: 13, fontWeight: '900' },
  invoiceDate: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 10 },
  amountText: { color: '#2D3340', fontSize: 17, fontWeight: '900', marginTop: 14 },
  balanceText: { color: '#9298A8', fontSize: 13, fontWeight: '900', marginTop: 34 },
  cardActions: { position: 'absolute', right: 16, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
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
    elevation: 6,
  },
  fabText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  moreSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 20 },
  sheetTitle: { color: COLORS.textDark, fontSize: 18, fontWeight: '900', marginBottom: 10 },
  sheetRow: { minHeight: 54, borderTopWidth: 1, borderTopColor: '#EEF1F4', flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetRowText: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  emptyState: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyText: { color: '#596170', fontSize: 14, fontWeight: '900' },
});
