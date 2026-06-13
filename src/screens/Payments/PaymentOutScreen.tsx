import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { repositories } from '../../repositories/Repositories';
import type { DbRow } from '../../repositories/BaseRepository';
import { savePayment } from '../../services/PaymentService';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';

type BalanceType = 'receive' | 'pay';

type Supplier = {
  id: string;
  name: string;
  phone?: string;
  balance: number;
};

const paymentTypes = ['cash', 'bank', 'mobile_banking', 'cheque', 'card'];
const moreOptions = ['print_receipt', 'share_pdf', 'duplicate_entry', 'save_draft', 'delete_entry'];
const settings = ['auto_receipt_numbering', 'due_adjustment', 'cash_bank_update', 'default_payment_method', 'receipt_format', 'signature_settings'];

const money = (amount: number) => `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatInputDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

const parseInputDate = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!match) {
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
  }
  const [, day, month, year] = match;
  const fullYear = Number(year.length === 2 ? `20${year}` : year);
  return new Date(fullYear, Number(month) - 1, Number(day)).toISOString();
};

const mapSupplierRow = (row: DbRow): Supplier => ({
  id: String(row.id),
  name: String(row.name ?? 'Supplier'),
  phone: row.phone ? String(row.phone) : undefined,
  balance: Number(row.current_balance ?? row.opening_balance ?? 0),
});

const mergeSuppliers = (priority: Supplier[], rows: Supplier[]) => {
  const seen = new Set<string>();
  return [...priority, ...rows].filter((supplier) => {
    if (seen.has(supplier.id)) return false;
    seen.add(supplier.id);
    return true;
  });
};

export default function PaymentOutScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const incomingSupplier = route?.params?.supplier as (Supplier & { due?: number }) | undefined;
  const routeSupplier =
    incomingSupplier
      ? { ...incomingSupplier, balance: incomingSupplier.balance ?? incomingSupplier.due ?? 0 }
      : undefined;

  const [receiptNo, setReceiptNo] = useState(`POUT-${Date.now().toString().slice(-5)}`);
  const [receiptDate, setReceiptDate] = useState(formatInputDate(new Date()));
  const [suppliers, setSuppliers] = useState<Supplier[]>(routeSupplier ? [routeSupplier] : []);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(routeSupplier ?? null);
  const [supplierQuery, setSupplierQuery] = useState(routeSupplier?.name ?? '');
  const [showSuppliers, setShowSuppliers] = useState(false);
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentType, setPaymentType] = useState('cash');
  const [notes, setNotes] = useState('');
  const [quickPartyVisible, setQuickPartyVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [balanceType, setBalanceType] = useState<BalanceType>('pay');
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_receipt_numbering: true,
    due_adjustment: true,
    cash_bank_update: true,
    default_payment_method: true,
    receipt_format: false,
    signature_settings: false,
  });

  const filteredSuppliers = useMemo(() => {
    const query = supplierQuery.trim().toLowerCase();
    if (!query) return suppliers;
    return suppliers.filter((supplier) => supplier.name.toLowerCase().includes(query) || supplier.phone?.includes(query));
  }, [supplierQuery, suppliers]);

  const paid = parseFloat(paidAmount) || 0;
  const supplierBalance = selectedSupplier?.balance ?? 0;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      repositories.suppliers
        .list({
          where: { company_id: companyId, status: 'active' },
          orderBy: 'name',
          order: 'ASC',
        })
        .then((rows) => {
          if (active) setSuppliers(mergeSuppliers(routeSupplier ? [routeSupplier] : [], rows.map(mapSupplierRow)));
        })
        .catch((error) => {
          console.warn('Failed to load payment-out suppliers', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, routeSupplier?.id, routeSupplier?.name]),
  );

  const selectSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setSupplierQuery(supplier.name);
    setShowSuppliers(false);
  };

  const saveQuickParty = async () => {
    const name = partyName.trim();
    if (!name) return;
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before adding supplier.');
      return;
    }

    const balance = parseFloat(openingBalance) || 0;
    const signedBalance = balanceType === 'pay' ? balance : -balance;
    const created = await repositories.suppliers.create({
      company_id: companyId,
      name,
      phone: partyPhone.trim(),
      email: '',
      address: '',
      opening_balance: signedBalance,
      current_balance: signedBalance,
      status: 'active',
    } as Partial<DbRow>);
    const newSupplier = mapSupplierRow(created);

    setSuppliers((current) => [newSupplier, ...current]);
    selectSupplier(newSupplier);
    setPartyName('');
    setPartyPhone('');
    setOpeningBalance('');
    setBalanceType('pay');
    setQuickPartyVisible(false);
  };

  const resetEntry = () => {
    setReceiptNo(`POUT-${Date.now().toString().slice(-5)}`);
    setSelectedSupplier(null);
    setSupplierQuery('');
    setShowSuppliers(false);
    setPaidAmount('0');
    setPaymentType('cash');
    setNotes('');
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
  };

  const savePaymentOut = async (startNew = false) => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving payment.');
      return;
    }
    try {
      const partyNameValue = selectedSupplier?.name || supplierQuery.trim();
      let partyId = selectedSupplier?.id ?? null;
      if (!partyId && partyNameValue) {
        const created = await repositories.suppliers.create({
          company_id: companyId,
          name: partyNameValue,
          phone: '',
          email: '',
          address: '',
          opening_balance: 0,
          current_balance: 0,
          status: 'active',
        } as Partial<DbRow>);
        partyId = String(created.id);
      }

      const record = await savePayment({
        companyId,
        userId,
        direction: 'out',
        partyId,
        invoiceId: route?.params?.invoiceId ?? null,
        paymentDate: parseInputDate(receiptDate),
        amount: paid,
        method: paymentType,
        referenceNo: receiptNo,
        notes,
      });

      if (startNew) {
        resetEntry();
        return;
      }

      navigation.navigate('PaymentOutDetails', { paymentId: record?.id });
    } catch (error) {
      console.warn('Failed to save payment out', error);
      Alert.alert('Could not save payment', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleMoreOption = async (option: string) => {
    setMoreVisible(false);
    if (option === 'print_receipt') {
      await exportAndPrintReport('cashflow_reports');
      return;
    }
    if (option === 'share_pdf') {
      await exportAndShareReport('cashflow_reports', 'pdf');
      return;
    }
    if (option === 'duplicate_entry') {
      setReceiptNo(`POUT-${Date.now().toString().slice(-5)}`);
      Alert.alert('Entry duplicated', 'Review and save this as a new payment.');
      return;
    }
    if (option === 'save_draft') {
      Alert.alert('Draft saved locally', 'This payment screen keeps your current entry until you leave it.');
      return;
    }
    if (option === 'delete_entry') {
      resetEntry();
      return;
    }
    await exportReport('cashflow_reports', 'pdf');
  };

  const renderTopField = (label: string, value: string, onChange: (text: string) => void) => (
    <View style={styles.topField}>
      <Text style={styles.topLabel} allowFontScaling={false}>{label}</Text>
      <View style={styles.topValueRow}>
        <TextInput style={styles.topInput} value={value} onChangeText={onChange} keyboardType="numeric" allowFontScaling={false} />
        <Ionicons name="chevron-down" size={15} color="#969BA7" />
      </View>
    </View>
  );

  const renderSupplierSuggestions = () => {
    if (!showSuppliers) return null;

    return (
      <View style={styles.supplierDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('payment_out.showing_saved_suppliers')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => setQuickPartyVisible(true)}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('payment_out.add_new_supplier')}</Text>
          </TouchableOpacity>
        </View>

        {filteredSuppliers.map((supplier) => (
          <TouchableOpacity key={supplier.id} style={styles.supplierRow} activeOpacity={0.75} onPress={() => selectSupplier(supplier)}>
            <Text style={styles.supplierName} numberOfLines={1} allowFontScaling={false}>{supplier.name}</Text>
            <View style={styles.supplierBalanceWrap}>
              {supplier.balance > 0 ? <Ionicons name="arrow-up" size={15} color="#D64F68" /> : null}
              <Text style={[styles.supplierDue, supplier.balance > 0 && styles.supplierDueRed]} numberOfLines={1} allowFontScaling={false}>
                {supplier.balance > 0 ? t('payment_out.due_amount', { amount: money(supplier.balance) }) : money(0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('payment_out.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSettingsVisible(true)}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.topRow}>
            {renderTopField(t('payment_out.receipt_no'), receiptNo, setReceiptNo)}
            <View style={styles.topDivider} />
            {renderTopField(t('payment_out.date'), receiptDate, setReceiptDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.supplierSection}>
            {selectedSupplier ? (
              <View style={styles.balanceIndicator}>
                <Text style={styles.balanceIndicatorText} numberOfLines={1} allowFontScaling={false}>
                  {t('payment_out.party_balance')}: {money(Math.abs(supplierBalance))}
                </Text>
              </View>
            ) : null}

            <View style={styles.supplierInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('payment_out.party_name_required')}</Text>
              <TextInput
                style={styles.supplierInput}
                value={supplierQuery}
                onChangeText={(text) => {
                  setSupplierQuery(text);
                  setSelectedSupplier(null);
                  setShowSuppliers(true);
                }}
                onFocus={() => setShowSuppliers(true)}
                placeholder={t('payment_out.search_supplier')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderSupplierSuggestions()}
          </View>

          <View style={styles.amountPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('payment_out.paid')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput style={styles.amountInput} value={paidAmount} onChangeText={setPaidAmount} keyboardType="numeric" allowFontScaling={false} />
              </View>
            </View>

            <View style={styles.amountRow}>
              <Text style={styles.totalLabel} allowFontScaling={false}>{t('payment_out.total_amount')}</Text>
              <Text style={styles.totalAmount} allowFontScaling={false}>{money(paid)}</Text>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <TouchableOpacity style={styles.paymentRow} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
              <Text style={styles.sectionLabel} allowFontScaling={false}>{t('payment_out.payment_type')}</Text>
              <View style={styles.paymentValue}>
                <Ionicons name="cash-outline" size={22} color="#17A56B" />
                <Text style={styles.paymentText} allowFontScaling={false}>{t(`payment_out.payment.${paymentType}`)}</Text>
                <Ionicons name="chevron-down" size={16} color="#8B93A0" />
              </View>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
              <Text style={styles.addPaymentText} allowFontScaling={false}>{t('payment_out.add_payment_type')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>{t('payment_out.description')}</Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('payment_out.add_note_placeholder')}
                  placeholderTextColor="#969BA7"
                  multiline
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The payment itself will still be saved locally.')}
              >
                <View style={styles.uploadPlus}>
                  <Ionicons name="add" size={16} color={COLORS.white} />
                </View>
                <Ionicons name="image-outline" size={45} color="#B4B8C2" />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={() => savePaymentOut(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('payment_out.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={() => savePaymentOut(false)}>
            <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moreButton} activeOpacity={0.76} onPress={() => setMoreVisible(true)}>
            <Ionicons name="ellipsis-vertical" size={24} color="#087EA3" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={quickPartyVisible} transparent animationType="slide" onRequestClose={() => setQuickPartyVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setQuickPartyVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.bottomSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('payment_out.quick_add_supplier')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setQuickPartyVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <TextInput style={styles.sheetInput} value={partyName} onChangeText={setPartyName} placeholder={t('payment_out.party_name')} placeholderTextColor="#969BA7" autoFocus allowFontScaling={false} />
              <TextInput style={styles.sheetInput} value={partyPhone} onChangeText={setPartyPhone} placeholder={t('payment_out.phone_number')} placeholderTextColor="#969BA7" keyboardType="phone-pad" allowFontScaling={false} />
              <TextInput style={styles.sheetInput} value={openingBalance} onChangeText={setOpeningBalance} placeholder={t('payment_out.opening_balance')} placeholderTextColor="#969BA7" keyboardType="numeric" allowFontScaling={false} />

              <View style={styles.partyRadioRow}>
                {(['pay', 'receive'] as BalanceType[]).map((type) => (
                  <TouchableOpacity key={type} style={styles.partyRadioOption} activeOpacity={0.75} onPress={() => setBalanceType(type)}>
                    <View style={[styles.smallRadio, balanceType === type && styles.smallRadioActive]}>
                      {balanceType === type ? <View style={styles.smallRadioDot} /> : null}
                    </View>
                    <Text style={[styles.partyRadioText, type === 'receive' ? styles.receiveText : styles.payText]} allowFontScaling={false}>
                      {t(`payment_out.${type === 'receive' ? 'to_receive' : 'to_pay'}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.sheetPrimaryButton} activeOpacity={0.84} onPress={saveQuickParty}>
                <Text style={styles.sheetPrimaryText} allowFontScaling={false}>{t('payment_out.save_supplier')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={paymentVisible} transparent animationType="fade" onRequestClose={() => setPaymentVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPaymentVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.optionSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('payment_out.payment_type')}</Text>
              {paymentTypes.map((type) => (
                <TouchableOpacity
                  key={type}
                  style={styles.optionRow}
                  activeOpacity={0.75}
                  onPress={() => {
                    setPaymentType(type);
                    setPaymentVisible(false);
                  }}
                >
                  <Text style={styles.optionText} allowFontScaling={false}>{t(`payment_out.payment.${type}`)}</Text>
                  {paymentType === type ? <Ionicons name="checkmark-circle" size={22} color="#0BA679" /> : null}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={() => setSettingsVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setSettingsVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.settingsSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('payment_out.settings_title')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`payment_out.settings.${setting}`)}</Text>
                  <View style={[styles.switchTrack, settingValues[setting] && styles.switchTrackActive]}>
                    <View style={[styles.switchDot, settingValues[setting] && styles.switchDotActive]} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.optionSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('payment_out.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => handleMoreOption(option)}>
                  <Text style={[styles.optionText, option === 'delete_entry' && styles.deleteText]} allowFontScaling={false}>
                    {t(`payment_out.more.${option}`)}
                  </Text>
                  <Ionicons name="chevron-forward" size={19} color="#A0A6B1" />
                </TouchableOpacity>
              ))}
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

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
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 20, fontWeight: '800', marginLeft: 4 },
  keyboardWrap: { flex: 1, backgroundColor: '#F4F5F7' },
  scrollContent: { paddingBottom: 88 },
  topRow: {
    minHeight: 94,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
  },
  topField: { flex: 1 },
  topLabel: { color: '#8A909C', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  topValueRow: { flexDirection: 'row', alignItems: 'center' },
  topInput: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', padding: 0, minWidth: 32 },
  topDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 26 },
  blueSeparator: { height: 16, backgroundColor: '#EFF2F5' },
  supplierSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 52, paddingBottom: 26 },
  balanceIndicator: { position: 'absolute', right: 24, top: 25 },
  balanceIndicatorText: { color: '#C9505D', fontSize: 12, fontWeight: '800' },
  supplierInputWrap: { position: 'relative' },
  floatingLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 4,
    backgroundColor: COLORS.white,
    color: '#087EA3',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 5,
  },
  supplierInput: {
    minHeight: 58,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    paddingHorizontal: 18,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
  },
  supplierDropdown: {
    borderWidth: 1,
    borderColor: '#E1E5EA',
    borderRadius: 7,
    backgroundColor: COLORS.white,
    marginTop: 12,
    elevation: 2,
  },
  dropdownHeader: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF0F3',
  },
  dropdownHint: { color: COLORS.textDark, fontSize: 13, fontWeight: '800', flex: 1 },
  addPartyText: { color: '#087EA3', fontSize: 13, fontWeight: '800' },
  supplierRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  supplierName: { flex: 1, color: COLORS.textDark, fontSize: 15, fontWeight: '800', paddingRight: 10 },
  supplierBalanceWrap: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  supplierDue: { color: '#4B5360', fontSize: 12, fontWeight: '800' },
  supplierDueRed: { color: '#D64F68' },
  amountPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 24, paddingVertical: 26 },
  amountRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 17, fontWeight: '800' },
  amountInputWrap: {
    width: 198,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.3,
    borderStyle: 'dashed',
    borderBottomColor: '#087EA3',
  },
  takaText: { width: 28, color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountInput: { flex: 1, color: COLORS.textDark, fontSize: 16, fontWeight: '800', paddingVertical: 4, textAlign: 'right' },
  totalLabel: { color: '#19A875', fontSize: 16, fontWeight: '900' },
  totalAmount: { color: '#19A875', fontSize: 15, fontWeight: '900' },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingVertical: 18 },
  paymentRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#596170', fontSize: 14, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  addPaymentText: { color: '#087EA3', fontSize: 14, fontWeight: '800', marginTop: 12 },
  attachmentSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 36, marginTop: 16 },
  noteImageRow: { flexDirection: 'row', gap: 24, marginBottom: 20 },
  noteWrap: { flex: 1, position: 'relative' },
  noteInput: {
    minHeight: 116,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingTop: 22,
    textAlignVertical: 'top',
  },
  imageUpload: {
    width: 112,
    height: 116,
    borderRadius: 6,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadPlus: {
    position: 'absolute',
    top: 29,
    left: 28,
    zIndex: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0D86D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E8EDF2',
  },
  saveNewButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  saveNewText: { color: '#596170', fontSize: 15, fontWeight: '800' },
  saveButton: { flex: 1.08, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D86D9' },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  moreButton: { width: 64, alignItems: 'center', justifyContent: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-end' },
  bottomSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  sheetClose: { width: 34, height: 34, alignItems: 'flex-end', justifyContent: 'center' },
  sheetInput: {
    height: 52,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 7,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  partyRadioRow: { flexDirection: 'row', alignItems: 'center', gap: 20, marginVertical: 6 },
  partyRadioOption: { flexDirection: 'row', alignItems: 'center' },
  smallRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#B6BBC5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  smallRadioActive: { borderColor: '#087EA3' },
  smallRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#087EA3' },
  partyRadioText: { fontSize: 13, fontWeight: '800' },
  receiveText: { color: '#0BA679' },
  payText: { color: '#D64F68' },
  sheetPrimaryButton: {
    height: 52,
    borderRadius: 8,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  sheetPrimaryText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  optionSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 18,
  },
  optionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EFF2F5',
  },
  optionText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  deleteText: { color: COLORS.danger },
  settingsSheet: {
    maxHeight: '82%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 22,
  },
  settingRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EFF2F5',
  },
  settingText: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '800', paddingRight: 14 },
  switchTrack: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#DDE2E8', padding: 3 },
  switchTrackActive: { backgroundColor: '#12B886' },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.white },
  switchDotActive: { alignSelf: 'flex-end' },
});
