import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { deletePayment, getPaymentById, PaymentRow } from '../../services/PaymentService';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PaymentInDetailsScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const paymentId = route?.params?.paymentId as string | undefined;
  const [payment, setPayment] = useState<PaymentRow | null>(null);
  const [moreVisible, setMoreVisible] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !paymentId) {
        setPayment(null);
        return undefined;
      }
      getPaymentById(companyId, paymentId)
        .then((row) => {
          if (active) setPayment(row);
        })
        .catch((error) => {
          console.warn('Failed to load payment in details', error);
          if (active) setPayment(null);
        });
      return () => {
        active = false;
      };
    }, [companyId, paymentId]),
  );

  const editPayment = () => payment && navigation.navigate('PaymentIn', { customer: { id: payment.party_id, name: payment.party_name, balance: 0 } });
  const handleDelete = async () => {
    if (!companyId || !payment) return;
    try {
      await deletePayment(companyId, payment.id);
      setConfirmDelete(false);
      navigation.goBack();
    } catch (error) {
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const actions = [
    { key: 'share_receipt', icon: 'share-social-outline', onPress: () => exportAndShareReport('cashflow_reports', 'pdf') },
    { key: 'print', icon: 'print-outline', onPress: () => exportAndPrintReport('cashflow_reports') },
    { key: 'download_pdf', icon: 'document-text-outline', onPress: () => exportReport('cashflow_reports', 'pdf') },
    { key: 'delete_entry', icon: 'trash-outline', destructive: true, onPress: () => setConfirmDelete(true) },
  ];

  if (!payment) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} allowFontScaling={false}>{t('payment_in.title')}</Text>
        </View>
        <View style={styles.emptyState}>
          <Text style={styles.noteText} allowFontScaling={false}>Payment not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('payment_in.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => exportAndShareReport('cashflow_reports', 'pdf')}>
          <Ionicons name="share-social-outline" size={23} color="#8A91A0" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setMoreVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={23} color="#8A91A0" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <InfoTop label={t('payment_in.receipt_no')} value={payment.reference_no || payment.id.slice(-5)} />
          <View style={styles.topDivider} />
          <InfoTop label={t('payment_in.date')} value={formatDate(payment.payment_date)} />
        </View>

        <View style={styles.customerSection}>
          <Text style={styles.balanceIndicator} numberOfLines={1} allowFontScaling={false}>
            {payment.invoice_no || t('payment_in.linked_ledger')}
          </Text>
          <View style={styles.fieldBox}>
            <Text style={styles.floatingLabel} allowFontScaling={false}>{t('payment_in.customer_name_required')}</Text>
            <Text style={styles.fieldText} numberOfLines={1} allowFontScaling={false}>{payment.party_name || 'Walk-in Customer'}</Text>
          </View>
        </View>

        <View style={styles.amountPanel}>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel} allowFontScaling={false}>{t('payment_in.received')}</Text>
            <View style={styles.amountValueWrap}>
              <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
              <Text style={styles.amountValue} allowFontScaling={false}>
                {Number(payment.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.paymentRow}>
            <Text style={styles.sectionLabel} allowFontScaling={false}>{t('payment_in.payment_type')}</Text>
            <View style={styles.paymentValue}>
              <MaterialCommunityIcons name="cash" size={22} color="#17A56B" />
              <Text style={styles.paymentText} allowFontScaling={false}>{t(`payment_in.payment.${payment.method}`)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.attachmentSection}>
          <View style={styles.noteBox}>
            <Text style={styles.floatingLabel} allowFontScaling={false}>{t('payment_in.description')}</Text>
            <Text style={styles.noteText} allowFontScaling={false}>{payment.notes || t('payment_in.add_note_placeholder')}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.deleteButton} activeOpacity={0.82} onPress={() => setConfirmDelete(true)}>
          <Text style={styles.deleteButtonText} allowFontScaling={false}>{t('payment_in.actions.delete')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.editButton} activeOpacity={0.82} onPress={editPayment}>
          <Text style={styles.editButtonText} allowFontScaling={false}>{t('payment_in.actions.edit')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('payment_in.more_options')}</Text>
              {actions.map((action) => (
                <TouchableOpacity
                  key={action.key}
                  style={styles.sheetRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    setMoreVisible(false);
                    setTimeout(action.onPress, 0);
                  }}
                >
                  <Ionicons name={action.icon as any} size={21} color={action.destructive ? COLORS.danger : '#087EA3'} />
                  <Text style={[styles.sheetRowText, action.destructive && styles.dangerText]} allowFontScaling={false}>
                    {t(`payment_in.more.${action.key}`)}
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
            <Text style={styles.confirmTitle} allowFontScaling={false}>{t('payment_in.delete_title')}</Text>
            <Text style={styles.confirmBody} allowFontScaling={false}>{t('payment_in.delete_body')}</Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity style={styles.cancelConfirm} activeOpacity={0.75} onPress={() => setConfirmDelete(false)}>
                <Text style={styles.cancelText} allowFontScaling={false}>{t('payment_in.actions.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.deleteConfirm} activeOpacity={0.75} onPress={handleDelete}>
                <Text style={styles.confirmDeleteText} allowFontScaling={false}>{t('payment_in.actions.delete')}</Text>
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

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 21, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#F4F5F7' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingBottom: 92 },
  topRow: {
    minHeight: 94,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: 30,
    paddingVertical: 16,
    alignItems: 'center',
  },
  topField: { flex: 1 },
  topLabel: { color: '#8A909C', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  topValueRow: { flexDirection: 'row', alignItems: 'center' },
  topValue: { color: COLORS.textDark, fontSize: 15, fontWeight: '900', marginRight: 8 },
  topDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 28 },
  customerSection: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingTop: 60, paddingBottom: 32 },
  balanceIndicator: { position: 'absolute', right: 30, top: 26, color: '#D85B4B', fontSize: 12, fontWeight: '800' },
  fieldBox: { minHeight: 58, borderWidth: 1.3, borderColor: '#8F99A6', borderRadius: 6, justifyContent: 'center', paddingHorizontal: 18 },
  floatingLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 3,
    backgroundColor: COLORS.white,
    color: '#8A909C',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 5,
  },
  fieldText: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 30, paddingVertical: 30 },
  amountRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  amountValueWrap: { width: 236, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1.3, borderStyle: 'dashed', borderBottomColor: '#7E8794' },
  takaText: { width: 30, color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  amountValue: { flex: 1, color: COLORS.textDark, fontSize: 16, fontWeight: '900', textAlign: 'right', paddingBottom: 7 },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 22 },
  paymentRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#596170', fontSize: 15, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentText: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  attachmentSection: { backgroundColor: COLORS.white, marginTop: 16, paddingHorizontal: 30, paddingTop: 28, paddingBottom: 34 },
  noteBox: {
    minHeight: 118,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingTop: 28,
  },
  noteText: { color: '#596170', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#DDE2E8',
    backgroundColor: COLORS.white,
  },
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
