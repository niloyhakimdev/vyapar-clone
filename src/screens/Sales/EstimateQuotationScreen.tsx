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
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { queryAll } from '../../database/sqlite';
import { InventoryProductRow, listProducts } from '../../services/InventoryQueryService';
import { nextDocumentNumber, saveDocument } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

import { convertUnitPrice, getAvailableProductUnits, getUnitCode } from '../../utils/unitConversion';

type BalanceType = 'receive' | 'pay';

type Customer = {
  id: string;
  name: string;
  phone?: string;
  balance: number;
};

type QuoteItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  price: number;
  discount: number;
  tax: number;
  units?: string[];
  secondaryUnit?: string;
  conversionRate?: number;
};

type InventoryItem = {
  id: string;
  name: string;
  stock: number;
  price: number;
  units: string[];
  secondaryUnit?: string;
  conversionRate?: number;
  category: string;
};

const categories = ['all', 'pipe', 'sanitary', 'hardware', 'fittings'];
const moreOptions = ['whatsapp_share', 'generate_pdf', 'print_quotation', 'duplicate', 'convert_to_sale', 'convert_to_sale_order', 'delete', 'save_draft'];
const settings = ['auto_numbering', 'pdf_branding', 'vat_settings', 'signature_support', 'quotation_validity', 'transport_charge', 'customer_note'];

const money = (amount: number) => `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function loadCustomers(companyId: string): Promise<Customer[]> {
  const rows = await queryAll<{
    id: string;
    name: string;
    phone?: string | null;
    current_balance: number;
  }>(
    'SELECT id, name, phone, current_balance FROM customers WHERE company_id = ? AND is_deleted = 0 ORDER BY name ASC',
    [companyId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    phone: row.phone ?? undefined,
    balance: Number(row.current_balance ?? 0),
  }));
}

function mapProductToPickerItem(product: InventoryProductRow): InventoryItem {
  return {
    id: product.id,
    name: product.name,
    stock: Number(product.current_stock ?? 0),
    price: Number(product.sale_price ?? 0),
    units: getAvailableProductUnits(product.unit, product.secondary_unit),
    secondaryUnit: product.secondary_unit ? getUnitCode(product.secondary_unit) : undefined,
    conversionRate: product.conversion_rate ? Number(product.conversion_rate) : undefined,
    category: product.category_name || 'Uncategorized',
  };
}

function formatInputDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function parseInputDate(value: string) {
  const [rawDay, rawMonth, rawYear] = value.split('/');
  const day = Number(rawDay);
  const month = Number(rawMonth) - 1;
  const year = Number(rawYear);
  if (!day || month < 0 || !year) return new Date();
  return new Date(year, month, day, 12, 0, 0, 0);
}

export default function EstimateQuotationScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const editingEstimate = route?.params?.estimate as any | undefined;
  const routeCustomer =
    (route?.params?.customer as Customer | undefined) ??
    (editingEstimate
      ? {
          id: editingEstimate.id,
          name: editingEstimate.customerName,
          phone: editingEstimate.customerPhone,
          balance: editingEstimate.partyBalance,
        }
      : undefined);
  const editingItems: QuoteItem[] =
    editingEstimate?.items.map((item: any) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      price: item.price,
      discount: item.discount,
      tax: item.tax,
    })) ?? [];

  const [refNo, setRefNo] = useState<string>(editingEstimate?.refNo ?? '');
  const [quoteDate, setQuoteDate] = useState<string>(editingEstimate?.date ?? formatInputDate(new Date()));
  const [customers, setCustomers] = useState<Customer[]>(routeCustomer ? [routeCustomer] : []);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(routeCustomer ?? null);
  const [customerQuery, setCustomerQuery] = useState(routeCustomer?.name ?? '');
  const [showCustomers, setShowCustomers] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>(editingItems);
  const [manualTotal, setManualTotal] = useState(editingEstimate ? String(editingEstimate.total) : '316');
  const [notes, setNotes] = useState(editingEstimate?.notes ?? '');
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [balanceType, setBalanceType] = useState<BalanceType>('receive');
  const [itemSearch, setItemSearch] = useState('');
  const [availableItems, setAvailableItems] = useState<InventoryItem[]>([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [quickPartyVisible, setQuickPartyVisible] = useState(false);
  const [itemPickerVisible, setItemPickerVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_numbering: true,
    pdf_branding: true,
    vat_settings: false,
    signature_support: false,
    quotation_validity: true,
    transport_charge: false,
    customer_note: true,
  });

  useFocusEffect(
    useCallback(() => {
      if (!companyId) return;
      Promise.all([loadCustomers(companyId), listProducts(companyId)])
        .then(([customerRows, products]) => {
          setCustomers(routeCustomer ? [routeCustomer, ...customerRows.filter((row) => row.id !== routeCustomer.id)] : customerRows);
          setAvailableItems(products.map(mapProductToPickerItem));
          if (!refNo) {
            nextDocumentNumber(companyId, 'estimate').then(setRefNo).catch(() => setRefNo('EST-0001'));
          }
        })
        .catch(() => {
          setCustomers(routeCustomer ? [routeCustomer] : []);
          setAvailableItems([]);
        });
    }, [companyId, refNo, routeCustomer]),
  );

  const filteredCustomers = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) => customer.name.toLowerCase().includes(query) || customer.phone?.includes(query));
  }, [customerQuery, customers]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return availableItems.filter((item) => {
      const categoryMatches = activeCategory === 'all' || item.category.toLowerCase() === activeCategory;
      const queryMatches = !query || item.name.toLowerCase().includes(query);
      return categoryMatches && queryMatches;
    });
  }, [activeCategory, availableItems, itemSearch]);

  const itemTotal = useMemo(
    () =>
      quoteItems.reduce((sum, item) => {
        const lineTotal = item.quantity * item.price - item.discount + item.tax;
        return sum + Math.max(lineTotal, 0);
      }, 0),
    [quoteItems],
  );

  const totalAmount = quoteItems.length ? itemTotal : parseFloat(manualTotal) || 0;
  const partyBalance = selectedCustomer?.balance ?? 0;

  const selectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerQuery(customer.name);
    setShowCustomers(false);
  };

  const saveQuickParty = () => {
    const name = partyName.trim();
    if (!name) return;

    const balance = parseFloat(openingBalance) || 0;
    const newCustomer = {
      id: String(Date.now()),
      name,
      phone: partyPhone.trim(),
      balance: balanceType === 'receive' ? balance : -balance,
    };

    setCustomers((current) => [newCustomer, ...current]);
    selectCustomer(newCustomer);
    setPartyName('');
    setPartyPhone('');
    setOpeningBalance('');
    setBalanceType('receive');
    setQuickPartyVisible(false);
  };

  const addQuoteItem = (item: InventoryItem) => {
    setQuoteItems((current) => {
      const existing = current.find((row) => row.id === item.id);
      if (existing) {
        return current.map((row) => (row.id === item.id ? { ...row, quantity: row.quantity + 1 } : row));
      }

      return [
        ...current,
        {
          id: item.id,
          name: item.name,
          quantity: 1,
          unit: item.units[0] || 'PCS',
          price: item.price,
          discount: 0,
          tax: 0,
          units: item.units,
          secondaryUnit: item.secondaryUnit,
          conversionRate: item.conversionRate,
        },
      ];
    });
    setItemPickerVisible(false);
  };

  const updateQuoteItem = (id: string, patch: Partial<QuoteItem>) => {
    setQuoteItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const resetEntry = () => {
    setRefNo((current) => String((parseInt(current, 10) || 0) + 1));
    setSelectedCustomer(null);
    setCustomerQuery('');
    setShowCustomers(false);
    setQuoteItems([]);
    setManualTotal('0');
    setNotes('');
    setTermsExpanded(false);
  };

  const saveEstimate = async (startNew = false) => {
    if (!companyId) return;
    const invoiceNo = refNo || await nextDocumentNumber(companyId, 'estimate');
    const lines = quoteItems.length
      ? quoteItems.map((item) => ({
          productId: item.id,
          itemName: item.name,
          quantity: item.quantity,
          unit: item.unit,
          rate: item.price,
          discountAmount: item.discount,
          taxAmount: item.tax,
        }))
      : [{
          itemName: selectedCustomer?.name || customerQuery.trim() || 'Estimate total',
          quantity: 1,
          unit: 'PCS',
          rate: totalAmount,
        }];
    const saved = await saveDocument({
      companyId,
      userId,
      type: 'estimate',
      invoiceNo,
      partyId: selectedCustomer?.id,
      invoiceDate: parseInputDate(quoteDate).toISOString(),
      status: 'draft',
      notes,
      lines,
    });

    if (startNew) {
      resetEntry();
    }

    navigation.navigate('EstimatePreview', { estimateId: saved?.document.id });
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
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

  const renderCustomerSuggestions = () => {
    if (!showCustomers) return null;

    return (
      <View style={styles.customerDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('estimate_quote.showing_saved_parties')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => setQuickPartyVisible(true)}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('estimate_quote.add_new_party')}</Text>
          </TouchableOpacity>
        </View>

        {filteredCustomers.map((customer) => (
          <TouchableOpacity key={customer.id} style={styles.customerRow} activeOpacity={0.75} onPress={() => selectCustomer(customer)}>
            <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{customer.name}</Text>
            <View style={styles.customerBalanceWrap}>
              {customer.balance > 0 ? <Ionicons name="arrow-up" size={15} color="#D64F68" /> : null}
              <Text style={[styles.customerDue, customer.balance > 0 && styles.customerDueRed]} numberOfLines={1} allowFontScaling={false}>
                {customer.balance > 0 ? t('estimate_quote.due_amount', { amount: money(customer.balance) }) : money(0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderQuoteItem = (item: QuoteItem) => {
    const lineTotal = Math.max(item.quantity * item.price - item.discount + item.tax, 0);

    return (
      <View key={item.id} style={styles.quoteItemCard}>
        <View style={styles.itemCardTop}>
          <View style={styles.itemTitleWrap}>
            <Text style={styles.quoteItemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
            <Text style={styles.quoteMeta} allowFontScaling={false}>{t('estimate_quote.no_stock_ledger_impact')}</Text>
          </View>
          <TouchableOpacity style={styles.removeLineButton} activeOpacity={0.7} onPress={() => setQuoteItems((current) => current.filter((row) => row.id !== item.id))}>
            <Ionicons name="close" size={18} color="#8C93A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.lineGrid}>
          <TextInput style={styles.qtyInput} value={String(item.quantity)} onChangeText={(text) => updateQuoteItem(item.id, { quantity: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          <TouchableOpacity
            style={styles.unitBox}
            activeOpacity={item.units && item.units.length > 1 ? 0.7 : 1}
            onPress={() => {
              if (!item.units || item.units.length <= 1) return;
              const nextUnit = item.unit === item.units[0] ? item.units[1] : item.units[0];
              const nextPrice = item.secondaryUnit && item.conversionRate
                ? convertUnitPrice(item.price, item.unit, nextUnit, item.secondaryUnit, item.conversionRate)
                : item.price;
              updateQuoteItem(item.id, { unit: nextUnit, price: nextPrice });
            }}
          >
            <Text style={styles.unitText} allowFontScaling={false}>{item.unit}</Text>
          </TouchableOpacity>
          <TextInput style={styles.lineInput} value={String(item.price)} onChangeText={(text) => updateQuoteItem(item.id, { price: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          <TextInput style={styles.lineInput} value={String(item.discount)} onChangeText={(text) => updateQuoteItem(item.id, { discount: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
        </View>

        <View style={styles.lineTotalRow}>
          <Text style={styles.lineTotalLabel} allowFontScaling={false}>{t('estimate_quote.line_total')}</Text>
          <Text style={styles.lineTotalText} allowFontScaling={false}>{money(lineTotal)}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('estimate_quote.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSettingsVisible(true)}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.topRow}>
            {renderTopField(t('estimate_quote.ref_no'), refNo, setRefNo)}
            <View style={styles.topDivider} />
            {renderTopField(t('estimate_quote.date'), quoteDate, setQuoteDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.formSection}>
            {selectedCustomer ? (
              <View style={styles.balanceIndicator}>
                <Text style={styles.balanceIndicatorText} numberOfLines={1} allowFontScaling={false}>
                  {t('estimate_quote.party_balance')}: {money(Math.abs(partyBalance))}
                </Text>
              </View>
            ) : null}

            <View style={styles.customerInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('estimate_quote.customer_name_required')}</Text>
              <TextInput
                style={styles.customerInput}
                value={customerQuery}
                onChangeText={(text) => {
                  setCustomerQuery(text);
                  setSelectedCustomer(null);
                  setShowCustomers(true);
                }}
                onFocus={() => setShowCustomers(true)}
                placeholder={t('estimate_quote.customer_name_required')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderCustomerSuggestions()}

            <TouchableOpacity style={styles.addItemsCard} activeOpacity={0.8} onPress={() => setItemPickerVisible(true)}>
              <Ionicons name="add-circle" size={25} color="#0D86D9" />
              <Text style={styles.addItemsText} allowFontScaling={false}>{t('estimate_quote.add_items_optional')}</Text>
            </TouchableOpacity>

            {quoteItems.map(renderQuoteItem)}
          </View>

          <View style={styles.amountPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('estimate_quote.total_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput
                  style={styles.amountInput}
                  value={quoteItems.length ? String(Math.round(totalAmount)) : manualTotal}
                  onChangeText={setManualTotal}
                  editable={!quoteItems.length}
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
              </View>
            </View>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>{t('estimate_quote.description')}</Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('estimate_quote.add_note_placeholder')}
                  placeholderTextColor="#969BA7"
                  multiline
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The estimate itself will still be saved locally.')}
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
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The estimate itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#9AA1AD" />
              <Text style={styles.documentText} allowFontScaling={false}>{t('estimate_quote.add_document')}</Text>
            </TouchableOpacity>
            <Text style={styles.uploadHint} allowFontScaling={false}>{t('estimate_quote.internet_required')}</Text>
          </View>

          <View style={styles.termsSection}>
            <TouchableOpacity style={styles.termsHeader} activeOpacity={0.75} onPress={() => setTermsExpanded((value) => !value)}>
              <Text style={styles.termsTitle} allowFontScaling={false}>{t('estimate_quote.terms_title')}</Text>
              <Ionicons name={termsExpanded ? 'chevron-up' : 'chevron-down'} size={24} color="#087EA3" />
            </TouchableOpacity>
            {termsExpanded ? (
              <View style={styles.termsBody}>
                <Text style={styles.termText} allowFontScaling={false}>{t('estimate_quote.terms.delivery')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('estimate_quote.terms.warranty')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('estimate_quote.terms.validity')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('estimate_quote.terms.payment')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('estimate_quote.terms.transport')}</Text>
                <TouchableOpacity
                  style={styles.templateButton}
                  activeOpacity={0.75}
                  onPress={() => Alert.alert('Offline template', 'Terms typed on this estimate are saved locally with the estimate. Reusable templates can be added later without changing existing data.')}
                >
                  <Text style={styles.templateText} allowFontScaling={false}>{t('estimate_quote.save_template')}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={() => saveEstimate(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('estimate_quote.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={() => saveEstimate(false)}>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('estimate_quote.quick_add_party')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setQuickPartyVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <TextInput style={styles.sheetInput} value={partyName} onChangeText={setPartyName} placeholder={t('estimate_quote.party_name')} placeholderTextColor="#969BA7" autoFocus allowFontScaling={false} />
              <TextInput style={styles.sheetInput} value={partyPhone} onChangeText={setPartyPhone} placeholder={t('estimate_quote.phone_number')} placeholderTextColor="#969BA7" keyboardType="phone-pad" allowFontScaling={false} />
              <TextInput style={styles.sheetInput} value={openingBalance} onChangeText={setOpeningBalance} placeholder={t('estimate_quote.opening_balance')} placeholderTextColor="#969BA7" keyboardType="numeric" allowFontScaling={false} />

              <View style={styles.partyRadioRow}>
                {(['receive', 'pay'] as BalanceType[]).map((type) => (
                  <TouchableOpacity key={type} style={styles.partyRadioOption} activeOpacity={0.75} onPress={() => setBalanceType(type)}>
                    <View style={[styles.smallRadio, balanceType === type && styles.smallRadioActive]}>
                      {balanceType === type ? <View style={styles.smallRadioDot} /> : null}
                    </View>
                    <Text style={[styles.partyRadioText, type === 'receive' ? styles.receiveText : styles.payText]} allowFontScaling={false}>
                      {t(`estimate_quote.${type === 'receive' ? 'to_receive' : 'to_pay'}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.sheetPrimaryButton} activeOpacity={0.84} onPress={saveQuickParty}>
                <Text style={styles.sheetPrimaryText} allowFontScaling={false}>{t('estimate_quote.save_party')}</Text>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('estimate_quote.select_items')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setItemPickerVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemSearchRow}>
                <Ionicons name="search-outline" size={22} color="#087EA3" />
                <TextInput style={styles.itemSearchInput} value={itemSearch} onChangeText={setItemSearch} placeholder={t('estimate_quote.search_item')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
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
                    <Text style={[styles.categoryText, activeCategory === category && styles.categoryTextActive]} allowFontScaling={false}>{t(`estimate_quote.categories.${category}`)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.recentTitle} allowFontScaling={false}>{t('estimate_quote.recent_products')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={styles.itemList}>
                {filteredItems.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.pickerRow} activeOpacity={0.76} onPress={() => addQuoteItem(item)}>
                    <View style={styles.pickerIcon}>
                      <Ionicons name="cube-outline" size={20} color="#087EA3" />
                    </View>
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                      <Text style={styles.pickerMeta} allowFontScaling={false}>{money(item.price)} | {t('estimate_quote.stock_count', { stock: item.stock, unit: item.units[0] })}</Text>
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

      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={() => setSettingsVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setSettingsVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.settingsSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('estimate_quote.settings_title')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`estimate_quote.settings.${setting}`)}</Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('estimate_quote.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => setMoreVisible(false)}>
                  <Text style={[styles.optionText, option === 'delete' && styles.deleteText]} allowFontScaling={false}>{t(`estimate_quote.more.${option}`)}</Text>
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
  formSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 52, paddingBottom: 26 },
  balanceIndicator: { position: 'absolute', right: 24, top: 25 },
  balanceIndicatorText: { color: '#C9505D', fontSize: 12, fontWeight: '800' },
  customerInputWrap: { position: 'relative' },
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
  customerRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  customerName: { flex: 1, color: COLORS.textDark, fontSize: 15, fontWeight: '800', paddingRight: 10 },
  customerBalanceWrap: { flexDirection: 'row', alignItems: 'center', marginRight: 10 },
  customerDue: { color: '#4B5360', fontSize: 12, fontWeight: '800' },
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
    marginTop: 30,
  },
  addItemsText: { color: '#087EA3', fontSize: 15, fontWeight: '800', marginLeft: 8 },
  quoteItemCard: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    backgroundColor: '#FAFDFF',
    padding: 12,
  },
  itemCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  itemTitleWrap: { flex: 1, minWidth: 0 },
  quoteItemName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  quoteMeta: { color: '#0BA679', fontSize: 11, fontWeight: '700', marginTop: 3 },
  removeLineButton: { width: 28, height: 28, alignItems: 'flex-end', justifyContent: 'flex-start' },
  lineGrid: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyInput: {
    flex: 0.75,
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
  unitBox: {
    flex: 0.8,
    height: 38,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitText: { color: '#087EA3', fontSize: 12, fontWeight: '900' },
  lineInput: {
    flex: 0.9,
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
  lineTotalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  lineTotalLabel: { color: '#7E8794', fontSize: 11, fontWeight: '800' },
  lineTotalText: { color: COLORS.textDark, fontSize: 12, fontWeight: '900' },
  amountPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 24, paddingVertical: 26 },
  amountRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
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
  attachmentSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 14 },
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
  termsSection: { backgroundColor: COLORS.white, marginTop: 16, paddingHorizontal: 24, paddingVertical: 18 },
  termsHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  termsTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  termsBody: { borderTopWidth: 1, borderTopColor: '#EDF1F4', paddingTop: 12 },
  termText: { color: '#596170', fontSize: 12, fontWeight: '700', lineHeight: 20, marginBottom: 6 },
  templateButton: { marginTop: 8, alignSelf: 'flex-start' },
  templateText: { color: '#087EA3', fontSize: 13, fontWeight: '900' },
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
});
