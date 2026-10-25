import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { BusinessLogo } from '../../components/BusinessIdentity';
import { getDefaultTax, useSettingsStore } from '../../store/useSettingsStore';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DocumentLineRow, DocumentRow, getDocumentById } from '../../services/DocumentService';
import { showOfflineOnlyMessage } from '../../services/ActionService';
import { printDocumentInvoice, shareDocumentInvoice } from '../../services/InvoicePrintService';

type PreviewMode = 'regular' | 'thermal';
type PreviewDocument = { document: DocumentRow; lines: DocumentLineRow[] };

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function InvoicePreviewScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const invoiceId = (route?.params?.invoiceId ?? route?.params?.saleId) as string | undefined;
  const settings = useSettingsStore((state) => state.settings);
  const profile = useBusinessProfileStore((state) => state.profile);
  const company = settings.company;
  const invoiceSettings = settings.invoice;
  const defaultTax = getDefaultTax(settings);
  const [mode, setMode] = useState<PreviewMode>('regular');
  const [makeDefault, setMakeDefault] = useState(false);
  const [preview, setPreview] = useState<PreviewDocument | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !invoiceId) {
        setPreview(null);
        return undefined;
      }
      getDocumentById(companyId, invoiceId)
        .then((row) => {
          if (active) setPreview(row);
        })
        .catch((error) => {
          console.warn('Failed to load invoice preview', error);
          if (active) setPreview(null);
        });
      return () => {
        active = false;
      };
    }, [companyId, invoiceId]),
  );

  const document = preview?.document;
  const lines = preview?.lines ?? [];
  const taxBreakdownAmount = document && settings.tax.enabled && defaultTax ? (document.total * defaultTax.percentage) / 100 : 0;
  const businessName = profile?.businessName || company.companyName || t('sales_invoice.preview_company');
  const businessMeta = [profile?.address || company.address, profile?.phone1 || company.phoneNumber, profile?.email || company.email].filter(Boolean).join(' | ');

  const renderMode = (value: PreviewMode) => {
    const active = mode === value;
    return (
      <TouchableOpacity
        style={[styles.segmentButton, active && styles.segmentActive]}
        activeOpacity={0.78}
        onPress={() => setMode(value)}
      >
        <Text style={[styles.segmentText, active && styles.segmentTextActive]} allowFontScaling={false}>
          {t(`sales_invoice.${value}`)}
        </Text>
      </TouchableOpacity>
    );
  };

  const handlePrint = async () => {
    if (!companyId || !invoiceId) return;
    try {
      await printDocumentInvoice(companyId, invoiceId);
    } catch (error) {
      console.warn('Print failed', error);
      Alert.alert('Print failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleSharePdf = async () => {
    if (!companyId || !invoiceId) return;
    try {
      await shareDocumentInvoice(companyId, invoiceId);
    } catch (error) {
      console.warn('Share failed', error);
      Alert.alert('Share failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleExportPdf = async () => {
    if (!companyId || !invoiceId) return;
    try {
      await shareDocumentInvoice(companyId, invoiceId);
    } catch (error) {
      console.warn('Export failed', error);
      Alert.alert('Export failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  if (!document) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
            <Ionicons name="close" size={26} color="#3C4655" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.invoice_preview')}</Text>
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="document-text-outline" size={36} color="#7C8592" />
          <Text style={styles.emptyText} allowFontScaling={false}>Invoice not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="close" size={26} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.invoice_preview')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={handlePrint}>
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

        <View style={styles.previewCenter}>
          <View style={[styles.invoicePaper, mode === 'thermal' && styles.thermalPaper]}>
            {invoiceSettings.showLogoOnInvoice ? (
              <View style={styles.logoPreview}>
                <BusinessLogo profile={profile} size={48} />
              </View>
            ) : null}
            <Text style={styles.companyName} allowFontScaling={false}>{businessName}</Text>
            <Text style={styles.companyMeta} allowFontScaling={false}>
              {businessMeta || t('sales_invoice.preview_subtitle')}
            </Text>
            <View style={styles.paperDivider} />

            <PaperRow label={t('sales_invoice.invoice_no')} value={`#${document.invoice_no}`} />
            <PaperRow label={t('sales_invoice.date')} value={formatDate(document.invoice_date)} />
            <PaperRow label={t('sales_invoice.customer')} value={document.party_name || 'Cash Sale'} />

            <View style={styles.itemHeader}>
              <Text style={[styles.tableText, styles.tableName]} allowFontScaling={false}>{t('sales_invoice.items')}</Text>
              <Text style={styles.tableText} allowFontScaling={false}>{t('sales_invoice.qty')}</Text>
              <Text style={styles.tableText} allowFontScaling={false}>{t('sales_invoice.rate')}</Text>
              <Text style={styles.tableText} allowFontScaling={false}>{t('sales_invoice.total')}</Text>
            </View>
            {lines.map((item) => (
              <View key={item.id} style={styles.itemLine}>
                <Text style={[styles.tableValue, styles.tableName]} numberOfLines={1} allowFontScaling={false}>{item.item_name}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.quantity).toLocaleString('en-US')}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.rate).toLocaleString('en-US')}</Text>
                <Text style={styles.tableValue} allowFontScaling={false}>{Number(item.line_total).toLocaleString('en-US')}</Text>
              </View>
            ))}

            <View style={styles.paperDivider} />
            <TotalRow label={t('sales_invoice.total_amount')} value={money(document.total)} />
            {invoiceSettings.showTaxBreakdown && settings.tax.enabled && defaultTax ? (
              <TotalRow label={`${defaultTax.name} (${defaultTax.percentage}%)`} value={money(taxBreakdownAmount)} />
            ) : null}
            <TotalRow label={t('sales_invoice.received_amount')} value={money(document.paid_amount)} />
            <TotalRow label={t('sales_invoice.balance_due')} value={money(document.balance_due)} highlight />

            <Text style={styles.footerNote} allowFontScaling={false}>{invoiceSettings.footerNote || t('sales_invoice.thank_you')}</Text>
            <Text style={styles.footerNote} allowFontScaling={false}>{invoiceSettings.termsAndConditions}</Text>
            {invoiceSettings.showSignature ? <Text style={styles.signatureText} allowFontScaling={false}>Authorized Signature</Text> : null}
          </View>
        </View>

        <View style={styles.shareCard}>
          <Text style={styles.shareTitle} allowFontScaling={false}>{t('sales_invoice.share_transaction')}</Text>
          <View style={styles.shareGrid}>
            <ShareButton icon="image-outline" label={t('sales_invoice.share_as_image')} onPress={() => showOfflineOnlyMessage('Image sharing')} />
            <ShareButton icon="document-text-outline" label={t('sales_invoice.share_as_pdf')} onPress={handleSharePdf} />
          </View>
          <TouchableOpacity style={styles.defaultRow} activeOpacity={0.75} onPress={() => setMakeDefault((current) => !current)}>
            <View style={[styles.checkbox, makeDefault && styles.checkboxActive]}>
              {makeDefault ? <Ionicons name="checkmark" size={16} color={COLORS.white} /> : null}
            </View>
            <Text style={styles.defaultText} allowFontScaling={false}>{t('sales_invoice.make_default')}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.shareCard}>
          <Text style={styles.shareTitle} allowFontScaling={false}>{t('sales_invoice.share_methods')}</Text>
          <View style={styles.methodRow}>
            {[
              ['whatsapp', 'logo-whatsapp', '#13A66B', handleSharePdf],
              ['messenger', 'chatbubble-ellipses-outline', '#087EA3', handleSharePdf],
              ['gmail', 'mail-outline', '#E05E49', handleSharePdf],
              ['bluetooth', 'bluetooth-outline', '#687080', handleSharePdf],
              ['pdf_export', 'file-pdf-box', '#E14D45', handleExportPdf],
            ].map(([key, icon, color, onPress]) => (
              <TouchableOpacity key={String(key)} style={styles.methodItem} activeOpacity={0.78} onPress={onPress as () => void}>
                {key === 'pdf_export' ? (
                  <MaterialCommunityIcons name={icon as any} size={22} color={String(color)} />
                ) : (
                  <Ionicons name={icon as any} size={22} color={String(color)} />
                )}
                <Text style={styles.methodText} numberOfLines={1} allowFontScaling={false}>{t(`sales_invoice.actions.${key}`)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PaperRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.paperRow}>
      <Text style={styles.paperLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.paperValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function TotalRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.totalRow}>
      <Text style={styles.totalLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.totalValue, highlight && styles.totalHighlight]} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function ShareButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.shareButton} activeOpacity={0.78} onPress={onPress}>
      <Ionicons name={icon as any} size={21} color="#087EA3" />
      <Text style={styles.shareButtonText} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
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
    height: 68,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 20, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#EAF6FF' },
  content: { padding: 16, paddingBottom: 24 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#EAF6FF' },
  emptyText: { color: '#596170', fontSize: 14, fontWeight: '900' },
  segmentWrap: {
    height: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#087EA3',
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 18,
  },
  segmentButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#087EA3' },
  segmentText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  segmentTextActive: { color: COLORS.white },
  previewCenter: { alignItems: 'center', marginBottom: 16 },
  invoicePaper: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 18,
    elevation: 3,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  thermalPaper: { width: 270, borderRadius: 6, paddingHorizontal: 14 },
  logoPreview: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#EAF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  companyName: { color: '#273342', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  companyMeta: { color: '#7D8592', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  paperDivider: { height: 1, backgroundColor: '#E7EDF3', marginVertical: 12 },
  paperRow: { minHeight: 28, flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  paperLabel: { color: '#7D8592', fontSize: 11, fontWeight: '800' },
  paperValue: { flex: 1, textAlign: 'right', color: '#273342', fontSize: 12, fontWeight: '900' },
  itemHeader: { flexDirection: 'row', minHeight: 32, alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#E7EDF3' },
  itemLine: { flexDirection: 'row', minHeight: 34, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F1F4F7' },
  tableName: { flex: 1.5, textAlign: 'left' },
  tableText: { flex: 0.8, color: '#7D8592', fontSize: 10, fontWeight: '900', textAlign: 'right' },
  tableValue: { flex: 0.8, color: '#273342', fontSize: 10, fontWeight: '800', textAlign: 'right' },
  totalRow: { minHeight: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { color: '#687080', fontSize: 12, fontWeight: '800' },
  totalValue: { color: '#273342', fontSize: 13, fontWeight: '900' },
  totalHighlight: { color: '#14A86F' },
  footerNote: { color: '#7D8592', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 14 },
  signatureText: { alignSelf: 'flex-end', color: '#273342', fontSize: 11, fontWeight: '900', marginTop: 16, borderTopWidth: 1, borderTopColor: '#9AA1AD', paddingTop: 5 },
  shareCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  shareTitle: { color: '#273342', fontSize: 15, fontWeight: '900', marginBottom: 12 },
  shareGrid: { flexDirection: 'row', gap: 10 },
  shareButton: { flex: 1, height: 48, borderRadius: 10, backgroundColor: '#EDF8FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shareButtonText: { color: '#087EA3', fontSize: 12, fontWeight: '900' },
  defaultRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: '#AEB6C0', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  checkboxActive: { backgroundColor: '#087EA3', borderColor: '#087EA3' },
  defaultText: { color: '#4E5866', fontSize: 13, fontWeight: '800' },
  methodRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  methodItem: { flex: 1, alignItems: 'center', gap: 6 },
  methodText: { color: '#596170', fontSize: 9, fontWeight: '800', textAlign: 'center' },
});
