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
import { getDocumentById, nextDocumentNumber, saveDocument } from '../../services/DocumentService';
import { InventoryProductRow, listProducts } from '../../services/InventoryQueryService';
import { repositories } from '../../repositories/Repositories';
import type { DbRow } from '../../repositories/BaseRepository';
import { useAuthStore } from '../../store/useAuthStore';

import { convertUnitPrice, getAvailableProductUnits, getUnitCode } from '../../utils/unitConversion';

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
  units: string[];
  secondaryUnit?: string;
  conversionRate?: number;
  category: string;
};

type OrderItem = PickerItem & {
  quantity: number;
  selectedUnit: string;
  discount: number;
  tax: number;
  expectedQty: number;
};

const paymentTypes = ['cash', 'bank', 'mobile_banking', 'cheque', 'card'];
const moreOptions = ['print_purchase_order', 'share_pdf', 'whatsapp_supplier', 'duplicate_order', 'save_draft', 'convert_to_purchase', 'cancel_order', 'delete'];
const settings = ['auto_numbering', 'advance_rules', 'pdf_branding', 'vat_settings', 'delivery_terms', 'warehouse_planning', 'signature_support'];

const money = (amount: number) => `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PurchaseOrderScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const routeSupplier = route?.params?.supplier as Supplier | undefined;
  const orderId = route?.params?.orderId as string | undefined;

  const [orderNo, setOrderNo] = useState('');
  const [orderDate, setOrderDate] = useState(formatInputDate(new Date()));
  const [dueDate, setDueDate] = useState(formatInputDate(new Date()));
  const [suppliers, setSuppliers] = useState<Supplier[]>(routeSupplier ? [routeSupplier] : []);
  const [pickerItems, setPickerItems] = useState<PickerItem[]>([]);
  const [categories, setCategories] = useState(['all']);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(routeSupplier ?? null);
  const [supplierQuery, setSupplierQuery] = useState(routeSupplier?.name ?? '');
  const [showSuppliers, setShowSuppliers] = useState(false);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [manualTotal, setManualTotal] = useState('0');
  const [advanceAmount, setAdvanceAmount] = useState('0');
  const [paymentType, setPaymentType] = useState('cash');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [itemPickerVisible, setItemPickerVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_numbering: true,
    advance_rules: true,
    pdf_branding: true,
    vat_settings: false,
    delivery_terms: true,
    warehouse_planning: true,
    signature_support: false,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) {
        setSuppliers(routeSupplier ? [routeSupplier] : []);
        setPickerItems([]);
        setCategories(['all']);
        return undefined;
      }

      Promise.all([
        repositories.suppliers.list({ where: { company_id: companyId, status: 'active' }, orderBy: 'name', order: 'ASC' }),
        listProducts(companyId),
        orderId ? getDocumentById(companyId, orderId) : Promise.resolve(null),
        orderNo ? Promise.resolve(orderNo) : nextDocumentNumber(companyId, 'purchase_order'),
      ])
        .then(([supplierRows, productRows, existing, nextNo]) => {
          if (!active) return;
          const nextSuppliers = supplierRows.map(mapSupplierRow);
          const nextProducts = productRows.map(mapProductRow);
          setSuppliers(mergeSuppliers(routeSupplier ? [routeSupplier] : [], nextSuppliers));
          setPickerItems(nextProducts);
          setCategories(['all', ...Array.from(new Set(nextProducts.map((item) => item.category)))]);
          if (!orderNo) setOrderNo(nextNo);
          if (existing) {
            const document = existing.document;
            const supplier = document.party_id
              ? nextSuppliers.find((item) => item.id === document.party_id) ?? {
                  id: document.party_id,
                  name: document.party_name || 'Walk-in Supplier',
                  balance: Number(document.balance_due ?? 0),
                }
              : null;
            setOrderNo(document.invoice_no);
            setOrderDate(formatInputDate(new Date(document.invoice_date)));
            setDueDate(formatInputDate(new Date(document.due_date || document.invoice_date)));
            setSelectedSupplier(supplier);
            setSupplierQuery(supplier?.name ?? document.party_name ?? '');
            setManualTotal(String(document.total ?? 0));
            setAdvanceAmount(String(document.paid_amount ?? 0));
            setPaymentType(readMetadataString(document.metadata, 'paymentType') || 'cash');
            setNotes(document.notes ?? '');
            setOrderItems(existing.lines.map((line) => ({
              id: line.product_id || line.id,
              name: line.item_name,
              stock: 0,
              rate: Number(line.rate ?? 0),
              units: [line.unit || 'PCS'],
              category: 'all',
              quantity: Number(line.quantity ?? 0),
              selectedUnit: line.unit || 'PCS',
              discount: Number(line.discount_amount ?? 0),
              tax: Number(line.tax_amount ?? 0),
              expectedQty: Number(line.quantity ?? 0),
            })));
          }
        })
        .catch((error) => console.warn('Failed to load purchase order data', error));

      return () => {
        active = false;
      };
    }, [companyId, orderId, orderNo, routeSupplier?.id]),
  );

  const filteredSuppliers = useMemo(() => {
    const query = supplierQuery.trim().toLowerCase();
    if (!query) return suppliers;
    return suppliers.filter((supplier) => supplier.name.toLowerCase().includes(query) || supplier.phone?.includes(query));
  }, [supplierQuery, suppliers]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return pickerItems.filter((item) => {
      const categoryMatches = activeCategory === 'all' || item.category === activeCategory;
      const queryMatches = !query || item.name.toLowerCase().includes(query);
      return categoryMatches && queryMatches;
    });
  }, [activeCategory, itemSearch]);

  const itemTotal = useMemo(
    () =>
      orderItems.reduce((sum, item) => {
        const line = item.quantity * item.rate - item.discount + item.tax;
        return sum + Math.max(line, 0);
      }, 0),
    [orderItems],
  );

  const totalAmount = orderItems.length ? itemTotal : parseFloat(manualTotal) || 0;
  const advance = parseFloat(advanceAmount) || 0;
  const balanceDue = Math.max(totalAmount - advance, 0);
  const partyBalance = selectedSupplier?.balance ?? 0;

  const saveOrder = async () => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving purchase order.');
      return;
    }

    try {
      const invoiceNo = orderNo || await nextDocumentNumber(companyId, 'purchase_order');
      const saved = await saveDocument({
        id: orderId,
        companyId,
        userId,
        type: 'purchase_order',
        invoiceNo,
        partyId: selectedSupplier?.id ?? null,
        invoiceDate: parseInputDate(orderDate).toISOString(),
        dueDate: parseInputDate(dueDate).toISOString(),
        paidAmount: advance,
        notes,
        status: orderId ? undefined : 'draft',
        metadata: { paymentType },
        lines: orderItems.length
          ? orderItems.map((item) => ({
              productId: item.id,
              itemName: item.name,
              quantity: item.quantity,
              unit: item.selectedUnit,
              rate: item.rate,
              discountAmount: item.discount,
              taxAmount: item.tax,
            }))
          : [{
              itemName: supplierQuery || selectedSupplier?.name || 'Manual purchase order',
              quantity: 1,
              unit: 'PCS',
              rate: totalAmount,
            }],
      });
      if (!saved) throw new Error('Purchase order was not saved.');
      navigation.navigate('PurchaseOrderDetail', { orderId: saved.document.id });
    } catch (error) {
      Alert.alert('Save failed', error instanceof Error ? error.message : 'Could not save purchase order.');
    }
  };

  const selectSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setSupplierQuery(supplier.name);
    setShowSuppliers(false);
  };

  const addOrderItem = (item: PickerItem) => {
    setOrderItems((current) => {
      const existing = current.find((row) => row.id === item.id);
      if (existing) {
        return current.map((row) => (row.id === item.id ? { ...row, quantity: row.quantity + 1, expectedQty: row.expectedQty + 1 } : row));
      }

      return [
        ...current,
        {
          ...item,
          quantity: 1,
          selectedUnit: item.units[0],
          discount: 0,
          tax: 0,
          expectedQty: 1,
        },
      ];
    });
    setItemPickerVisible(false);
  };

  const updateOrderItem = (id: string, patch: Partial<OrderItem>) => {
    setOrderItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const resetEntry = () => {
    setOrderNo((current) => String((parseInt(current, 10) || 0) + 1));
    setSelectedSupplier(null);
    setSupplierQuery('');
    setShowSuppliers(false);
    setOrderItems([]);
    setManualTotal('0');
    setAdvanceAmount('0');
    setNotes('');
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

  const renderSupplierSuggestions = () => {
    if (!showSuppliers) return null;

    return (
      <View style={styles.supplierDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('purchase_order.showing_saved_suppliers')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddParty')}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('purchase_order.add_new_supplier')}</Text>
          </TouchableOpacity>
        </View>

        {filteredSuppliers.map((supplier) => (
          <TouchableOpacity key={supplier.id} style={styles.supplierRow} activeOpacity={0.75} onPress={() => selectSupplier(supplier)}>
            <Text style={styles.supplierName} numberOfLines={1} allowFontScaling={false}>{supplier.name}</Text>
            <View style={styles.supplierBalanceWrap}>
              {supplier.balance > 0 ? <Ionicons name="arrow-up" size={15} color="#D64F68" /> : null}
              <Text style={[styles.supplierDue, supplier.balance > 0 && styles.supplierDueRed]} numberOfLines={1} allowFontScaling={false}>
                {supplier.balance > 0 ? t('purchase_order.due_amount', { amount: money(supplier.balance) }) : money(0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderOrderItem = (item: OrderItem) => {
    const lineTotal = Math.max(item.quantity * item.rate - item.discount + item.tax, 0);

    return (
      <View key={item.id} style={styles.orderItemCard}>
        <View style={styles.itemCardTop}>
          <View style={styles.itemTitleWrap}>
            <Text style={styles.orderItemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
            <Text style={styles.itemStockText} allowFontScaling={false}>{t('purchase_order.no_stock_increase')}</Text>
          </View>
          <TouchableOpacity style={styles.removeLineButton} activeOpacity={0.7} onPress={() => setOrderItems((current) => current.filter((row) => row.id !== item.id))}>
            <Ionicons name="close" size={18} color="#8C93A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.lineGrid}>
          <View style={styles.qtyControl}>
            <TouchableOpacity style={styles.qtyButton} activeOpacity={0.75} onPress={() => updateOrderItem(item.id, { quantity: Math.max(item.quantity - 1, 1), expectedQty: Math.max(item.expectedQty - 1, 1) })}>
              <Ionicons name="remove" size={17} color="#087EA3" />
            </TouchableOpacity>
            <TextInput style={styles.qtyInput} value={String(item.quantity)} onChangeText={(text) => {
              const quantity = parseFloat(text) || 1;
              updateOrderItem(item.id, { quantity, expectedQty: quantity });
            }} keyboardType="numeric" allowFontScaling={false} />
            <TouchableOpacity style={styles.qtyButton} activeOpacity={0.75} onPress={() => updateOrderItem(item.id, { quantity: item.quantity + 1, expectedQty: item.expectedQty + 1 })}>
              <Ionicons name="add" size={17} color="#087EA3" />
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.unitScroll}>
            {item.units.map((unit) => (
              <TouchableOpacity
                key={unit}
                style={[styles.unitChip, item.selectedUnit === unit && styles.unitChipActive]}
                activeOpacity={0.75}
                onPress={() => {
                  const nextRate = item.secondaryUnit && item.conversionRate
                    ? convertUnitPrice(item.rate, item.selectedUnit, unit, item.secondaryUnit, item.conversionRate)
                    : item.rate;
                  updateOrderItem(item.id, { selectedUnit: unit, rate: nextRate });
                }}
              >
                <Text style={[styles.unitChipText, item.selectedUnit === unit && styles.unitChipTextActive]} allowFontScaling={false}>{unit}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.priceGrid}>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase_order.purchase_rate')}</Text>
            <TextInput style={styles.lineInput} value={String(item.rate)} onChangeText={(text) => updateOrderItem(item.id, { rate: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase_order.discount')}</Text>
            <TextInput style={styles.lineInput} value={String(item.discount)} onChangeText={(text) => updateOrderItem(item.id, { discount: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
          <View style={styles.lineMiniField}>
            <Text style={styles.lineLabel} allowFontScaling={false}>{t('purchase_order.tax')}</Text>
            <TextInput style={styles.lineInput} value={String(item.tax)} onChangeText={(text) => updateOrderItem(item.id, { tax: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          </View>
        </View>

        <View style={styles.expectedRow}>
          <Text style={styles.expectedLabel} allowFontScaling={false}>{t('purchase_order.expected_qty')}</Text>
          <TextInput style={styles.expectedInput} value={String(item.expectedQty)} onChangeText={(text) => updateOrderItem(item.id, { expectedQty: parseFloat(text) || 0 })} keyboardType="numeric" allowFontScaling={false} />
          <Text style={styles.lineTotalText} numberOfLines={1} allowFontScaling={false}>{money(lineTotal)}</Text>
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
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('purchase_order.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSettingsVisible(true)}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.topRow}>
            {renderTopField(t('purchase_order.order_no'), orderNo, setOrderNo)}
            <View style={styles.topDivider} />
            {renderTopField(t('purchase_order.date'), orderDate, setOrderDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.formArea}>
            {selectedSupplier ? (
              <View style={styles.balanceIndicator}>
                <Text style={styles.balanceIndicatorText} numberOfLines={1} allowFontScaling={false}>
                  {t('purchase_order.party_balance')}: {money(Math.abs(partyBalance))}
                </Text>
              </View>
            ) : null}

            <View style={styles.supplierInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('purchase_order.party_name_required')}</Text>
              <TextInput
                style={styles.supplierInput}
                value={supplierQuery}
                onChangeText={(text) => {
                  setSupplierQuery(text);
                  setSelectedSupplier(null);
                  setShowSuppliers(true);
                }}
                onFocus={() => setShowSuppliers(true)}
                placeholder={t('purchase_order.search_supplier')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderSupplierSuggestions()}

            <View style={styles.dateInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('purchase_order.due_date')}</Text>
              <TextInput style={styles.dateInput} value={dueDate} onChangeText={setDueDate} keyboardType="numeric" allowFontScaling={false} />
              <Ionicons name="calendar-outline" size={23} color="#8B929E" />
            </View>

            <TouchableOpacity style={styles.addItemsCard} activeOpacity={0.8} onPress={() => setItemPickerVisible(true)}>
              <Ionicons name="add-circle" size={25} color="#0D86D9" />
              <Text style={styles.addItemsText} allowFontScaling={false}>{t('purchase_order.add_items_optional')}</Text>
            </TouchableOpacity>

            {orderItems.map(renderOrderItem)}
          </View>

          <View style={styles.totalPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('purchase_order.total_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput style={styles.amountInput} value={orderItems.length ? String(Math.round(totalAmount)) : manualTotal} onChangeText={setManualTotal} editable={!orderItems.length} keyboardType="numeric" allowFontScaling={false} />
              </View>
            </View>

            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('purchase_order.advance_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput style={styles.amountInput} value={advanceAmount} onChangeText={setAdvanceAmount} keyboardType="numeric" allowFontScaling={false} />
              </View>
            </View>

            <View style={styles.amountRow}>
              <Text style={styles.balanceLabel} allowFontScaling={false}>{t('purchase_order.balance_due')}</Text>
              <Text style={styles.balanceAmount} allowFontScaling={false}>{money(balanceDue)}</Text>
            </View>
          </View>

          <View style={styles.sectionBlock}>
            <TouchableOpacity style={styles.paymentRow} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
              <Text style={styles.sectionLabel} allowFontScaling={false}>{t('purchase_order.payment_type')}</Text>
              <View style={styles.paymentValue}>
                <Ionicons name="cash-outline" size={22} color="#17A56B" />
                <Text style={styles.paymentText} allowFontScaling={false}>{t(`purchase_order.payment.${paymentType}`)}</Text>
                <Ionicons name="chevron-down" size={16} color="#8B93A0" />
              </View>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
              <Text style={styles.addPaymentText} allowFontScaling={false}>{t('purchase_order.add_payment_type')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>{t('purchase_order.description')}</Text>
                <TextInput style={styles.noteInput} value={notes} onChangeText={setNotes} placeholder={t('purchase_order.add_note_placeholder')} placeholderTextColor="#969BA7" multiline allowFontScaling={false} />
              </View>
              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The purchase order itself will still be saved locally.')}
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
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The purchase order itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#9AA1AD" />
              <Text style={styles.documentText} allowFontScaling={false}>{t('purchase_order.add_document')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={resetEntry}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('purchase_order.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={saveOrder}>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase_order.select_items')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setItemPickerVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemSearchRow}>
                <Ionicons name="search-outline" size={22} color="#087EA3" />
                <TextInput style={styles.itemSearchInput} value={itemSearch} onChangeText={setItemSearch} placeholder={t('purchase_order.search_item')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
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
                    <Text style={[styles.categoryText, activeCategory === category && styles.categoryTextActive]} allowFontScaling={false}>{t(`purchase_order.categories.${category}`)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.recentTitle} allowFontScaling={false}>{t('purchase_order.recent_items')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={styles.itemList}>
                {filteredItems.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.pickerRow} activeOpacity={0.76} onPress={() => addOrderItem(item)}>
                    <View style={styles.pickerIcon}>
                      <Ionicons name="cube-outline" size={20} color="#087EA3" />
                    </View>
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                      <Text style={styles.pickerMeta} allowFontScaling={false}>{money(item.rate)} | {t('purchase_order.stock_count', { stock: item.stock, unit: item.units[0] })}</Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase_order.payment_type')}</Text>
              {paymentTypes.map((type) => (
                <TouchableOpacity key={type} style={styles.optionRow} activeOpacity={0.75} onPress={() => {
                  setPaymentType(type);
                  setPaymentVisible(false);
                }}>
                  <Text style={styles.optionText} allowFontScaling={false}>{t(`purchase_order.payment.${type}`)}</Text>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase_order.settings_title')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`purchase_order.settings.${setting}`)}</Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('purchase_order.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => setMoreVisible(false)}>
                  <Text style={[styles.optionText, (option === 'delete' || option === 'cancel_order') && styles.deleteText]} allowFontScaling={false}>{t(`purchase_order.more.${option}`)}</Text>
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

function mapSupplierRow(row: DbRow): Supplier {
  return {
    id: String(row.id),
    name: String(row.name ?? 'Supplier'),
    phone: row.phone ? String(row.phone) : undefined,
    balance: Number(row.current_balance ?? row.opening_balance ?? 0),
  };
}

function mapProductRow(row: InventoryProductRow): PickerItem {
  return {
    id: row.id,
    name: row.name || 'Unnamed Item',
    stock: Number(row.current_stock ?? 0),
    rate: Number(row.purchase_price ?? 0),
    units: getAvailableProductUnits(row.unit, row.secondary_unit),
    secondaryUnit: row.secondary_unit ? getUnitCode(row.secondary_unit) : undefined,
    conversionRate: row.conversion_rate ? Number(row.conversion_rate) : undefined,
    category: (row.category_name || 'uncategorized').toLowerCase(),
  };
}

function mergeSuppliers(priority: Supplier[], rows: Supplier[]) {
  const map = new Map<string, Supplier>();
  [...priority, ...rows].forEach((supplier) => map.set(supplier.id, supplier));
  return Array.from(map.values());
}

function formatInputDate(date: Date) {
  if (Number.isNaN(date.getTime())) return formatInputDate(new Date());
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function parseInputDate(value: string) {
  const [rawDay, rawMonth, rawYear] = value.split('/');
  const day = Number(rawDay);
  const month = Number(rawMonth) - 1;
  const year = Number(rawYear);
  const parsed = day && month >= 0 && year ? new Date(year, month, day, 12, 0, 0, 0) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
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
  dateInputWrap: {
    minHeight: 58,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 30,
  },
  dateInput: { flex: 1, color: COLORS.textDark, fontSize: 16, fontWeight: '800', padding: 0 },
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
  orderItemCard: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    backgroundColor: '#FAFDFF',
    padding: 12,
  },
  itemCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  itemTitleWrap: { flex: 1, minWidth: 0 },
  orderItemName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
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
  expectedRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
  expectedLabel: { flex: 1, color: '#7E8794', fontSize: 11, fontWeight: '800' },
  expectedInput: {
    width: 74,
    height: 36,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
    textAlign: 'center',
  },
  lineTotalText: { minWidth: 92, color: COLORS.textDark, fontSize: 12, fontWeight: '900', textAlign: 'right' },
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
  balanceLabel: { color: '#1BAF7A', fontSize: 16, fontWeight: '900' },
  balanceAmount: { color: '#1BAF7A', fontSize: 16, fontWeight: '900' },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingVertical: 24, marginTop: 16 },
  paymentRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#687080', fontSize: 15, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paymentText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  addPaymentText: { color: '#087EA3', fontSize: 14, fontWeight: '900', marginTop: 18 },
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
