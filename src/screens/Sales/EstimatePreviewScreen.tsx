import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { BusinessLogo } from '../../components/BusinessIdentity';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';
import { DocumentLineRow, DocumentRow, getDocumentById } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';
import { shareDocumentInvoice, printDocumentInvoice } from '../../services/InvoicePrintService';

type PreviewMode = 'regular' | 'thermal';

export default function EstimatePreviewScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const estimateId = route?.params?.estimateId as string | undefined;
  const [estimate, setEstimate] = useState<{ document: DocumentRow; lines: DocumentLineRow[] } | null>(null);
  const profile = useBusinessProfileStore((state) => state.profile);
  const [mode, setMode] = useState<PreviewMode>('regular');
  const [makeDefault, setMakeDefault] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!companyId || !estimateId) return;
      getDocumentById(companyId, estimateId).then(setEstimate);
    }, [companyId, estimateId]),
  );

  if (!estimate) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={26} color="#3C4655" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} allowFontScaling={false}>{t('estimate_quote.preview')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const document = estimate.document;

  const renderMode = (value: PreviewMode) => {
    const active = mode === value;
    return (
      <TouchableOpacity style={[styles.segmentButton, active && styles.segmentActive]} activeOpacity={0.78} onPress={() => setMode(value)}>
        <Text style={[styles.segmentText, active && styles.segmentTextActive]} allowFontScaling={false}>
          {t(`estimate_quote.${value}`)}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={26} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('estimate_quote.preview')}</Text>
        <TouchableOpacity
          style={styles.headerIcon}
          activeOpacity={0.75}
          onPress={() => {
            if (companyId && estimate?.document?.id) {
              void printDocumentInvoice(companyId, estimate.document.id);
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

        <Text style={styles.themeTitle} allowFontScaling={false}>{t('estimate_quote.tally_theme')}</Text>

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

            <Text style={styles.documentTitle} allowFontScaling={false}>{t('estimate_quote.title')}</Text>

            <View style={styles.infoGrid}>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel} allowFontScaling={false}>{t('estimate_quote.estimate_for')}</Text>
                <Text style={styles.infoValue} numberOfLines={2} allowFontScaling={false}>{document.party_name || 'Walk-in Customer'}</Text>
              </View>
              <View style={styles.infoCell}>
                <Text style={styles.infoLabel} allowFontScaling={false}>{t('estimate_quote.estimate_details')}</Text>
                <Text style={styles.infoValue} allowFontScaling={false}>No: {document.invoice_no}</Text>
                <Text style={styles.infoValue} allowFontScaling={false}>Date: {formatShortDate(document.invoice_date)}</Text>
              </View>
            </View>

            <View style={styles.tableHeader}>
              <Text style={[styles.tableHead, styles.nameCol]} allowFontScaling={false}>#</Text>
              <Text style={[styles.tableHead, styles.itemCol]} allowFontScaling={false}>{t('sales_invoice.items')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.qty')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.rate')}</Text>
              <Text style={styles.tableHead} allowFontScaling={false}>{t('sales_invoice.total')}</Text>
            </View>

            {estimate.lines.map((item, index) => (
              <View key={item.id} style={styles.tableRow}>
                <Text style={[styles.tableValue, styles.nameCol]} allowFontScaling={false}>{index + 1}</Text>
                <Text style={[styles.tableValue, styles.itemCol]} numberOfLines={1} allowFontScaling={false}>{item.item_name}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{item.quantity} {item.unit}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.rate).toLocaleString('en-US')}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.line_total).toLocaleString('en-US')}</Text>
              </View>
            ))}

            <View style={styles.totalBlock}>
              <TotalRow label={t('estimate_quote.total_amount')} value={money(document.total)} />
              <TotalRow label={t('estimate_quote.balance')} value={money(document.balance_due)} />
            </View>

            <View style={styles.termsBox}>
              <Text style={styles.termsTitle} allowFontScaling={false}>{t('estimate_quote.terms_title')}</Text>
              <Text style={styles.termText} allowFontScaling={false}>{document.notes || t('estimate_quote.add_note_placeholder')}</Text>
            </View>

            <View style={styles.signatureBox}>
              <Text style={styles.signatureText} allowFontScaling={false}>{t('estimate_quote.signature')}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.defaultRow} activeOpacity={0.75} onPress={() => setMakeDefault((current) => !current)}>
          <View style={[styles.checkbox, makeDefault && styles.checkboxActive]}>
            {makeDefault ? <Ionicons name="checkmark" size={16} color={COLORS.white} /> : null}
          </View>
          <Text style={styles.defaultText} allowFontScaling={false}>{t('sales_invoice.make_default')}</Text>
        </TouchableOpacity>

        <View style={styles.shareCard}>
          <TouchableOpacity
            style={styles.shareFab}
            activeOpacity={0.82}
            onPress={() => {
              if (companyId && estimate?.document?.id) {
                void shareDocumentInvoice(companyId, estimate.document.id);
              }
            }}
          >
            <Ionicons name="share-social" size={25} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.shareHint} allowFontScaling={false}>{t('estimate_quote.preview_hint')}</Text>
        </View>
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
  infoCell: { flex: 1, minHeight: 54, padding: 7, borderRightWidth: 1, borderRightColor: '#9CA6B2' },
  infoLabel: { color: '#596170', fontSize: 9, fontWeight: '900', marginBottom: 4 },
  infoValue: { color: '#273342', fontSize: 9, fontWeight: '800' },
  tableHeader: { flexDirection: 'row', minHeight: 32, alignItems: 'center', borderWidth: 1, borderColor: '#9CA6B2' },
  tableRow: { flexDirection: 'row', minHeight: 32, alignItems: 'center', borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#C8CED6' },
  tableHead: { flex: 1, color: '#273342', fontSize: 8, fontWeight: '900', textAlign: 'right', paddingHorizontal: 4 },
  tableValue: { flex: 1, color: '#273342', fontSize: 8, fontWeight: '800', textAlign: 'right', paddingHorizontal: 4 },
  nameCol: { flex: 0.34, textAlign: 'center' },
  itemCol: { flex: 1.4, textAlign: 'left' },
  totalBlock: { marginTop: 10, marginLeft: '52%', borderWidth: 1, borderColor: '#9CA6B2' },
  totalRow: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: '#DDE2E8' },
  totalLabel: { color: '#596170', fontSize: 9, fontWeight: '900' },
  totalValue: { color: COLORS.textDark, fontSize: 9, fontWeight: '900' },
  termsBox: { marginTop: 12, borderWidth: 1, borderColor: '#DDE2E8', padding: 8 },
  termsTitle: { color: COLORS.textDark, fontSize: 10, fontWeight: '900', marginBottom: 4 },
  termText: { color: '#596170', fontSize: 8, fontWeight: '700', lineHeight: 13 },
  signatureBox: { marginTop: 18, alignSelf: 'flex-end', width: 180, minHeight: 70, borderWidth: 1, borderColor: '#9CA6B2', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10 },
  signatureText: { color: COLORS.textDark, fontSize: 9, fontWeight: '900' },
  defaultRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: COLORS.white, borderRadius: 10, padding: 14 },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: '#AEB6C0', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  checkboxActive: { backgroundColor: '#087EA3', borderColor: '#087EA3' },
  defaultText: { color: '#4E5866', fontSize: 13, fontWeight: '800' },
  shareCard: { alignItems: 'center', marginTop: 16, marginBottom: 6 },
  shareFab: { width: 66, height: 66, borderRadius: 33, backgroundColor: '#F6AA2E', alignItems: 'center', justifyContent: 'center', elevation: 4 },
  shareHint: { color: '#596170', fontSize: 13, fontWeight: '800', marginTop: 14, textAlign: 'center' },
});
