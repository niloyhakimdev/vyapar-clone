import React, { useCallback, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DocumentLineRow, DocumentRow, convertDocument, getDocumentById, softDeleteDocument } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type SaleOrderDetail = { document: DocumentRow; lines: DocumentLineRow[] };

export default function SaleOrderDetailScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const orderId = route?.params?.orderId as string | undefined;
  const [order, setOrder] = useState<SaleOrderDetail | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!companyId || !orderId) {
        setOrder(null);
        return;
      }
      getDocumentById(companyId, orderId)
        .then(setOrder)
        .catch(() => setOrder(null));
    }, [companyId, orderId]),
  );

  if (!order) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{t('sale_order.title')}</Text>
        </View>
        <View style={styles.emptyState}>
          <Text style={styles.noteText} allowFontScaling={false}>Sale order not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const document = order.document;
  const lines = order.lines;
  const paymentType = readMetadataString(document.metadata, 'paymentType') || 'cash';
  const editOrder = () => navigation.navigate('SaleOrder', { orderId: document.id });
  const openPreview = () => navigation.navigate('SaleOrderPreview', { orderId: document.id });
  const convert = async () => {
    if (!companyId) return;
    const sale = await convertDocument(companyId, document.id, 'sale', userId);
    navigation.navigate('InvoicePreview', { invoiceId: sale?.document.id });
  };
  const remove = async () => {
    if (!companyId) return;
    await softDeleteDocument(companyId, document.id, userId);
    setConfirmDelete(false);
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{t('sale_order.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={openPreview}>
          <Ionicons name="share-social-outline" size={23} color="#8A91A0" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setMoreVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={23} color="#8A91A0" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <InfoTop label={t('sale_order.order_no')} value={document.invoice_no} />
          <View style={styles.topDivider} />
          <InfoTop label={t('sale_order.date')} value={formatDate(document.invoice_date)} />
        </View>

        <View style={styles.customerSection}>
          <Text style={styles.balanceIndicator} allowFontScaling={false}>{t('sale_order.party_balance')}: {money(document.balance_due)}</Text>
          <View style={styles.fieldBox}>
            <Text style={styles.floatingLabel} allowFontScaling={false}>{t('sale_order.customer_name_required')}</Text>
            <Text style={styles.fieldText} numberOfLines={1} allowFontScaling={false}>{document.party_name || 'Walk-in Customer'}</Text>
          </View>
          <View style={styles.fieldBox}>
            <Text style={styles.floatingLabel} allowFontScaling={false}>{t('sale_order.due_date')}</Text>
            <Text style={styles.fieldText} numberOfLines={1} allowFontScaling={false}>{formatDate(document.due_date || document.invoice_date)}</Text>
          </View>
        </View>

        <View style={styles.amountPanel}>
          <AmountRow label={t('sale_order.total_amount')} value={money(document.total)} />
          <AmountRow label={t('sale_order.advance_amount')} value={money(document.paid_amount)} />
          <AmountRow label={t('sale_order.balance_due')} value={money(document.balance_due)} highlight />
          {document.status !== 'converted' ? (
            <TouchableOpacity style={styles.convertButton} activeOpacity={0.78} onPress={convert}>
              <Ionicons name="swap-horizontal-outline" size={19} color="#087EA3" />
              <Text style={styles.convertText} allowFontScaling={false}>{t('sale_order.convert_to_sale')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.paymentRow}>
            <Text style={styles.sectionLabel} allowFontScaling={false}>{t('sale_order.payment_type')}</Text>
            <View style={styles.paymentValue}>
              <MaterialCommunityIcons name="cash" size={22} color="#17A56B" />
              <Text style={styles.paymentText} allowFontScaling={false}>{t(`sale_order.payment.${paymentType}`)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('sale_order.select_items')}</Text>
          {lines.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.item_name}</Text>
                <Text style={styles.itemMeta} allowFontScaling={false}>{item.quantity} {item.unit} x {money(item.rate)}</Text>
              </View>
              <Text style={styles.itemAmount} allowFontScaling={false}>{money(item.line_total)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.noteBox}>
          <Text style={styles.floatingLabel} allowFontScaling={false}>{t('sale_order.description')}</Text>
          <Text style={styles.noteText} allowFontScaling={false}>{document.notes || t('sale_order.add_note_placeholder')}</Text>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.deleteButton} activeOpacity={0.82} onPress={() => setConfirmDelete(true)}>
          <Text style={styles.deleteButtonText} allowFontScaling={false}>{t('sale_order.delete')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.editButton} activeOpacity={0.82} onPress={editOrder}>
          <Text style={styles.editButtonText} allowFontScaling={false}>{t('sale_order.edit')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale_order.more_options')}</Text>
              {[
                ['share', 'share-social-outline', openPreview],
                ['print', 'print-outline', openPreview],
                ['convert_to_sale', 'swap-horizontal-outline', convert],
                ['delete', 'trash-outline', () => setConfirmDelete(true)],
              ].map(([key, icon, action]) => (
                <TouchableOpacity key={key as string} style={styles.sheetRow} activeOpacity={0.75} onPress={() => { setMoreVisible(false); setTimeout(action as () => void, 0); }}>
                  <Ionicons name={icon as any} size={21} color={key === 'delete' ? COLORS.danger : '#087EA3'} />
                  <Text style={[styles.sheetRowText, key === 'delete' && styles.dangerText]} allowFontScaling={false}>{t(`sale_order.${key}`)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={confirmDelete} transparent animationType="fade" onRequestClose={() => setConfirmDelete(false)}>
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle} allowFontScaling={false}>{t('sale_order.delete_title')}</Text>
            <Text style={styles.confirmBody} allowFontScaling={false}>{t('sale_order.delete_body')}</Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity style={styles.cancelConfirm} onPress={() => setConfirmDelete(false)}>
                <Text style={styles.cancelText} allowFontScaling={false}>{t('sale_order.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteConfirm} onPress={remove}>
                <Text style={styles.confirmDeleteText} allowFontScaling={false}>{t('sale_order.delete')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoTop({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.topField}>
      <Text style={styles.topLabel} allowFontScaling={false}>{label}</Text>
      <View style={styles.topValueRow}>
        <Text style={styles.topValue} allowFontScaling={false}>{value}</Text>
        <Ionicons name="chevron-down" size={15} color="#969BA7" />
      </View>
    </View>
  );
}

function AmountRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.amountRow}>
      <Text style={[styles.amountLabel, highlight && styles.balanceLabel]} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.amountValue, highlight && styles.balanceValue]} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatDate(value?: string | null) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return value || '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  return `${day} ${month}, ${String(date.getFullYear()).slice(2)}`;
}

function readMetadataString(metadata: string | null | undefined, key: string) {
  if (!metadata) return '';
  try {
    const parsed = JSON.parse(metadata) as Record<string, unknown>;
    return typeof parsed[key] === 'string' ? parsed[key] as string : '';
  } catch {
    return '';
  }
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 20, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#F4F5F7' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F4F5F7' },
  content: { paddingBottom: 92 },
  topRow: { minHeight: 94, flexDirection: 'row', backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 16, alignItems: 'center' },
  topField: { flex: 1 },
  topLabel: { color: '#8A909C', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  topValueRow: { flexDirection: 'row', alignItems: 'center' },
  topValue: { color: COLORS.textDark, fontSize: 15, fontWeight: '900', marginRight: 8 },
  topDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 28 },
  customerSection: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingTop: 60, paddingBottom: 18 },
  balanceIndicator: { position: 'absolute', right: 30, top: 26, color: '#D85B4B', fontSize: 12, fontWeight: '800' },
  fieldBox: { minHeight: 58, borderWidth: 1.3, borderColor: '#8F99A6', borderRadius: 6, justifyContent: 'center', paddingHorizontal: 18, marginBottom: 20 },
  floatingLabel: { position: 'absolute', left: 14, top: -10, zIndex: 3, backgroundColor: COLORS.white, color: '#8A909C', fontSize: 12, fontWeight: '800', paddingHorizontal: 5 },
  fieldText: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 30, paddingVertical: 24 },
  amountRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  amountValue: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  balanceLabel: { color: '#19A875' },
  balanceValue: { color: '#19A875' },
  convertButton: { height: 44, borderRadius: 22, backgroundColor: '#EAF6FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18 },
  convertText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 18, marginTop: 16 },
  paymentRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#596170', fontSize: 14, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  card: { backgroundColor: COLORS.white, marginTop: 16, paddingHorizontal: 30, paddingVertical: 18 },
  cardTitle: { color: COLORS.textDark, fontSize: 15, fontWeight: '900', marginBottom: 10 },
  itemRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { color: '#273342', fontSize: 13, fontWeight: '900' },
  itemMeta: { color: '#8A91A0', fontSize: 11, fontWeight: '700', marginTop: 4 },
  itemAmount: { color: '#273342', fontSize: 13, fontWeight: '900', marginLeft: 12 },
  noteBox: { minHeight: 118, backgroundColor: COLORS.white, marginTop: 16, marginHorizontal: 30, borderWidth: 1.2, borderColor: '#9FA6B0', borderRadius: 6, paddingHorizontal: 14, paddingTop: 28 },
  noteText: { color: '#596170', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#DDE2E8', backgroundColor: COLORS.white },
  deleteButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  editButton: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D86D9' },
  deleteButtonText: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  editButtonText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18 },
  sheetTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900', marginBottom: 8 },
  sheetRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  sheetRowText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  dangerText: { color: COLORS.danger },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  confirmCard: { width: '100%', borderRadius: 14, backgroundColor: COLORS.white, padding: 18 },
  confirmTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  confirmBody: { color: '#687080', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 8 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelConfirm: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F4F7' },
  deleteConfirm: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.danger },
  cancelText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  confirmDeleteText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
});
