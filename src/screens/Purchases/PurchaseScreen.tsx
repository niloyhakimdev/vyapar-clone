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
import { InventoryProductRow, listProducts } from '../../services/InventoryQueryService';
import { saveDocument } from '../../services/DocumentService';
import { exportAndPrintReport, exportAndShareReport, exportReport, showOfflineOnlyMessage } from '../../services/ActionService';
import {
  convertUnitPrice,
  getAvailableProductUnits,
  getUnitCode,
} from '../../utils/unitConversion';

type Supplier = {
  id: string;
  name: string;
  phone?: string;
  balance: number;
};

type PickerItem = {
  id: string;
  name: string;
  stock: number;
  rate: number;
  baseRate?: number;
  unit?: string;
  secondaryUnit?: string | null;
  conversionRate?: number;
  units: string[];
  category: string;
};

type PurchaseItem = PickerItem & {
  quantity: number;
  selectedUnit: string;
  discount: number;
  tax: number;
};

const categories = ['all'];
const paymentTypes = ['cash', 'bank', 'mobile_banking', 'cheque', 'card'];
const moreOptions = ['print_purchase_bill', 'share_pdf', 'duplicate_purchase', 'save_draft', 'delete', 'attach_existing_invoice'];
const settings = ['auto_bill_numbering', 'stock_update', 'supplier_ledger', 'purchase_tax', 'transport_expense', 'warehouse_entry', 'signature_support'];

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

const mapProductRow = (row: InventoryProductRow): PickerItem => {
  const pUnit = row.unit ? getUnitCode(row.unit) : 'PCS';
  const sUnit = row.secondary_unit ? getUnitCode(row.secondary_unit) : null;
  const rate = Number(row.purchase_price ?? row.sale_price ?? 0);
  const units = getAvailableProductUnits(pUnit, sUnit);
  return {
    id: row.id,
    name: row.name,
    stock: Number(row.current_stock ?? 0),
    rate,
    baseRate: rate,
    unit: pUnit,
    secondaryUnit: sUnit,
    conversionRate: Number(row.conversion_rate) > 0 ? Number(row.conversion_rate) : 1,
    units,
    category: 'all',
  };
};

const mergeSuppliers = (priority: Supplier[], rows: Supplier[]) => {
  const seen = new Set<string>();
  return [...priority, ...rows].filter((supplier) => {
    if (seen.has(supplier.id)) return false;
    seen.add(supplier.id);
    return true;
  });
};

export default function PurchaseScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const routeSupplier = route?.params?.supplier as Supplier | undefined;

  const [billNo, setBillNo] = useState('BILL-0001');
  const [purchaseDate, setPurchaseDate] = useState(formatInputDate(new Date()));
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(routeSupplier ?? null);
  const [supplierQuery, setSupplierQuery] = useState(routeSupplier?.name ?? '');
  const [showSuppliers, setShowSuppliers] = useState(false);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [manualTotal, setManualTotal] = useState('0');
  const [paidChecked, setPaidChecked] = useState(true);
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentType, setPaymentType] = useState('cash');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [itemPickerVisible, setItemPickerVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [savedSuppliers, setSavedSuppliers] = useState<Supplier[]>(routeSupplier ? [routeSupplier] : []);
  const [pickerProducts, setPickerProducts] = useState<PickerItem[]>([]);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_bill_numbering: true,
    stock_update: true,
    supplier_ledger: true,
    purchase_tax: false,
    transport_expense: true,
    warehouse_entry: true,
    signature_support: false,
  });

  const filteredSuppliers = useMemo(() => {
    const query = supplierQuery.trim().toLowerCase();
    if (!query) return savedSuppliers;
    return savedSuppliers.filter((supplier) => supplier.name.toLowerCase().includes(query) || supplier.phone?.includes(query));
  }, [savedSuppliers, supplierQuery]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return pickerProducts.filter((item) => {
      const categoryMatches = activeCategory === 'all' || item.category === activeCategory;
      const queryMatches = !query || item.name.toLowerCase().includes(query);
      return categoryMatches && queryMatches;
    });
  }, [activeCategory, itemSearch, pickerProducts]);

  const itemTotal = useMemo(
    () =>
      purchaseItems.reduce((sum, item) => {
        const lineTotal = item.quantity * item.rate - item.discount + item.tax;
        return sum + Math.max(lineTotal, 0);
      }, 0),
    [purchaseItems],
  );

  const totalAmount = purchaseItems.length ? itemTotal : parseFloat(manualTotal) || 0;
  const paid = paidChecked ? parseFloat(paidAmount) || 0 : 0;
  const balanceDue = Math.max(totalAmount - paid, 0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      Promise.all([
        repositories.suppliers.list({
          where: { company_id: companyId, status: 'active' },
          orderBy: 'name',
          order: 'ASC',
        }),
        listProducts(companyId),
      ])
        .then(([supplierRows, productRows]) => {
          if (!active) return;
          setSavedSuppliers(mergeSuppliers(routeSupplier ? [routeSupplier] : [], supplierRows.map(mapSupplierRow)));
          setPickerProducts(productRows.map(mapProductRow));
        })
        .catch((error) => {
          console.warn('Failed to load purchase form data', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, routeSupplier?.id, routeSupplier?.name]),
  );

  const savePurchase = async () => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving purchase.');
      return;
    }
    try {
      const supplierName = selectedSupplier?.name || supplierQuery.trim() || 'Walk-in Supplier';
      let partyId = selectedSupplier?.id ?? null;
      if (!partyId && supplierName !== 'Walk-in Supplier') {
        const created = await repositories.suppliers.create({
          company_id: companyId,
          name: supplierName,
          phone: '',
          email: '',
          address: '',
          opening_balance: 0,
          current_balance: 0,
          credit_limit: 0,
          status: 'active',
        } as Partial<DbRow>);
        partyId = String(created.id);
        const supplier = mapSupplierRow(created);
        setSavedSuppliers((current) => [supplier, ...current]);
        setSelectedSupplier(supplier);
      }

      const lines = purchaseItems.length
        ? purchaseItems.map((item) => ({
            productId: item.id,
            itemName: item.name,
            quantity: Number(item.quantity) || 1,
            unit: item.selectedUnit,
            rate: Number(item.rate) || 0,
            discountAmount: Number(item.discount) || 0,
            taxAmount: Number(item.tax) || 0,
          }))
        : [
            {
              productId: null,
              itemName: supplierName || 'Manual purchase',
              quantity: 1,
              unit: 'PCS',
              rate: Number(totalAmount) || 0,
              discountAmount: 0,
              taxAmount: 0,
            },
          ];

      const saved = await saveDocument({
        companyId,
        userId,
        type: 'purchase',
        invoiceNo: billNo,
        partyId,
        invoiceDate: parseInputDate(purchaseDate),
        status: 'posted',
        paidAmount: paid,
        notes,
        metadata: { paymentType },
        lines,
      });

      navigation.navigate('PurchaseDetails', { purchaseId: saved?.document.id, invoiceId: saved?.document.id });
    } catch (error) {
      console.warn('Failed to save purchase', error);
      Alert.alert('Could not save purchase', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const selectSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setSupplierQuery(supplier.name);
    setShowSuppliers(false);
  };

  const addPurchaseItem = (item: PickerItem) => {
    setPurchaseItems((current) => {
      const existing = current.find((row) => row.id === item.id);
      if (existing) {
        return current.map((row) => (row.id === item.id ? { ...row, quantity: row.quantity + 1 } : row));
      }

      return [
        ...current,
        {
          ...item,
          quantity: 1,
          selectedUnit: item.units[0],
          discount: 0,
          tax: 0,
        },
      ];
    });
    setItemPickerVisible(false);
  };

  const updatePurchaseItem = (id: string, patch: Partial<PurchaseItem>) => {
    setPurchaseItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const resetPurchase = () => {
    setBillNo((current) => String((parseInt(current, 10) || 0) + 1));
    setSelectedSupplier(null);
    setSupplierQuery('');
    setShowSuppliers(false);
    setPurchaseItems([]);
    setManualTotal('0');
    setPaidAmount('0');
    setNotes('');
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
  };

  const handleMoreOption = async (option: string) => {
    setMoreVisible(false);
    try {
      if (option === 'print_purchase_bill') {
        await exportAndPrintReport('purchase_reports');
        return;
      }
      if (option === 'share_pdf') {
        await exportAndShareReport('purchase_reports', 'pdf');
        return;
      }
      if (option === 'duplicate_purchase') {
        setBillNo(`BILL-${Date.now()}`);
        Alert.alert('Purchase duplicated', 'Current purchase lines are copied. Review and save as a new purchase.');
        return;
      }
      if (option === 'save_draft') {
        Alert.alert('Draft kept locally', 'This purchase stays on screen until you save it.');
        return;
      }
      if (option === 'delete') {
        resetPurchase();
        return;
      }
      if (option === 'attach_existing_invoice') {
        showOfflineOnlyMessage('Attachment linking');
        return;
      }
      await exportReport('purchase_reports', 'pdf');
    } catch (error) {
      console.warn('Purchase action failed', error);
      Alert.alert('Action failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const renderSmallField = (label: string, value: string, onChange: (text: string) => void) => (
    <View style={styles.billField}>
      <Text style={styles.billLabel} allowFontScaling={false}>{label}</Text>
      <View style={styles.billValueRow}>
        <TextInput style={styles.billInput} value={value} onChangeText={onChange} keyboardType="numeric" allowFontScaling={false} />
        <Ionicons name="chevron-down" size={15} color="#969BA7" />
      </View>
    </View>
  );

  const renderSupplierSuggestions = () => {
    if (!showSuppliers) return null;

    return (
      <View style={styles.supplierDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('purchase.showing_saved_suppliers')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddParty')}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('purchase.add_new_supplier')}</Text>
          </TouchableOpacity>
        </View>

        {filteredSuppliers.map((supplier) => (
          <TouchableOpacity key={supplier.id} style={styles.supplierRow} activeOpacity={0.75} onPress={() => selectSupplier(supplier)}>
            <Text style={styles.supplierName} numberOfLines={1} allowFontScaling={false}>{supplier.name}</Text>
            <View style={styles.supplierBalanceWrap}>
              {supplier.balance > 0 ? <Ionicons name="arrow-up" size={15} color="#D64F68" /> : null}
              <Text style={[styles.supplierDue, supplier.balance > 0 && styles.supplierDueRed]} numberOfLines={1} allowFontScaling={false}>
                {supplier.balance > 0 ? t('purchase.due_amount', { amount: money(supplier.balance) }) : money(0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderPurchaseItem = (item: PurchaseItem) => {
    const lineTotal = Math.max(item.quantity * item.rate - item.discount + item.tax, 0);

    return (
      <View key={item.id} style={styles.purchaseItemCard}>
        <View style={styles.itemCardTop}>
          <View style={styles.itemTitleWrap}>
            <Text style={styles.purchaseItemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
            <Text style={styles.itemStockText} allowFontScaling={false}>{t('purchase.stock_will_increase')}</Text>
          </View>
          <TouchableOpacity style={styles.removeLineButton} activeOpacity={0.7} onPress={() => setPurchaseItems((current) => current.filter((row) => row.id !== item.id))}>
            <Ionicons name="close" size={18} color="#8C93A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.lineGrid}>
          <View style={styles.qtyControl}>
            <TouchableOpacity style={styles.qtyButton} activeOpacity={0.75} onPress={() => updatePurchaseItem(item.id, { quantity: Math.max(item.quantity - 1, 1) })}>
              <Ionicons name="remove" size={17} color="#087EA3" />
            </TouchableOpacity>
            <TextInput
              style={styles.qtyInput}
              value={String(item.quantity)}
              onChangeText={(text) => updatePurchaseItem(item.id, { quantity: parseFloat(text) || 1 })}
              keyboardType="numeric"
              allowFontScaling={false}
            />
            <TouchableOpacity style={styles.qtyButton} activeOpacity={0.75} onPress={() => updatePurchaseItem(item.id, { quantity: item.quantity + 1 })}>
              <Ionicons name="add" size={17} color="#087EA3" />
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.unitScroll}>
            {item.units.map((unit) => {
              const isActive = item.selectedUnit === unit;
              return (
                <TouchableOpacity
                  key={unit}
                  style={[styles.unitChip, isActive && styles.unitChipActive]}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (item.selectedUnit === unit) return;
                    const baseRate = item.baseRate ?? item.rate;
                    const newRate = convertUnitPrice(
                      baseRate,
                      unit,
                      item.unit || item.units[0],
                      item.secondaryUnit,
                      item.conversionRate,
                    );
                    updatePurchaseItem(item.id, {
                      selectedUnit: unit,
                      rate: newRate,
                    });
                  }}
                >
                  <Text
                    style={[styles.unitChipText, isActive && styles.unitChipTextActive]}
                    allowFontScaling={false}
                  >
                    {unit}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.priceGrid}>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase.purchase_rate')}</Text>
            <TextInput style={styles.lineInput} value={String(item.rate)} onChangeText={(text) => updatePurchaseItem(item.id, { rate: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase.discount')}</Text>
            <TextInput style={styles.lineInput} value={String(item.discount)} onChangeText={(text) => updatePurchaseItem(item.id, { discount: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase.tax')}</Text>
            <TextInput style={styles.lineInput} value={String(item.tax)} onChangeText={(text) => updatePurchaseItem(item.id, { tax: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
          <View style={styles.lineTotalBox}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase.final_amount')}</Text>
            <Text style={styles.lineTotalText} numberOfLines={1} allowFontScaling={false}>{money(lineTotal)}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderPaymentType = () => (
    <View style={styles.sectionBlock}>
      <TouchableOpacity style={styles.paymentRow} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
        <Text style={styles.sectionLabel} allowFontScaling={false}>{t('purchase.payment_type')}</Text>
        <View style={styles.paymentValue}>
          <Ionicons name="cash-outline" size={22} color="#17A56B" />
          <Text style={styles.paymentText} allowFontScaling={false}>{t(`purchase.payment.${paymentType}`)}</Text>
          <Ionicons name="chevron-down" size={16} color="#8B93A0" />
        </View>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
        <Text style={styles.addPaymentText} allowFontScaling={false}>{t('purchase.add_payment_type')}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('purchase.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSettingsVisible(true)}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.billTopRow}>
            {renderSmallField(t('purchase.bill_no'), billNo, setBillNo)}
            <View style={styles.billDivider} />
            {renderSmallField(t('purchase.date'), purchaseDate, setPurchaseDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.formArea}>
            {selectedSupplier ? (
              <View style={styles.balanceIndicator}>
                <Text style={styles.balanceIndicatorText} numberOfLines={1} allowFontScaling={false}>
                  {t('purchase.supplier_balance')}: {money(Math.abs(selectedSupplier.balance))}
                </Text>
              </View>
            ) : null}

            <View style={styles.supplierInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('purchase.party_name_required')}</Text>
              <TextInput
                style={styles.supplierInput}
                value={supplierQuery}
                onChangeText={(text) => {
                  setSupplierQuery(text);
                  setSelectedSupplier(null);
                  setShowSuppliers(true);
                }}
                onFocus={() => setShowSuppliers(true)}
                placeholder={t('purchase.search_supplier')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderSupplierSuggestions()}

            <TouchableOpacity style={styles.addItemsCard} activeOpacity={0.8} onPress={() => setItemPickerVisible(true)}>
              <Ionicons name="add-circle" size={25} color="#0D86D9" />
              <Text style={styles.addItemsText} allowFontScaling={false}>{t('purchase.add_items_optional')}</Text>
            </TouchableOpacity>

            {purchaseItems.map(renderPurchaseItem)}
          </View>

          <View style={styles.totalPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('purchase.total_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput
                  style={styles.amountInput}
                  value={purchaseItems.length ? String(Math.round(totalAmount)) : manualTotal}
                  onChangeText={setManualTotal}
                  editable={!purchaseItems.length}
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
              </View>
            </View>

            <TouchableOpacity style={styles.amountRow} activeOpacity={0.78} onPress={() => setPaidChecked((value) => !value)}>
              <View style={styles.checkLabelRow}>
                <View style={[styles.checkbox, paidChecked && styles.checkboxActive]}>
                  {paidChecked ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
                </View>
                <Text style={styles.amountLabel} allowFontScaling={false}>{t('purchase.paid')}</Text>
              </View>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput style={styles.amountInput} value={paidAmount} onChangeText={setPaidAmount} editable={paidChecked} keyboardType="numeric" allowFontScaling={false} />
              </View>
            </TouchableOpacity>

            <View style={styles.amountRow}>
              <Text style={styles.balanceLabel} allowFontScaling={false}>{t('purchase.balance_due')}</Text>
              <Text style={styles.balanceAmount} allowFontScaling={false}>{money(balanceDue)}</Text>
            </View>
          </View>

          {renderPaymentType()}

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>{t('purchase.description')}</Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('purchase.add_note_placeholder')}
                  placeholderTextColor="#969BA7"
                  multiline
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The purchase itself will still be saved locally.')}
              >
                <View style={styles.uploadPlus}>
                  <Ionicons name="add" size={16} color={COLORS.white} />
                </View>
                <Ionicons name="image-outline" size={45} color="#B4B8C2" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.documentUpload}
              activeOpacity={0.75}
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The purchase itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#9AA1AD" />
              <Text style={styles.documentText} allowFontScaling={false}>{t('purchase.add_document')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={resetPurchase}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('purchase.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={savePurchase}>
            <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moreButton} activeOpacity={0.76} onPress={() => setMoreVisible(true)}>
            <Ionicons name="ellipsis-vertical" size={24} color="#087EA3" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={itemPickerVisible} transparent animationType="slide" onRequestClose={() => setItemPickerVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setItemPickerVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.itemSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase.select_items')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setItemPickerVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemSearchRow}>
                <Ionicons name="search-outline" size={22} color="#087EA3" />
                <TextInput style={styles.itemSearchInput} value={itemSearch} onChangeText={setItemSearch} placeholder={t('purchase.search_item')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
                <TouchableOpacity
                  style={styles.scanButton}
                  activeOpacity={0.75}
                  onPress={() => Alert.alert('Barcode scanner', 'Type barcode or item name in search. Camera scanning can be enabled later without changing saved data.')}
                >
                  <Ionicons name="barcode-outline" size={23} color="#087EA3" />
                </TouchableOpacity>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
                {categories.map((category) => (
                  <TouchableOpacity key={category} style={[styles.categoryChip, activeCategory === category && styles.categoryChipActive]} activeOpacity={0.75} onPress={() => setActiveCategory(category)}>
                    <Text style={[styles.categoryText, activeCategory === category && styles.categoryTextActive]} allowFontScaling={false}>{t(`purchase.categories.${category}`)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.recentTitle} allowFontScaling={false}>{t('purchase.recent_items')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={styles.itemList}>
                {filteredItems.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.pickerRow} activeOpacity={0.76} onPress={() => addPurchaseItem(item)}>
                    <View style={styles.pickerIcon}>
                      <Ionicons name="cube-outline" size={20} color="#087EA3" />
                    </View>
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                      <Text style={styles.pickerMeta} allowFontScaling={false}>{money(item.rate)} | {t('purchase.stock_count', { stock: item.stock, unit: item.units[0] })}</Text>
                    </View>
                    <View style={styles.pickerAdd}>
                      <Ionicons name="add" size={22} color={COLORS.white} />
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={paymentVisible} transparent animationType="fade" onRequestClose={() => setPaymentVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPaymentVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.optionSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase.payment_type')}</Text>
              {paymentTypes.map((type) => (
                <TouchableOpacity key={type} style={styles.optionRow} activeOpacity={0.75} onPress={() => {
                  setPaymentType(type);
                  setPaymentVisible(false);
                }}>
                  <Text style={styles.optionText} allowFontScaling={false}>{t(`purchase.payment.${type}`)}</Text>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase.settings_title')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`purchase.settings.${setting}`)}</Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => handleMoreOption(option)}>
                  <Text style={[styles.optionText, option === 'delete' && styles.deleteText]} allowFontScaling={false}>{t(`purchase.more.${option}`)}</Text>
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
  billTopRow: {
    minHeight: 94,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
  },
  billField: { flex: 1 },
  billLabel: { color: '#8A909C', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  billValueRow: { flexDirection: 'row', alignItems: 'center' },
  billInput: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', padding: 0, minWidth: 32 },
  billDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 26 },
  blueSeparator: { height: 16, backgroundColor: '#EFF2F5' },
  formArea: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 52, paddingBottom: 26 },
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
  addItemsCard: {
    minHeight: 58,
    borderWidth: 1,
    borderColor: '#DFE5EA',
    borderRadius: 7,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 30,
  },
  addItemsText: { color: '#087EA3', fontSize: 15, fontWeight: '800', marginLeft: 8 },
  purchaseItemCard: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    backgroundColor: '#FAFDFF',
    padding: 12,
  },
  itemCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  itemTitleWrap: { flex: 1, minWidth: 0 },
  purchaseItemName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  itemStockText: { color: '#0BA679', fontSize: 11, fontWeight: '700', marginTop: 3 },
  removeLineButton: { width: 28, height: 28, alignItems: 'flex-end', justifyContent: 'flex-start' },
  lineGrid: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    height: 38,
  },
  qtyButton: { width: 31, height: 36, alignItems: 'center', justifyContent: 'center' },
  qtyInput: { width: 44, color: COLORS.textDark, fontSize: 12, fontWeight: '800', textAlign: 'center', padding: 0 },
  unitScroll: { flex: 1 },
  unitChip: {
    height: 38,
    minWidth: 52,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    marginRight: 7,
  },
  unitChipActive: { borderColor: '#087EA3', backgroundColor: '#EAF6FF' },
  unitChipText: { color: '#687080', fontSize: 11, fontWeight: '800' },
  unitChipTextActive: { color: '#087EA3' },
  priceGrid: { flexDirection: 'row', gap: 8, marginTop: 10 },
  lineMiniField: { flex: 1 },
  lineLabel: { color: '#7E8794', fontSize: 10, fontWeight: '800', marginBottom: 4 },
  lineInput: {
    height: 38,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
  },
  lineTotalBox: { flex: 1.1 },
  lineTotalText: { height: 38, color: COLORS.textDark, fontSize: 12, fontWeight: '900', paddingTop: 10 },
  totalPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 24, paddingVertical: 24 },
  amountRow: { minHeight: 47, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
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
  checkLabelRow: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: 25,
    height: 25,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#AEB5BE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  checkboxActive: { backgroundColor: '#0D86D9', borderColor: '#0D86D9' },
  balanceLabel: { color: '#1BAF7A', fontSize: 16, fontWeight: '900' },
  balanceAmount: { color: '#1BAF7A', fontSize: 16, fontWeight: '900' },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingVertical: 24, marginTop: 16 },
  paymentRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#687080', fontSize: 15, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paymentText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  addPaymentText: { color: '#087EA3', fontSize: 14, fontWeight: '900', marginTop: 18 },
  attachmentSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 22, marginTop: 16 },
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
  documentUpload: {
    height: 74,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  documentText: { color: '#9AA1AD', fontSize: 13, fontWeight: '800' },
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
  itemSheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  sheetClose: { width: 34, height: 34, alignItems: 'flex-end', justifyContent: 'center' },
  itemSearchRow: {
    height: 48,
    borderWidth: 1,
    borderColor: '#DCE5EC',
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    marginBottom: 12,
  },
  itemSearchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingHorizontal: 10 },
  scanButton: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  categoryScroll: { marginBottom: 12 },
  categoryChip: {
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  categoryChipActive: { backgroundColor: '#EAF6FF', borderColor: '#087EA3' },
  categoryText: { color: '#687080', fontSize: 11, fontWeight: '800' },
  categoryTextActive: { color: '#087EA3' },
  recentTitle: { color: '#596170', fontSize: 13, fontWeight: '900', marginBottom: 8 },
  itemList: { maxHeight: 360 },
  pickerRow: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EFF2F5',
    paddingVertical: 8,
  },
  pickerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pickerInfo: { flex: 1, minWidth: 0 },
  pickerName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  pickerMeta: { color: '#7E8794', fontSize: 11, fontWeight: '700', marginTop: 3 },
  pickerAdd: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0D86D9',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
