import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { DocumentLineRow, DocumentRow, getDocumentById, softDeleteDocument } from '../../services/DocumentService';
import { exportAndPrintReport, exportAndShareReport } from '../../services/ActionService';

type SaleStatus = 'paid' | 'partial' | 'due';
type SaleDetails = { document: DocumentRow; lines: DocumentLineRow[] };

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const statusColors: Record<SaleStatus, { bg: string; text: string }> = {
  paid: { bg: '#DDF8EE', text: '#0A8F61' },
  partial: { bg: '#E2F6FF', text: '#0D83B7' },
  due: { bg: '#FFF0E8', text: '#E05E49' },
};

export default function SaleDetailsScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const saleId = (route?.params?.invoiceId ?? route?.params?.saleId) as string | undefined;
  const [sale, setSale] = useState<SaleDetails | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !saleId) {
        setSale(null);
        return undefined;
      }
      getDocumentById(companyId, saleId)
        .then((row) => {
          if (active) setSale(row);
        })
        .catch((error) => {
          console.warn('Failed to load sale details', error);
          if (active) setSale(null);
        });
      return () => {
        active = false;
      };
    }, [companyId, saleId]),
  );

  const document = sale?.document;
  const lines = sale?.lines ?? [];
  const balance = Number(document?.balance_due ?? 0);
  const status = document ? getSaleStatus(document) : 'due';
  const statusColor = statusColors[status];
  const paymentType = getPaymentType(document);

  const openPreview = () => document && navigation.navigate('InvoicePreview', { saleId: document.id, invoiceId: document.id });
  const editSale = () => document && navigation.navigate('SaleInvoice', { invoiceId: document.id });
  const receivePayment = () =>
    document &&
    navigation.navigate('PaymentIn', {
      customer: { id: document.party_id ?? document.id, name: document.party_name || 'Cash Sale', due: balance },
      invoiceId: document.id,
    });

  const handleDelete = async () => {
    if (!companyId || !document) return;
    try {
      await softDeleteDocument(companyId, document.id, userId);
      setConfirmDelete(false);
      navigation.goBack();
    } catch (error) {
      console.warn('Failed to delete sale', error);
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const actionRows = [
    { key: 'edit', icon: 'create-outline', onPress: editSale },
    { key: 'receive_payment', icon: 'cash-outline', onPress: receivePayment },
    { key: 'print_invoice', icon: 'print-outline', onPress: () => exportAndPrintReport('sales_reports') },
    { key: 'share_invoice', icon: 'share-social-outline', onPress: () => exportAndShareReport('sales_reports', 'pdf') },
    { key: 'delete', icon: 'trash-outline', destructive: true, onPress: () => setConfirmDelete(true) },
  ];

  if (!document) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={25} color="#3C4655" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.sale_title')}</Text>
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="receipt-outline" size={36} color="#7C8592" />
          <Text style={styles.emptyText} allowFontScaling={false}>Sale not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.sale_title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={openPreview}>
          <Ionicons name="share-social-outline" size={23} color="#687080" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setMoreVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={23} color="#687080" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.heroNameBlock}>
              <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{document.party_name || 'Cash Sale'}</Text>
              <Text style={styles.invoiceMeta} allowFontScaling={false}>
                {t('sales_invoice.sale_no', { no: document.invoice_no })} - {formatDate(document.invoice_date)}
              </Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
              <Text style={[styles.statusText, { color: statusColor.text }]} allowFontScaling={false}>
                {t(`sales_invoice.status.${status}`)}
              </Text>
            </View>
          </View>

          <View style={styles.amountGrid}>
            <AmountBox label={t('sales_invoice.total_amount')} value={money(document.total)} />
            <AmountBox label={t('sales_invoice.received_amount')} value={money(document.paid_amount)} />
            <AmountBox label={t('sales_invoice.balance_due')} value={money(balance)} highlight />
          </View>

          {balance > 0 ? (
            <TouchableOpacity style={styles.receiveButton} activeOpacity={0.78} onPress={receivePayment}>
              <Ionicons name="cash-outline" size={19} color="#0A8F61" />
              <Text style={styles.receiveText} allowFontScaling={false}>{t('sales_invoice.actions.receive_payment')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('sales_invoice.invoice_information')}</Text>
          <InfoRow label={t('sales_invoice.invoice_no')} value={document.invoice_no} />
          <InfoRow label={t('sales_invoice.date')} value={formatDate(document.invoice_date)} />
          <InfoRow label={t('sales_invoice.customer')} value={document.party_name || 'Cash Sale'} />
          <InfoRow label={t('sales_invoice.party_balance')} value={money(document.balance_due)} valueColor={document.balance_due > 0 ? '#14A86F' : '#E05E49'} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('sales_invoice.payment_section')}</Text>
          <InfoRow label={t('sales_invoice.payment_type')} value={t(`sale.payment.${paymentType}`)} />
          <InfoRow label={t('sales_invoice.balance_due')} value={money(balance)} valueColor={balance > 0 ? '#E05E49' : '#14A86F'} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('sales_invoice.items')}</Text>
          {lines.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.item_name}</Text>
                <Text style={styles.itemMeta} allowFontScaling={false}>{item.quantity} {item.unit} x {money(item.rate)}</Text>
              </View>
              <Text style={styles.itemAmount} allowFontScaling={false}>{money(item.line_total)}</Text>
            </View>
          ))}
          {!lines.length ? <Text style={styles.noteText} allowFontScaling={false}>No items saved for this invoice.</Text> : null}
          {document.notes ? <Text style={styles.noteText} allowFontScaling={false}>{document.notes}</Text> : null}
        </View>
      </ScrollView>

      <View style={styles.bottomActions}>
        <ActionButton icon="create-outline" label={t('sales_invoice.actions.edit')} onPress={editSale} />
        <ActionButton icon="trash-outline" label={t('sales_invoice.actions.delete')} danger onPress={() => setConfirmDelete(true)} />
        <ActionButton icon="print-outline" label={t('sales_invoice.actions.print_invoice')} onPress={() => exportAndPrintReport('sales_reports')} />
        <ActionButton icon="share-social-outline" label={t('sales_invoice.actions.share_invoice')} onPress={() => exportAndShareReport('sales_reports', 'pdf')} />
      </View>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sales_invoice.more_options')}</Text>
              {actionRows.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={styles.sheetRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    setMoreVisible(false);
                    setTimeout(item.onPress, 0);
                  }}
                >
                  <Ionicons name={item.icon as any} size={21} color={item.destructive ? '#E05E49' : '#087EA3'} />
                  <Text style={[styles.sheetRowText, item.destructive && styles.dangerText]} allowFontScaling={false}>
                    {t(`sales_invoice.actions.${item.key}`)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle} allowFontScaling={false}>{t('sales_invoice.delete_title')}</Text>
            <Text style={styles.confirmBody} allowFontScaling={false}>{t('sales_invoice.delete_body')}</Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity style={styles.cancelButton} activeOpacity={0.75} onPress={() => setConfirmDelete(false)}>
                <Text style={styles.cancelText} allowFontScaling={false}>{t('sales_invoice.actions.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteButton} activeOpacity={0.75} onPress={handleDelete}>
                <Text style={styles.deleteText} allowFontScaling={false}>{t('sales_invoice.actions.delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function AmountBox({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.amountBox}>
      <Text style={styles.amountLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.amountValue, highlight && styles.balanceValue]} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function InfoRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.infoValue, valueColor ? { color: valueColor } : null]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function ActionButton({ icon, label, danger, onPress }: { icon: string; label: string; danger?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.actionButton} activeOpacity={0.75} onPress={onPress}>
      <Ionicons name={icon as any} size={21} color={danger ? '#E05E49' : '#087EA3'} />
      <Text style={[styles.actionLabel, danger && styles.dangerText]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

const getSaleStatus = (sale: DocumentRow): SaleStatus => {
  if (sale.payment_status === 'paid') return 'paid';
  if (sale.payment_status === 'partial') return 'partial';
  return 'due';
};

const getPaymentType = (sale?: DocumentRow | null) => {
  if (!sale?.metadata) return 'cash';
  try {
    const metadata = JSON.parse(sale.metadata) as { paymentType?: string };
    return metadata.paymentType || 'cash';
  } catch {
    return 'cash';
  }
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 68,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 21, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#DFF1FF' },
  content: { padding: 14, paddingBottom: 102 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#DFF1FF' },
  emptyText: { color: '#596170', fontSize: 14, fontWeight: '900' },
  heroCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    marginBottom: 12,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  heroNameBlock: { flex: 1, minWidth: 0 },
  customerName: { color: '#273342', fontSize: 19, fontWeight: '900' },
  invoiceMeta: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 5 },
  statusBadge: { minHeight: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  amountGrid: { flexDirection: 'row', gap: 8, marginTop: 18 },
  amountBox: { flex: 1, minHeight: 76, borderRadius: 9, backgroundColor: '#F7FAFD', padding: 10, justifyContent: 'center' },
  amountLabel: { color: '#7D8592', fontSize: 11, fontWeight: '800' },
  amountValue: { color: '#263241', fontSize: 14, fontWeight: '900', marginTop: 8 },
  balanceValue: { color: '#14A86F' },
  receiveButton: {
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: '#BFEBDD',
    backgroundColor: '#F2FFF9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  receiveText: { color: '#0A8F61', fontSize: 13, fontWeight: '900' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 1,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  cardTitle: { color: '#273342', fontSize: 15, fontWeight: '900', marginBottom: 10 },
  infoRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  infoLabel: { color: '#7D8592', fontSize: 12, fontWeight: '800' },
  infoValue: { flex: 1, textAlign: 'right', color: '#273342', fontSize: 13, fontWeight: '900' },
  itemRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { color: '#273342', fontSize: 13, fontWeight: '900' },
  itemMeta: { color: '#8A91A0', fontSize: 11, fontWeight: '700', marginTop: 4 },
  itemAmount: { color: '#273342', fontSize: 13, fontWeight: '900', marginLeft: 12 },
  noteText: { color: '#5F6875', fontSize: 12, fontWeight: '700', marginTop: 10, lineHeight: 18 },
  bottomActions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 74,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E7EDF3',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  actionButton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionLabel: { color: '#087EA3', fontSize: 10, fontWeight: '900' },
  dangerText: { color: '#E05E49' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18 },
  sheetTitle: { color: '#273342', fontSize: 17, fontWeight: '900', marginBottom: 8 },
  sheetRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  sheetRowText: { color: '#273342', fontSize: 14, fontWeight: '800' },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  confirmCard: { width: '100%', borderRadius: 14, backgroundColor: COLORS.white, padding: 18 },
  confirmTitle: { color: '#273342', fontSize: 17, fontWeight: '900', lineHeight: 24 },
  confirmBody: { color: '#687080', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 8 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelButton: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F4F7' },
  deleteButton: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E94D4D' },
  cancelText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  deleteText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
});
