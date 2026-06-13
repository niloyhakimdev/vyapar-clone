import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';

type SettingsTab = 'regular' | 'thermal';

const regularThemes = ['tally_theme', 'modern_theme', 'minimal_theme'];
const printerSettings = [
  ['print_text_size', 'medium'],
  ['page_size', 'a4'],
  ['orientation', 'portrait'],
];
const headerSettings = ['logo', 'company_name', 'address', 'phone', 'email'];
const footerSettings = ['print_description', 'terms_conditions', 'signature_text', 'payment_mode', 'acknowledgement', 'page_numbers'];
const otherSettings = ['amount_words', 'received_by', 'delivered_by'];
const thermalSettings = ['compact_mode', 'auto_cut_spacing', 'qr_code', 'barcode', 'footer_note'];

export default function InvoiceSettingsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SettingsTab>('regular');
  const [thermalSize, setThermalSize] = useState('paper_80');
  const [enabled, setEnabled] = useState<Record<string, boolean>>({
    logo: true,
    company_name: true,
    address: true,
    phone: true,
    email: false,
    print_description: true,
    terms_conditions: true,
    signature_text: true,
    payment_mode: false,
    acknowledgement: false,
    page_numbers: true,
    amount_words: true,
    received_by: true,
    delivered_by: true,
    compact_mode: true,
    auto_cut_spacing: true,
    qr_code: false,
    barcode: false,
    footer_note: true,
  });

  const toggle = (key: string) => setEnabled((current) => ({ ...current, [key]: !current[key] }));

  const renderTab = (value: SettingsTab) => {
    const active = tab === value;
    return (
      <TouchableOpacity style={[styles.tabButton, active && styles.tabActive]} activeOpacity={0.78} onPress={() => setTab(value)}>
        <Text style={[styles.tabText, active && styles.tabTextActive]} allowFontScaling={false}>{t(`sales_invoice.${value}`)}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sales_invoice.invoice_settings')}</Text>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.tabs}>
          {renderTab('regular')}
          {renderTab('thermal')}
        </View>

        {tab === 'regular' ? (
          <>
            <Section title={t('sales_invoice.themes')}>
              {regularThemes.map((key) => <OptionRow key={key} label={t(`sales_invoice.settings.${key}`)} value={key === 'modern_theme' ? t('sales_invoice.settings.selected') : ''} />)}
            </Section>

            <Section title={t('sales_invoice.printer_settings')}>
              {printerSettings.map(([key, value]) => <OptionRow key={key} label={t(`sales_invoice.settings.${key}`)} value={t(`sales_invoice.settings.${value}`)} />)}
            </Section>

            <Section title={t('sales_invoice.company_header')}>
              {headerSettings.map((key) => <ToggleRow key={key} label={t(`sales_invoice.settings.${key}`)} value={!!enabled[key]} onChange={() => toggle(key)} />)}
            </Section>

            <Section title={t('sales_invoice.footer')}>
              {footerSettings.map((key) => <ToggleRow key={key} label={t(`sales_invoice.settings.${key}`)} value={!!enabled[key]} onChange={() => toggle(key)} />)}
            </Section>

            <Section title={t('sales_invoice.other')}>
              {otherSettings.map((key) => <ToggleRow key={key} label={t(`sales_invoice.settings.${key}`)} value={!!enabled[key]} onChange={() => toggle(key)} />)}
            </Section>
          </>
        ) : (
          <>
            <Section title={t('sales_invoice.thermal_paper')}>
              {['paper_58', 'paper_80'].map((key) => (
                <TouchableOpacity key={key} style={styles.radioRow} activeOpacity={0.75} onPress={() => setThermalSize(key)}>
                  <View style={[styles.radio, thermalSize === key && styles.radioActive]}>
                    {thermalSize === key ? <View style={styles.radioDot} /> : null}
                  </View>
                  <Text style={styles.rowLabel} allowFontScaling={false}>{t(`sales_invoice.settings.${key}`)}</Text>
                </TouchableOpacity>
              ))}
            </Section>

            <Section title={t('sales_invoice.thermal')}>
              {thermalSettings.map((key) => <ToggleRow key={key} label={t(`sales_invoice.settings.${key}`)} value={!!enabled[key]} onChange={() => toggle(key)} />)}
            </Section>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} allowFontScaling={false}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function OptionRow({ label, value }: { label: string; value?: string }) {
  return (
    <TouchableOpacity
      style={styles.optionRow}
      activeOpacity={0.75}
      onPress={() => Alert.alert('Invoice settings', `${label}${value ? `: ${value}` : ''} is shown from saved local invoice preferences.`)}
    >
      <Text style={styles.rowLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.optionValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
      <Ionicons name="chevron-forward" size={18} color="#9AA1AD" />
    </TouchableOpacity>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: () => void }) {
  return (
    <View style={styles.optionRow}>
      <Text style={styles.rowLabel} allowFontScaling={false}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: '#D8DDE4', true: '#BFE2FF' }} thumbColor={value ? '#0D86D9' : '#F4F6F8'} />
    </View>
  );
}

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
  tabs: {
    height: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#087EA3',
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 16,
  },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: '#087EA3' },
  tabText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  tabTextActive: { color: COLORS.white },
  section: { marginBottom: 14 },
  sectionTitle: { color: '#244C5B', fontSize: 14, fontWeight: '900', marginBottom: 8, paddingHorizontal: 2 },
  sectionBody: { backgroundColor: COLORS.white, borderRadius: 12, overflow: 'hidden', elevation: 1 },
  optionRow: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F5',
  },
  rowLabel: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800' },
  optionValue: { maxWidth: 150, color: '#7D8592', fontSize: 13, fontWeight: '800', marginRight: 8 },
  radioRow: {
    minHeight: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F5',
  },
  radio: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#AEB6C0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  radioActive: { borderColor: '#087EA3' },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#087EA3' },
});
