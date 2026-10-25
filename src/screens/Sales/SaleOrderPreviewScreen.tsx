import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { BusinessLogo } from '../../components/BusinessIdentity';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DocumentLineRow, DocumentRow, getDocumentById } from '../../services/DocumentService';
import { printDocumentInvoice, shareDocumentInvoice } from '../../services/InvoicePrintService';

type PreviewMode = 'regular' | 'thermal';
type SaleOrderPreview = { document: DocumentRow; lines: DocumentLineRow[] };

export default function SaleOrderPreviewScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const orderId = route?.params?.orderId as string | undefined;
  const profile = useBusinessProfileStore((state) => state.profile);
  const [mode, setMode] = useState<PreviewMode>('regular');
  const [preview, setPreview] = useState<SaleOrderPreview | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!companyId || !orderId) {
        setPreview(null);
        return;
      }
      getDocumentById(companyId, orderId)
        .then(setPreview)
        .catch(() => setPreview(null));
    }, [companyId, orderId]),
  );

  const order = preview?.document;
  const lines = preview?.lines ?? [];

  const renderMode = (value: PreviewMode) => {
    const active = mode === value;
    return (
      <TouchableOpacity style={[styles.segmentButton, active && styles.segmentActive]} activeOpacity={0.78} onPress={() => setMode(value)}>
        <Text style={[styles.segmentText, active && styles.segmentTextActive]} allowFontScaling={false}>{t(`sale_order.${value}`)}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={26} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sale_order.preview')}</Text>
        <TouchableOpacity
          style={styles.headerIcon}
          activeOpacity={0.75}
          onPress={() => {
            if (companyId && order?.id) {
              void printDocumentInvoice(companyId, order.id);
            }
          }}
        >
          <Ionicons name="print-outline" size={24} color="#687080" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.navigate('InvoiceSettings')}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.segmentWrap}>
          {renderMode('regular')}
          {renderMode('thermal')}
        </View>

        <Text style={styles.themeTitle} allowFontScaling={false}>{t('sale_order.tally_theme')}</Text>

        <View style={styles.previewCenter}>
          <View style={[styles.paper, mode === 'thermal' && styles.thermalPaper]}>
            <View style={styles.companyBox}>
              <View style={styles.logoBox}>
                <BusinessLogo profile={profile} size={44} />
              </View>
              <View style={styles.companyInfo}>
                <Text style={styles.companyName} allowFontScaling={false}>{profile?.businessName || 'My Business'}</Text>
                <Text style={styles.companyMeta} allowFontScaling={false}>{[profile?.phone1, profile?.email].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>

            <Text style={styles.documentTitle} allowFontScaling={false}>{t('sale_order.title')}</Text>

            <View style={styles.infoGrid}>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel} allowFontScaling={false}>{t('sale_order.order_from')}</Text>
                <Text style={styles.infoValue} numberOfLines={2} allowFontScaling={false}>{order?.party_name || 'Walk-in Customer'}</Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel} allowFontScaling={false}>{t('sale_order.order_details')}</Text>
                <Text style={styles.infoValue} allowFontScaling={false}>No: {order?.invoice_no || '-'}</Text>
                <Text style={styles.infoValue} allowFontScaling={false}>Date: {formatDate(order?.invoice_date)}</Text>
                <Text style={styles.infoValue} allowFontScaling={false}>Due: {formatDate(order?.due_date || order?.invoice_date)}</Text>
              </View>
            </View>

            <View style={styles.tableHeader}>
              <Text style={[styles.tableHead, styles.nameCol]} allowFontScaling={false}>#</Text>
              <Text style={[styles.tableHead, styles.itemCol]} allowFontScaling={false}>{t('sales_invoice.items')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.qty')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.rate')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.total')}</Text>
            </View>

            {lines.map((item, index) => (
              <View key={item.id} style={styles.tableRow}>
                <Text style={[styles.tableValue, styles.nameCol]} allowFontScaling={false}>{index + 1}</Text>
                <Text style={[styles.tableValue, styles.itemCol]} numberOfLines={1} allowFontScaling={false}>{item.item_name}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{item.quantity} {item.unit}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.rate).toLocaleString('en-US')}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.line_total).toLocaleString('en-US')}</Text>
              </View>
            ))}

            <View style={styles.totalBlock}>
              <TotalRow label={t('sale_order.total_amount')} value={money(order?.total ?? 0)} />
              <TotalRow label={t('sale_order.advance_amount')} value={money(order?.paid_amount ?? 0)} />
              <TotalRow label={t('sale_order.balance_due')} value={money(order?.balance_due ?? 0)} />
            </View>

            <View style={styles.signatureBox}>
              <Text style={styles.signatureText} allowFontScaling={false}>{t('sale_order.signature')}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={styles.shareFab}
          activeOpacity={0.82}
          onPress={() => {
            if (companyId && order?.id) {
              void shareDocumentInvoice(companyId, order.id);
            }
          }}
        >
          <Ionicons name="share-social" size={25} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.shareHint} allowFontScaling={false}>{t('sale_order.preview_hint')}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalRow}>
      <Text style={styles.totalLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.totalValue} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' });
  return `${day} ${month}, ${String(date.getFullYear()).slice(2)}`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#E7EDF3', backgroundColor: COLORS.white },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 20, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#F4F5F7' },
  content: { padding: 16, paddingBottom: 28 },
  segmentWrap: { height: 44, borderRadius: 9, borderWidth: 1, borderColor: '#087EA3', backgroundColor: COLORS.white, flexDirection: 'row', overflow: 'hidden', marginBottom: 18 },
  segmentButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#087EA3' },
  segmentText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  segmentTextActive: { color: COLORS.white },
  themeTitle: { color: COLORS.textDark, fontSize: 20, fontWeight: '900', marginBottom: 12 },
  previewCenter: { alignItems: 'center' },
  paper: { width: '100%', minHeight: 560, backgroundColor: COLORS.white, borderRadius: 10, padding: 14, elevation: 3 },
  thermalPaper: { width: 280, minHeight: 520, borderRadius: 6, paddingHorizontal: 12 },
  documentTitle: { color: COLORS.textDark, fontSize: 14, fontWeight: '900', textAlign: 'center', marginBottom: 8 },
  companyBox: { flexDirection: 'row', borderWidth: 1, borderColor: '#9CA6B2', marginBottom: 8 },
  logoBox: { width: 74, height: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F3F6', borderRightWidth: 1, borderRightColor: '#9CA6B2' },
  logoText: { color: '#687080', fontSize: 11, fontWeight: '900' },
  companyInfo: { flex: 1, padding: 9, backgroundColor: '#EAF6FF' },
  companyName: { color: '#273342', fontSize: 12, fontWeight: '900' },
  companyMeta: { color: '#596170', fontSize: 8, fontWeight: '700', marginTop: 4 },
  infoGrid: { flexDirection: 'row', borderWidth: 1, borderColor: '#9CA6B2', borderBottomWidth: 0 },
  infoCell: { flex: 1, minHeight: 62, padding: 7, borderRightWidth: 1, borderRightColor: '#9CA6B2' },
  infoLabel: { color: '#596170', fontSize: 9, fontWeight: '900', marginBottom: 4 },
  infoValue: { color: '#273342', fontSize: 9, fontWeight: '800', marginTop: 2 },
  tableHeader: { flexDirection: 'row', minHeight: 32, alignItems: 'center', borderWidth: 1, borderColor: '#9CA6B2' },
  tableRow: { flexDirection: 'row', minHeight: 32, alignItems: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#C8CED6' },
  tableHead: { flex: 1, color: '#273342', fontSize: 8, fontWeight: '900', textAlign: 'right', paddingHorizontal: 4 },
  tableValue: { flex: 1, color: '#273342', fontSize: 8, fontWeight: '800', textAlign: 'right', paddingHorizontal: 4 },
  nameCol: { flex: 0.34, textAlign: 'center' },
  itemCol: { flex: 1.4, textAlign: 'left' },
  totalBlock: { marginTop: 10, marginLeft: '52%', borderWidth: 1, borderColor: '#9CA6B2' },
  totalRow: { minHeight: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#DDE2E8' },
  totalLabel: { color: '#596170', fontSize: 9, fontWeight: '900' },
  totalValue: { color: COLORS.textDark, fontSize: 9, fontWeight: '900' },
  signatureBox: { marginTop: 18, alignSelf: 'flex-end', width: 180, minHeight: 70, borderWidth: 1, borderColor: '#9CA6B2', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10 },
  signatureText: { color: COLORS.textDark, fontSize: 9, fontWeight: '900' },
  shareFab: { alignSelf: 'center', marginTop: 18, width: 66, height: 66, borderRadius: 33, backgroundColor: '#F6AA2E', alignItems: 'center', justifyContent: 'center', elevation: 4 },
  shareHint: { color: '#596170', fontSize: 13, fontWeight: '800', marginTop: 14, textAlign: 'center' },
});
