import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { calculateDefaultTax, getDefaultTax, getInvoiceNumber, useSettingsStore } from '../../store/useSettingsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { repositories } from '../../repositories/Repositories';
import type { DbRow } from '../../repositories/BaseRepository';
import { InventoryProductRow, listProducts } from '../../services/InventoryQueryService';
import { saveDocument } from '../../services/DocumentService';
import { exportAndPrintReport, exportAndShareReport, exportReport, showOfflineOnlyMessage } from '../../services/ActionService';
import {
  convertFromBaseQuantity,
  convertUnitPrice,
  getAvailableProductUnits,
  getUnitCode,
} from '../../utils/unitConversion';

type SaleMode = 'credit' | 'cash';
type BalanceType = 'receive' | 'pay';

type SaleDraftRecord = {
  id: string;
  invoiceNo: string;
  date: string;
  customerName: string;
  partyBalance: number;
  total: number;
  received: number;
  paymentType: string;
  notes?: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unit: string;
    rate: number;
    amount: number;
  }>;
};

type Customer = {
  id: string;
  name: string;
  phone?: string;
  due: number;
  creditLimit?: number;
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
};

type InvoiceItem = PickerItem & {
  lineId?: string;
  quantity: number;
  selectedUnit: string;
  discount: number;
  tax: number;
  manualTotal?: number;
};

const paymentTypes = ['cash', 'bkash', 'nagad', 'rocket', 'bank', 'cheque'];
const moreOptions = ['share_invoice', 'print', 'whatsapp', 'download_pdf', 'duplicate_invoice'];
const settings = [
  'vat',
  'barcode_scanner',
  'auto_print',
  'due_reminder',
  'customer_note',
  'transport_info',
  'delivery_charge',
];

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

const mapCustomerRow = (row: DbRow): Customer => ({
  id: String(row.id),
  name: String(row.name ?? 'Customer'),
  phone: row.phone ? String(row.phone) : undefined,
  due: Number(row.current_balance ?? row.opening_balance ?? 0),
  creditLimit: Number(row.credit_limit ?? 0) || 0,
});

const mapProductRow = (row: InventoryProductRow): PickerItem => {
  const pUnit = row.unit ? getUnitCode(row.unit) : 'PCS';
  const sUnit = row.secondary_unit ? getUnitCode(row.secondary_unit) : null;
  const rate = Number(row.sale_price ?? 0);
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
  };
};

const mergeCustomers = (priority: Customer[], rows: Customer[]) => {
  const seen = new Set<string>();
  return [...priority, ...rows].filter((customer) => {
    if (seen.has(customer.id)) return false;
    seen.add(customer.id);
    return true;
  });
};

export default function SaleInvoiceScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const appSettings = useSettingsStore((state) => state.settings);
  const invoiceSettings = appSettings.invoice;
  const taxSettings = appSettings.tax;
  const editingSale = route?.params?.sale as SaleDraftRecord | undefined;
  const initialCustomer =
    (route?.params?.customer as Customer | undefined) ??
    (editingSale ? { id: editingSale.id, name: editingSale.customerName, due: editingSale.partyBalance } : undefined);
  const editingItems: InvoiceItem[] =
    editingSale?.items.map((item) => ({
      id: item.id,
      name: item.name,
      stock: 0,
      rate: item.rate,
      units: [item.unit],
      lineId: item.id,
      quantity: item.quantity,
      selectedUnit: item.unit,
      discount: 0,
      tax: 0,
      manualTotal: item.amount,
    })) ?? [];

  const [mode, setMode] = useState<SaleMode>('credit');
  const [invoiceNo, setInvoiceNo] = useState(editingSale?.invoiceNo ?? getInvoiceNumber(appSettings));
  const [invoiceDate, setInvoiceDate] = useState(editingSale?.date ?? formatInputDate(new Date()));
  const [customers, setCustomers] = useState<Customer[]>(initialCustomer ? [initialCustomer] : []);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(initialCustomer ?? null);
  const [customerQuery, setCustomerQuery] = useState(initialCustomer?.name ?? '');
  const [showCustomerList, setShowCustomerList] = useState(false);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>(editingItems);
  const [manualTotal, setManualTotal] = useState(editingSale ? String(editingSale.total) : '0');
  const [receivedChecked, setReceivedChecked] = useState(editingSale ? editingSale.received > 0 : true);
  const [receivedAmount, setReceivedAmount] = useState(editingSale ? String(editingSale.received) : '0');
  const [paymentType, setPaymentType] = useState(editingSale?.paymentType ?? 'cash');
  const [notes, setNotes] = useState(editingSale?.notes ?? '');
  const [quickPartyVisible, setQuickPartyVisible] = useState(false);
  const [itemPickerVisible, setItemPickerVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [balanceType, setBalanceType] = useState<BalanceType>('receive');
  const [itemSearch, setItemSearch] = useState('');
  const [pickerProducts, setPickerProducts] = useState<PickerItem[]>([]);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    vat: taxSettings.enabled,
    barcode_scanner: true,
    auto_print: invoiceSettings.autoPrint,
    due_reminder: true,
    customer_note: true,
    transport_info: false,
    delivery_charge: false,
  });
  const [invoicePrefix, setInvoicePrefix] = useState(invoiceSettings.invoicePrefix);
  const incomingSaleItem = route?.params?.saleItem as InvoiceItem | undefined;

  const filteredCustomers = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) => customer.name.toLowerCase().includes(query) || customer.phone?.includes(query));
  }, [customerQuery, customers]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    if (!query) return pickerProducts;
    return pickerProducts.filter((item) => item.name.toLowerCase().includes(query));
  }, [itemSearch, pickerProducts]);

  const itemTotal = useMemo(
    () =>
      invoiceItems.reduce((sum, item) => {
        const lineBeforeTax = item.quantity * item.rate - item.discount;
        return sum + (item.manualTotal ?? lineBeforeTax + item.tax);
      }, 0),
    [invoiceItems],
  );

  const totalAmount = invoiceItems.length ? itemTotal : parseFloat(manualTotal) || 0;
  const received = mode === 'credit' && receivedChecked ? parseFloat(receivedAmount) || 0 : 0;
  const balanceDue = Math.max(totalAmount - received, 0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;

      Promise.all([
        repositories.customers.list({
          where: { company_id: companyId, status: 'active' },
          orderBy: 'name',
          order: 'ASC',
        }),
        listProducts(companyId),
      ])
        .then(([customerRows, productRows]) => {
          if (!active) return;
          const nextCustomers = customerRows.map(mapCustomerRow);
          setCustomers(mergeCustomers(initialCustomer ? [initialCustomer] : [], nextCustomers));
          setPickerProducts(productRows.map(mapProductRow));
        })
        .catch((error) => {
          console.warn('Failed to load sale form data', error);
        });

      return () => {
        active = false;
      };
    }, [companyId, initialCustomer?.id, initialCustomer?.name]),
  );

  useEffect(() => {
    if (!incomingSaleItem?.lineId) return;

    setInvoiceItems((current) => {
      if (current.some((item) => item.lineId === incomingSaleItem.lineId)) return current;
      return [...current, incomingSaleItem];
    });
    setManualTotal(String(incomingSaleItem.manualTotal ?? incomingSaleItem.quantity * incomingSaleItem.rate));
  }, [incomingSaleItem]);

  useEffect(() => {
    setInvoicePrefix(invoiceSettings.invoicePrefix);
    setSettingValues((current) => ({
      ...current,
      vat: taxSettings.enabled,
      auto_print: invoiceSettings.autoPrint,
    }));
    if (!editingSale) {
      setInvoiceNo(getInvoiceNumber(appSettings));
    }
  }, [appSettings, editingSale, invoiceSettings.invoicePrefix, invoiceSettings.autoPrint, taxSettings.enabled]);

  const getAutomaticTax = (baseAmount: number) => {
    const defaultTax = getDefaultTax(appSettings);
    if (!taxSettings.enabled || !defaultTax || defaultTax.mode === 'inclusive') return 0;
    return Number(calculateDefaultTax(appSettings, baseAmount).toFixed(2));
  };

  const selectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerQuery(customer.name);
    setShowCustomerList(false);
  };

  const saveQuickParty = async () => {
    const name = partyName.trim();
    if (!name) return;
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before adding a party.');
      return;
    }

    const balance = parseFloat(openingBalance) || 0;
    const signedBalance = balanceType === 'receive' ? balance : -balance;
    const created = await repositories.customers.create({
      company_id: companyId,
      name,
      phone: partyPhone.trim(),
      email: '',
      address: '',
      opening_balance: signedBalance,
      current_balance: signedBalance,
      credit_limit: 0,
      status: 'active',
    } as Partial<DbRow>);
    const newCustomer = mapCustomerRow(created);

    setCustomers((current) => [newCustomer, ...current]);
    selectCustomer(newCustomer);
    setPartyName('');
    setPartyPhone('');
    setOpeningBalance('');
    setBalanceType('receive');
    setQuickPartyVisible(false);
  };

  const addInvoiceItem = (item: PickerItem) => {
    setInvoiceItems((current) => {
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
          tax: getAutomaticTax(item.rate),
        },
      ];
    });
    setItemPickerVisible(false);
  };

  const updateInvoiceItem = (id: string, patch: Partial<InvoiceItem>) => {
    setInvoiceItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
  };

  const resetInvoice = () => {
    setInvoiceNo((current) => {
      const nextNumber = (parseInt(current.replace(/\D/g, ''), 10) || invoiceSettings.startingInvoiceNumber) + 1;
      const prefix = current.replace(/[0-9]/g, '') || invoiceSettings.invoicePrefix;
      return `${prefix}${String(nextNumber).padStart(3, '0')}`;
    });
    setSelectedCustomer(null);
    setCustomerQuery('');
    setShowCustomerList(false);
    setInvoiceItems([]);
    setManualTotal('0');
    setReceivedAmount('0');
    setNotes('');
  };

  const saveInvoice = async (startNew = false) => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving invoice.');
      return;
    }
    const customerName = selectedCustomer?.name || customerQuery.trim() || (mode === 'cash' ? 'Cash Sale' : 'Walk-in Customer');
    const paidAmount = mode === 'cash' ? totalAmount : received;

    try {
      let partyId = selectedCustomer?.id ?? null;
      if (!partyId && mode === 'credit' && customerName.trim()) {
        const created = await repositories.customers.create({
          company_id: companyId,
          name: customerName.trim(),
          phone: '',
          email: '',
          address: '',
          opening_balance: 0,
          current_balance: 0,
          credit_limit: 0,
          status: 'active',
        } as Partial<DbRow>);
        partyId = String(created.id);
        const customer = mapCustomerRow(created);
        setCustomers((current) => [customer, ...current]);
        setSelectedCustomer(customer);
      }

      const lines = invoiceItems.length
        ? invoiceItems.map((item) => ({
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
              itemName: customerName || 'Manual sale',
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
        type: 'sale',
        invoiceNo,
        partyId,
        invoiceDate: parseInputDate(invoiceDate),
        status: 'posted',
        paidAmount,
        notes,
        metadata: { mode, paymentType },
        lines,
      });

      if (startNew) {
        resetInvoice();
        return;
      }

      navigation.navigate('InvoicePreview', { saleId: saved?.document.id, invoiceId: saved?.document.id });
    } catch (error) {
      console.warn('Failed to save sale invoice', error);
      Alert.alert('Could not save invoice', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleMoreOption = async (option: string) => {
    setMoreVisible(false);
    try {
      if (option === 'print' || option === 'share_invoice' || option === 'whatsapp' || option === 'download_pdf') {
        Alert.alert('Save Required', 'Please save the invoice first to print or share the invoice document.');
        return;
      }
      if (option === 'duplicate_invoice') {
        setInvoiceNo(getInvoiceNumber(appSettings));
        Alert.alert('Invoice duplicated', 'Current invoice lines are copied. Review and save as a new invoice.');
        return;
      }
      showOfflineOnlyMessage(t(`sale.more.${option}`));
    } catch (error) {
      console.warn('Sale action failed', error);
      Alert.alert('Action failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const renderModeToggle = (value: SaleMode) => {
    const selected = mode === value;
    return (
      <TouchableOpacity
        style={[styles.segmentButton, selected && styles.segmentActive]}
        activeOpacity={0.82}
        onPress={() => setMode(value)}
      >
        <Text style={[styles.segmentText, selected && styles.segmentTextActive]} allowFontScaling={false}>
          {t(`sale.${value}`)}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderSmallField = (label: string, value: string, onChange: (text: string) => void) => (
    <View style={styles.invoiceField}>
      <Text style={styles.invoiceLabel} allowFontScaling={false}>
        {label}
      </Text>
      <View style={styles.invoiceValueRow}>
        <TextInput
          style={styles.invoiceInput}
          value={value}
          onChangeText={onChange}
          keyboardType="numeric"
          allowFontScaling={false}
        />
        <Ionicons name="chevron-down" size={15} color="#969BA7" />
      </View>
    </View>
  );

  const renderCustomerSuggestions = () => {
    if (!showCustomerList || mode !== 'credit') return null;

    return (
      <View style={styles.customerDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>
            {t('sale.showing_from_phone_book')}
          </Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddParty')}>
            <Text style={styles.addPartyText} allowFontScaling={false}>
              {t('sale.add_new_party')}
            </Text>
          </TouchableOpacity>
        </View>

        {filteredCustomers.map((customer) => (
          <TouchableOpacity
            key={customer.id}
            style={styles.customerRow}
            activeOpacity={0.75}
            onPress={() => selectCustomer(customer)}
          >
            <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>
              {customer.name}
            </Text>
            <Text style={[styles.customerDue, customer.due > 0 && styles.customerDueRed]} numberOfLines={1} allowFontScaling={false}>
              {customer.due > 0 ? t('sale.due_amount', { amount: money(customer.due) }) : money(0)}
              {customer.creditLimit && customer.creditLimit > 0 ? ` • Limit: ${money(customer.creditLimit)}` : ''}
            </Text>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderInvoiceItem = (item: InvoiceItem) => {
    const lineTotal = item.manualTotal ?? item.quantity * item.rate - item.discount + item.tax;

    return (
      <View key={item.id} style={styles.invoiceItemCard}>
        <View style={styles.itemCardTop}>
          <View style={styles.itemTitleWrap}>
            <Text style={styles.invoiceItemName} numberOfLines={1} allowFontScaling={false}>
              {item.name}
            </Text>
            <Text style={styles.itemStockText} allowFontScaling={false}>
              {t('sale.stock_count', {
                stock: convertFromBaseQuantity(
                  item.stock,
                  item.selectedUnit,
                  item.unit || item.units[0],
                  item.secondaryUnit,
                  item.conversionRate,
                ).toFixed(1),
                unit: item.selectedUnit,
              })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.removeLineButton}
            activeOpacity={0.7}
            onPress={() => setInvoiceItems((current) => current.filter((row) => row.id !== item.id))}
          >
            <Ionicons name="close" size={18} color="#8C93A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.lineGrid}>
          <View style={styles.qtyControl}>
            <TouchableOpacity
              style={styles.qtyButton}
              activeOpacity={0.75}
              onPress={() => updateInvoiceItem(item.id, { quantity: Math.max(item.quantity - 1, 1) })}
            >
              <Ionicons name="remove" size={17} color="#087EA3" />
            </TouchableOpacity>
            <TextInput
              style={styles.qtyInput}
              value={String(item.quantity)}
              onChangeText={(text) => updateInvoiceItem(item.id, { quantity: parseFloat(text) || 1 })}
              keyboardType="numeric"
              allowFontScaling={false}
            />
            <TouchableOpacity
              style={styles.qtyButton}
              activeOpacity={0.75}
              onPress={() => updateInvoiceItem(item.id, { quantity: item.quantity + 1 })}
            >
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
                    updateInvoiceItem(item.id, {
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
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('sale.rate')}</Text>
            <TextInput
              style={styles.lineInput}
              value={String(item.rate)}
              onChangeText={(text) => updateInvoiceItem(item.id, { rate: parseFloat(text) || 0 })}
              keyboardType="numeric"
              allowFontScaling={false}
            />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('sale.discount')}</Text>
            <TextInput
              style={styles.lineInput}
              value={String(item.discount)}
              onChangeText={(text) => updateInvoiceItem(item.id, { discount: parseFloat(text) || 0 })}
              keyboardType="numeric"
              allowFontScaling={false}
            />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('sale.tax')}</Text>
            <TextInput
              style={styles.lineInput}
              value={String(item.tax)}
              onChangeText={(text) => updateInvoiceItem(item.id, { tax: parseFloat(text) || 0 })}
              keyboardType="numeric"
              allowFontScaling={false}
            />
          </View>
          <View style={styles.lineTotalBox}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('sale.line_total')}</Text>
            <Text style={styles.lineTotalText} numberOfLines={1} allowFontScaling={false}>
              {money(lineTotal)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderPaymentType = () => (
    <View style={styles.sectionBlock}>
      <TouchableOpacity style={styles.paymentRow} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
        <Text style={styles.sectionLabel} allowFontScaling={false}>
          {t('sale.payment_type')}
        </Text>
        <View style={styles.paymentValue}>
          <MaterialCommunityIcons name="cash" size={22} color="#17A56B" />
          <Text style={styles.paymentText} allowFontScaling={false}>
            {t(`sale.payment.${paymentType}`)}
          </Text>
          <Ionicons name="chevron-down" size={16} color="#8B93A0" />
        </View>
      </TouchableOpacity>
      <TouchableOpacity activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
        <Text style={styles.addPaymentText} allowFontScaling={false}>
          {t('sale.add_payment_type')}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('sale.title')}</Text>
        <View style={styles.segmentWrap}>
          {renderModeToggle('credit')}
          {renderModeToggle('cash')}
        </View>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSettingsVisible(true)}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.invoiceTopRow}>
            {renderSmallField(t('sale.invoice_no'), invoiceNo, setInvoiceNo)}
            <View style={styles.invoiceDivider} />
            {renderSmallField(t('sale.date'), invoiceDate, setInvoiceDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.formArea}>
            <View style={styles.customerInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>
                {mode === 'credit' ? t('sale.customer_required') : t('sale.billing_name_optional')}
              </Text>
              <TextInput
                style={styles.customerInput}
                value={customerQuery}
                onChangeText={(text) => {
                  setCustomerQuery(text);
                  setSelectedCustomer(null);
                  setShowCustomerList(true);
                }}
                onFocus={() => setShowCustomerList(true)}
                placeholder={mode === 'credit' ? t('sale.search_customer') : t('sale.billing_name_optional')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderCustomerSuggestions()}

            {selectedCustomer && selectedCustomer.creditLimit && selectedCustomer.creditLimit > 0 ? (
              <View
                style={[
                  styles.creditLimitNotice,
                  selectedCustomer.due > selectedCustomer.creditLimit && styles.creditLimitNoticeWarning,
                ]}
              >
                <Ionicons
                  name={selectedCustomer.due > selectedCustomer.creditLimit ? 'warning' : 'shield-checkmark'}
                  size={16}
                  color={selectedCustomer.due > selectedCustomer.creditLimit ? '#D13D65' : '#087EA3'}
                />
                <Text
                  style={[
                    styles.creditLimitNoticeText,
                    selectedCustomer.due > selectedCustomer.creditLimit && styles.creditLimitNoticeTextWarning,
                  ]}
                  allowFontScaling={false}
                >
                  {t('party.credit_limit')}: {money(selectedCustomer.creditLimit)}
                  {selectedCustomer.due > selectedCustomer.creditLimit
                    ? ` (${t('party.credit_limit_exceeded')})`
                    : ` • Available: ${money(Math.max(0, selectedCustomer.creditLimit - selectedCustomer.due))}`}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity style={styles.addItemsCard} activeOpacity={0.8} onPress={() => navigation.navigate('AddItemsToSale')}>
              <Ionicons name="add-circle" size={25} color="#0D86D9" />
              <Text style={styles.addItemsText} allowFontScaling={false}>
                {t('sale.add_items_optional')}
              </Text>
            </TouchableOpacity>

            {invoiceItems.map(renderInvoiceItem)}
          </View>

          <View style={styles.totalPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('sale.total_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput
                  style={styles.amountInput}
                  value={invoiceItems.length ? String(Math.round(totalAmount)) : manualTotal}
                  onChangeText={setManualTotal}
                  editable={!invoiceItems.length}
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
              </View>
            </View>

            {mode === 'credit' ? (
              <>
                <TouchableOpacity style={styles.amountRow} activeOpacity={0.78} onPress={() => setReceivedChecked((value) => !value)}>
                  <View style={styles.checkLabelRow}>
                    <View style={[styles.checkbox, receivedChecked && styles.checkboxActive]}>
                      {receivedChecked ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
                    </View>
                    <Text style={styles.amountLabel} allowFontScaling={false}>{t('sale.received')}</Text>
                  </View>
                  <View style={styles.amountInputWrap}>
                    <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                    <TextInput
                      style={styles.amountInput}
                      value={receivedAmount}
                      onChangeText={setReceivedAmount}
                      editable={receivedChecked}
                      keyboardType="numeric"
                      allowFontScaling={false}
                    />
                  </View>
                </TouchableOpacity>

                <View style={styles.amountRow}>
                  <Text style={styles.balanceLabel} allowFontScaling={false}>{t('sale.balance_due')}</Text>
                  <Text style={styles.balanceAmount} allowFontScaling={false}>{money(balanceDue)}</Text>
                </View>
              </>
            ) : null}
          </View>

          {renderPaymentType()}

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>
                  {t('sale.description')}
                </Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('sale.add_note_placeholder')}
                  placeholderTextColor="#969BA7"
                  multiline
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The invoice itself will still be saved locally.')}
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
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The invoice itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#9AA1AD" />
              <Text style={styles.documentText} allowFontScaling={false}>
                {t('sale.add_document')}
              </Text>
            </TouchableOpacity>
            <Text style={styles.uploadHint} allowFontScaling={false}>{t('sale.internet_required')}</Text>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={() => saveInvoice(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('sale.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={() => saveInvoice(false)}>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale.quick_add_party')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setQuickPartyVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.sheetInput}
                value={partyName}
                onChangeText={setPartyName}
                placeholder={t('sale.party_name')}
                placeholderTextColor="#969BA7"
                autoFocus
                allowFontScaling={false}
              />
              <TextInput
                style={styles.sheetInput}
                value={partyPhone}
                onChangeText={setPartyPhone}
                placeholder={t('sale.phone_number')}
                placeholderTextColor="#969BA7"
                keyboardType="phone-pad"
                allowFontScaling={false}
              />
              <TextInput
                style={styles.sheetInput}
                value={openingBalance}
                onChangeText={setOpeningBalance}
                placeholder={t('sale.opening_balance_optional')}
                placeholderTextColor="#969BA7"
                keyboardType="numeric"
                allowFontScaling={false}
              />

              <View style={styles.partyRadioRow}>
                {(['receive', 'pay'] as BalanceType[]).map((type) => (
                  <TouchableOpacity key={type} style={styles.partyRadioOption} activeOpacity={0.75} onPress={() => setBalanceType(type)}>
                    <View style={[styles.smallRadio, balanceType === type && styles.smallRadioActive]}>
                      {balanceType === type ? <View style={styles.smallRadioDot} /> : null}
                    </View>
                    <Text style={[styles.partyRadioText, type === 'receive' ? styles.receiveText : styles.payText]} allowFontScaling={false}>
                      {t(`sale.${type === 'receive' ? 'to_receive' : 'to_pay'}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.sheetPrimaryButton} activeOpacity={0.84} onPress={saveQuickParty}>
                <Text style={styles.sheetPrimaryText} allowFontScaling={false}>{t('sale.save_party')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={itemPickerVisible} transparent animationType="slide" onRequestClose={() => setItemPickerVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setItemPickerVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.itemSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale.select_items')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setItemPickerVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemSearchRow}>
                <Ionicons name="search-outline" size={22} color="#087EA3" />
                <TextInput
                  style={styles.itemSearchInput}
                  value={itemSearch}
                  onChangeText={setItemSearch}
                  placeholder={t('sale.search_item')}
                  placeholderTextColor="#9AA1AD"
                  allowFontScaling={false}
                />
                <TouchableOpacity
                  style={styles.scanButton}
                  activeOpacity={0.75}
                  onPress={() => Alert.alert('Barcode scanner', 'Type the barcode or item name in search. Camera scanning can be enabled later without changing saved data.')}
                >
                  <Ionicons name="barcode-outline" size={23} color="#087EA3" />
                </TouchableOpacity>
              </View>

              <Text style={styles.recentTitle} allowFontScaling={false}>{t('sale.recent_items')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={styles.itemList}>
                {filteredItems.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.pickerRow} activeOpacity={0.76} onPress={() => addInvoiceItem(item)}>
                    <View style={styles.pickerIcon}>
                      <Ionicons name="cube-outline" size={20} color="#087EA3" />
                    </View>
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                      <Text style={styles.pickerMeta} allowFontScaling={false}>
                        {money(item.rate)} - {t('sale.stock_count', { stock: item.stock, unit: item.units[0] })}
                      </Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale.payment_type')}</Text>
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
                  <Text style={styles.optionText} allowFontScaling={false}>{t(`sale.payment.${type}`)}</Text>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale.invoice_settings')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`sale.settings.${setting}`)}</Text>
                  <View style={[styles.switchTrack, settingValues[setting] && styles.switchTrackActive]}>
                    <View style={[styles.switchDot, settingValues[setting] && styles.switchDotActive]} />
                  </View>
                </TouchableOpacity>
              ))}

              <View style={styles.prefixBox}>
                <Text style={styles.prefixLabel} allowFontScaling={false}>{t('sale.invoice_prefix')}</Text>
                <TextInput
                  style={styles.prefixInput}
                  value={invoicePrefix}
                  onChangeText={setInvoicePrefix}
                  allowFontScaling={false}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.optionSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('sale.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => handleMoreOption(option)}>
                  <Text style={styles.optionText} allowFontScaling={false}>{t(`sale.more.${option}`)}</Text>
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
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 20, fontWeight: '800', marginLeft: 2 },
  segmentWrap: {
    width: 164,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF1F5',
    flexDirection: 'row',
    padding: 3,
    marginRight: 8,
  },
  segmentButton: { flex: 1, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#12B886', elevation: 2 },
  segmentText: { color: '#7D8490', fontSize: 13, fontWeight: '800' },
  segmentTextActive: { color: COLORS.white },
  keyboardWrap: { flex: 1, backgroundColor: COLORS.white },
  scrollContent: { paddingBottom: 88 },
  invoiceTopRow: {
    minHeight: 94,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingVertical: 16,
    alignItems: 'center',
  },
  invoiceField: { flex: 1 },
  invoiceLabel: { color: '#8A909C', fontSize: 13, fontWeight: '700', marginBottom: 6 },
  invoiceValueRow: { flexDirection: 'row', alignItems: 'center' },
  invoiceInput: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', padding: 0, minWidth: 32 },
  invoiceDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 26 },
  blueSeparator: { height: 16, backgroundColor: '#EAF6FF' },
  formArea: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 36, paddingBottom: 24 },
  customerInputWrap: { position: 'relative', marginBottom: 12 },
  creditLimitNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    marginBottom: 12,
  },
  creditLimitNoticeWarning: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },
  creditLimitNoticeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0369A1',
    flex: 1,
  },
  creditLimitNoticeTextWarning: {
    color: '#BE123C',
  },
  floatingLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 2,
    backgroundColor: COLORS.white,
    color: '#087EA3',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 5,
  },
  customerInput: {
    minHeight: 58,
    borderWidth: 1.4,
    borderColor: '#087EA3',
    borderRadius: 6,
    paddingHorizontal: 18,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
  },
  customerDropdown: {
    borderWidth: 1,
    borderColor: '#E1E5EA',
    borderRadius: 7,
    backgroundColor: COLORS.white,
    marginBottom: 16,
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
  dropdownHint: { color: COLORS.textDark, fontSize: 13, fontWeight: '700', flex: 1 },
  addPartyText: { color: '#087EA3', fontSize: 13, fontWeight: '800' },
  customerRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  customerName: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingRight: 10 },
  customerDue: { color: '#4B5360', fontSize: 12, fontWeight: '700', marginRight: 10 },
  customerDueRed: { color: '#D64F68' },
  addItemsCard: {
    minHeight: 58,
    borderWidth: 1,
    borderColor: '#DFE5EA',
    borderRadius: 7,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  addItemsText: { color: '#087EA3', fontSize: 15, fontWeight: '800', marginLeft: 8 },
  invoiceItemCard: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    backgroundColor: '#FAFDFF',
    padding: 12,
  },
  itemCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  itemTitleWrap: { flex: 1, minWidth: 0 },
  invoiceItemName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  itemStockText: { color: '#7E8794', fontSize: 11, fontWeight: '700', marginTop: 3 },
  removeLineButton: { width: 28, height: 28, alignItems: 'flex-end', justifyContent: 'flex-start' },
  lineGrid: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  qtyControl: {
    width: 116,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  qtyButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  qtyInput: { flex: 1, padding: 0, textAlign: 'center', color: COLORS.textDark, fontSize: 13, fontWeight: '800' },
  unitScroll: { flex: 1 },
  unitChip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  unitChipActive: { backgroundColor: '#EAF6FF', borderColor: '#087EA3' },
  unitChipText: { color: '#687080', fontSize: 11, fontWeight: '800' },
  unitChipTextActive: { color: '#087EA3' },
  priceGrid: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  lineMiniField: { flex: 0.8 },
  lineLabel: { color: '#7E8794', fontSize: 10, fontWeight: '800', marginBottom: 4 },
  lineInput: {
    height: 36,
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
  lineTotalText: { color: COLORS.textDark, fontSize: 12, fontWeight: '900', minHeight: 36, paddingTop: 10 },
  totalPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 24, paddingVertical: 18 },
  amountRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountInputWrap: {
    width: 198,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.3,
    borderStyle: 'dashed',
    borderBottomColor: '#767D89',
  },
  takaText: { width: 28, color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountInput: { flex: 1, color: COLORS.textDark, fontSize: 16, fontWeight: '800', paddingVertical: 4, textAlign: 'right' },
  checkLabelRow: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: 25,
    height: 25,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#9EA5AF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  checkboxActive: { backgroundColor: '#0D86D9', borderColor: '#0D86D9' },
  balanceLabel: { color: '#19A875', fontSize: 16, fontWeight: '900' },
  balanceAmount: { color: '#19A875', fontSize: 15, fontWeight: '900' },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingVertical: 18 },
  paymentRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#596170', fontSize: 14, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  addPaymentText: { color: '#087EA3', fontSize: 14, fontWeight: '800', marginTop: 12 },
  attachmentSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 28 },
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
  uploadHint: { color: '#7E8794', fontSize: 11, fontWeight: '600', marginTop: 8 },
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
  itemSearchRow: {
    height: 48,
    borderWidth: 1,
    borderColor: '#DCE5EC',
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    marginBottom: 14,
  },
  itemSearchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingHorizontal: 10 },
  scanButton: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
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
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EFF2F5',
  },
  settingText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  switchTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#DDE2E8',
    padding: 3,
  },
  switchTrackActive: { backgroundColor: '#12B886' },
  switchDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.white },
  switchDotActive: { alignSelf: 'flex-end' },
  prefixBox: { marginTop: 16 },
  prefixLabel: { color: '#687080', fontSize: 12, fontWeight: '800', marginBottom: 6 },
  prefixInput: {
    height: 48,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 7,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 14,
  },
});
