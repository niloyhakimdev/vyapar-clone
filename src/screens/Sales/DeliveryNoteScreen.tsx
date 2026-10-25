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

type Customer = {
  id: string;
  name: string;
  phone?: string;
  balance: number;
};

type DeliveryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  deliveryQty: number;
  remainingQty: number;
  rate: number;
  remarks: string;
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

const moreOptions = ['print_delivery_note', 'share_pdf', 'whatsapp_share', 'duplicate', 'convert_to_invoice', 'mark_delivered', 'delete', 'save_draft'];
const settings = ['auto_numbering', 'stock_after_confirm', 'sale_order_link', 'delivery_proof', 'signature_support', 'transport_info', 'delivery_template'];

const money = (amount: number) => `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DeliveryNoteScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const routeCustomer = route?.params?.customer as Customer | undefined;
  const noteId = route?.params?.noteId as string | undefined;

  const [noteNo, setNoteNo] = useState('');
  const [noteDate, setNoteDate] = useState(formatInputDate(new Date()));
  const [deliveryDate, setDeliveryDate] = useState(formatInputDate(new Date()));
  const [customers, setCustomers] = useState<Customer[]>(routeCustomer ? [routeCustomer] : []);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState(['all']);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(routeCustomer ?? null);
  const [customerQuery, setCustomerQuery] = useState(routeCustomer?.name ?? '');
  const [showCustomers, setShowCustomers] = useState(false);
  const [deliveryItems, setDeliveryItems] = useState<DeliveryItem[]>([]);
  const [manualTotal, setManualTotal] = useState('0');
  const [notes, setNotes] = useState('');
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [itemPickerVisible, setItemPickerVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_numbering: true,
    stock_after_confirm: true,
    sale_order_link: true,
    delivery_proof: true,
    signature_support: false,
    transport_info: true,
    delivery_template: true,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) {
        setCustomers(routeCustomer ? [routeCustomer] : []);
        setInventoryItems([]);
        setCategories(['all']);
        return undefined;
      }

      Promise.all([
        repositories.customers.list({
          where: { company_id: companyId, status: 'active' },
          orderBy: 'name',
          order: 'ASC',
        }),
        listProducts(companyId),
        noteId ? getDocumentById(companyId, noteId) : Promise.resolve(null),
        noteNo ? Promise.resolve(noteNo) : nextDocumentNumber(companyId, 'delivery_note'),
      ])
        .then(([customerRows, productRows, existing, nextNo]) => {
          if (!active) return;
          const nextCustomers = customerRows.map(mapCustomerRow);
          const nextProducts = productRows.map(mapProductRow);
          setCustomers(mergeCustomers(routeCustomer ? [routeCustomer] : [], nextCustomers));
          setInventoryItems(nextProducts);
          setCategories(['all', ...Array.from(new Set(nextProducts.map((item) => item.category.toLowerCase())))]);
          if (!noteNo) setNoteNo(nextNo);
          if (existing) {
            const document = existing.document;
            const party = document.party_id
              ? nextCustomers.find((customer) => customer.id === document.party_id) ?? {
                  id: document.party_id,
                  name: document.party_name || 'Walk-in Customer',
                  balance: Number(document.balance_due ?? 0),
                }
              : null;
            setNoteNo(document.invoice_no);
            setNoteDate(formatInputDate(new Date(document.invoice_date)));
            setDeliveryDate(formatInputDate(new Date(document.due_date || document.invoice_date)));
            setSelectedCustomer(party);
            setCustomerQuery(party?.name ?? document.party_name ?? '');
            setManualTotal(String(document.total ?? 0));
            setNotes(document.notes ?? '');
            setDeliveryItems(existing.lines.map((line) => ({
              id: line.product_id || line.id,
              name: line.item_name,
              quantity: Number(line.quantity ?? 0),
              unit: line.unit || 'PCS',
              deliveryQty: Number(line.quantity ?? 0),
              remainingQty: 0,
              rate: Number(line.rate ?? 0),
              remarks: line.serial_no || '',
            })));
          }
        })
        .catch((error) => {
          console.warn('Failed to load delivery note data', error);
        });

      return () => {
        active = false;
      };
    }, [companyId, noteId, noteNo, routeCustomer?.id]),
  );

  const filteredCustomers = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter((customer) => customer.name.toLowerCase().includes(query) || customer.phone?.includes(query));
  }, [customerQuery, customers]);

  const filteredItems = useMemo(() => {
    const query = itemSearch.trim().toLowerCase();
    return inventoryItems.filter((item) => {
      const categoryMatches = activeCategory === 'all' || item.category.toLowerCase() === activeCategory;
      const queryMatches = !query || item.name.toLowerCase().includes(query);
      return categoryMatches && queryMatches;
    });
  }, [activeCategory, itemSearch]);

  const itemTotal = useMemo(
    () => deliveryItems.reduce((sum, item) => sum + item.deliveryQty * item.rate, 0),
    [deliveryItems],
  );

  const totalAmount = deliveryItems.length ? itemTotal : parseFloat(manualTotal) || 0;

  const selectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerQuery(customer.name);
    setShowCustomers(false);
  };

  const addDeliveryItem = (item: InventoryItem) => {
    setDeliveryItems((current) => {
      const existing = current.find((row) => row.id === item.id);
      if (existing) {
        return current.map((row) =>
          row.id === item.id
            ? {
                ...row,
                quantity: row.quantity + 1,
                deliveryQty: row.deliveryQty + 1,
                remainingQty: Math.max(row.quantity + 1 - (row.deliveryQty + 1), 0),
              }
            : row,
        );
      }

      return [
        ...current,
        {
          id: item.id,
          name: item.name,
          quantity: 1,
          unit: item.units[0] || 'PCS',
          deliveryQty: 1,
          remainingQty: 0,
          rate: item.price,
          remarks: '',
          units: item.units,
          secondaryUnit: item.secondaryUnit,
          conversionRate: item.conversionRate,
        },
      ];
    });
    setItemPickerVisible(false);
  };

  const updateDeliveryItem = (id: string, patch: Partial<DeliveryItem>) => {
    setDeliveryItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const resetEntry = () => {
    setNoteNo((current) => String((parseInt(current, 10) || 0) + 1));
    setSelectedCustomer(null);
    setCustomerQuery('');
    setShowCustomers(false);
    setDeliveryItems([]);
    setManualTotal('0');
    setNotes('');
    setTermsExpanded(false);
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
  };

  const saveDeliveryNote = async (startNew = false) => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving delivery note.');
      return;
    }

    try {
      const invoiceNo = noteNo || await nextDocumentNumber(companyId, 'delivery_note');
      const saved = await saveDocument({
        id: noteId,
        companyId,
        userId,
        type: 'delivery_note',
        invoiceNo,
        partyId: selectedCustomer?.id ?? null,
        invoiceDate: parseInputDate(noteDate).toISOString(),
        dueDate: parseInputDate(deliveryDate).toISOString(),
        paidAmount: 0,
        notes,
        status: noteId ? undefined : 'draft',
        metadata: { deliveryDate },
        lines: deliveryItems.length
          ? deliveryItems.map((item) => ({
              productId: item.id,
              itemName: item.name,
              quantity: item.deliveryQty,
              unit: item.unit,
              rate: item.rate,
              serialNo: item.remarks || undefined,
            }))
          : [{
              itemName: selectedCustomer?.name || customerQuery.trim() || 'Manual delivery',
              quantity: 1,
              unit: 'PCS',
              rate: totalAmount,
            }],
      });
      if (!saved) throw new Error('Delivery note was not saved.');

      if (startNew) {
        resetEntry();
        setNoteNo(await nextDocumentNumber(companyId, 'delivery_note'));
        return;
      }
      navigation.navigate('DeliveryNotePreview', { noteId: saved.document.id });
    } catch (error) {
      Alert.alert('Save failed', error instanceof Error ? error.message : 'Could not save delivery note.');
    }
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
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('delivery_note.showing_saved_parties')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddParty')}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('delivery_note.add_new_party')}</Text>
          </TouchableOpacity>
        </View>

        {filteredCustomers.map((customer) => (
          <TouchableOpacity key={customer.id} style={styles.customerRow} activeOpacity={0.75} onPress={() => selectCustomer(customer)}>
            <Text style={styles.customerName} numberOfLines={1} allowFontScaling={false}>{customer.name}</Text>
            <View style={styles.customerBalanceWrap}>
              {customer.balance > 0 ? <Ionicons name="arrow-up" size={15} color="#D64F68" /> : null}
              <Text style={[styles.customerDue, customer.balance > 0 && styles.customerDueRed]} numberOfLines={1} allowFontScaling={false}>
                {customer.balance > 0 ? t('delivery_note.due_amount', { amount: money(customer.balance) }) : money(0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderDeliveryItem = (item: DeliveryItem) => {
    const lineTotal = item.deliveryQty * item.rate;

    return (
      <View key={item.id} style={styles.deliveryItemCard}>
        <View style={styles.itemCardTop}>
          <View style={styles.itemTitleWrap}>
            <Text style={styles.deliveryItemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
            <Text style={styles.deliveryMeta} allowFontScaling={false}>{t('delivery_note.dispatch_tracking')}</Text>
          </View>
          <TouchableOpacity style={styles.removeLineButton} activeOpacity={0.7} onPress={() => setDeliveryItems((current) => current.filter((row) => row.id !== item.id))}>
            <Ionicons name="close" size={18} color="#8C93A0" />
          </TouchableOpacity>
        </View>

        <View style={styles.lineGrid}>
          <TextInput
            style={styles.lineInput}
            value={String(item.quantity)}
            onChangeText={(text) => {
              const quantity = parseFloat(text) || 0;
              updateDeliveryItem(item.id, { quantity, remainingQty: Math.max(quantity - item.deliveryQty, 0) });
            }}
            placeholder={t('delivery_note.quantity_short')}
            placeholderTextColor="#9AA1AD"
            keyboardType="numeric"
            allowFontScaling={false}
          />
          <TouchableOpacity
            style={styles.unitBox}
            activeOpacity={item.units && item.units.length > 1 ? 0.7 : 1}
            onPress={() => {
              if (!item.units || item.units.length <= 1) return;
              const nextUnit = item.unit === item.units[0] ? item.units[1] : item.units[0];
              const nextRate = item.secondaryUnit && item.conversionRate
                ? convertUnitPrice(item.rate, item.unit, nextUnit, item.secondaryUnit, item.conversionRate)
                : item.rate;
              updateDeliveryItem(item.id, { unit: nextUnit, rate: nextRate });
            }}
          >
            <Text style={styles.smallLabel} allowFontScaling={false}>{t('delivery_note.unit')}</Text>
            <Text style={styles.unitText} allowFontScaling={false}>{item.unit}</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.lineInput}
            value={String(item.deliveryQty)}
            onChangeText={(text) => {
              const deliveryQty = parseFloat(text) || 0;
              updateDeliveryItem(item.id, { deliveryQty, remainingQty: Math.max(item.quantity - deliveryQty, 0) });
            }}
            keyboardType="numeric"
            allowFontScaling={false}
          />
          <View style={styles.readOnlyBox}>
            <Text style={styles.smallLabel} allowFontScaling={false}>{t('delivery_note.remaining_short')}</Text>
            <Text style={styles.smallValue} allowFontScaling={false}>{item.remainingQty}</Text>
          </View>
        </View>

        <TextInput
          style={styles.remarksInput}
          value={item.remarks}
          onChangeText={(text) => updateDeliveryItem(item.id, { remarks: text })}
          placeholder={t('delivery_note.remarks')}
          placeholderTextColor="#9AA1AD"
          allowFontScaling={false}
        />

        <View style={styles.lineTotalRow}>
          <Text style={styles.lineTotalLabel} allowFontScaling={false}>{t('delivery_note.delivery_value')}</Text>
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
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('delivery_note.title')}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => saveDeliveryNote(false)}>
          <Ionicons name="share-social-outline" size={23} color="#8A91A0" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setMoreVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={23} color="#8A91A0" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.topRow}>
            {renderTopField(t('delivery_note.note_no'), noteNo, setNoteNo)}
            <View style={styles.topDivider} />
            {renderTopField(t('delivery_note.date'), noteDate, setNoteDate)}
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.formSection}>
            {selectedCustomer ? (
              <View style={styles.balanceIndicator}>
                <Text style={styles.balanceIndicatorText} numberOfLines={1} allowFontScaling={false}>
                  {t('delivery_note.party_balance')}: {money(Math.abs(selectedCustomer.balance))}
                </Text>
              </View>
            ) : null}

            <View style={styles.customerInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('delivery_note.customer_name_required')}</Text>
              <TextInput
                style={styles.customerInput}
                value={customerQuery}
                onChangeText={(text) => {
                  setCustomerQuery(text);
                  setSelectedCustomer(null);
                  setShowCustomers(true);
                }}
                onFocus={() => setShowCustomers(true)}
                placeholder={t('delivery_note.customer_name_required')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
            </View>

            {renderCustomerSuggestions()}

            <View style={styles.dateInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('delivery_note.due_date')}</Text>
              <TextInput style={styles.dateInput} value={deliveryDate} onChangeText={setDeliveryDate} keyboardType="numeric" allowFontScaling={false} />
              <Ionicons name="calendar-outline" size={23} color="#8B929E" />
            </View>

            <TouchableOpacity style={styles.addItemsCard} activeOpacity={0.8} onPress={() => setItemPickerVisible(true)}>
              <Ionicons name="add-circle" size={25} color="#0D86D9" />
              <Text style={styles.addItemsText} allowFontScaling={false}>{t('delivery_note.add_items_optional')}</Text>
            </TouchableOpacity>

            {deliveryItems.map(renderDeliveryItem)}
          </View>

          <View style={styles.amountPanel}>
            <View style={styles.amountRow}>
              <Text style={styles.amountLabel} allowFontScaling={false}>{t('delivery_note.total_amount')}</Text>
              <View style={styles.amountInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput
                  style={styles.amountInput}
                  value={deliveryItems.length ? String(Math.round(totalAmount)) : manualTotal}
                  onChangeText={setManualTotal}
                  editable={!deliveryItems.length}
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
              </View>
            </View>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteWrap}>
                <Text style={styles.floatingLabel} allowFontScaling={false}>{t('delivery_note.description')}</Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('delivery_note.add_note_placeholder')}
                  placeholderTextColor="#969BA7"
                  multiline
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageUpload}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The delivery note itself will still be saved locally.')}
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
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The delivery note itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#9AA1AD" />
              <Text style={styles.documentText} allowFontScaling={false}>{t('delivery_note.add_document')}</Text>
            </TouchableOpacity>
            <Text style={styles.uploadHint} allowFontScaling={false}>{t('delivery_note.internet_required')}</Text>
          </View>

          <View style={styles.termsSection}>
            <TouchableOpacity style={styles.termsHeader} activeOpacity={0.75} onPress={() => setTermsExpanded((value) => !value)}>
              <Text style={styles.termsTitle} allowFontScaling={false}>{t('delivery_note.terms_title')}</Text>
              <Ionicons name={termsExpanded ? 'chevron-up' : 'chevron-down'} size={24} color="#087EA3" />
            </TouchableOpacity>
            {termsExpanded ? (
              <View style={styles.termsBody}>
                <Text style={styles.termText} allowFontScaling={false}>{t('delivery_note.terms.responsibility')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('delivery_note.terms.transport')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('delivery_note.terms.damage')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('delivery_note.terms.return')}</Text>
                <Text style={styles.termText} allowFontScaling={false}>{t('delivery_note.terms.acknowledgement')}</Text>
                <TouchableOpacity
                  style={styles.templateButton}
                  activeOpacity={0.75}
                  onPress={() => Alert.alert('Offline template', 'Terms typed on this delivery note are saved locally with the note. Reusable templates can be added later without changing existing data.')}
                >
                  <Text style={styles.templateText} allowFontScaling={false}>{t('delivery_note.save_template')}</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={() => saveDeliveryNote(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('delivery_note.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={() => saveDeliveryNote(false)}>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('delivery_note.select_items')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setItemPickerVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemSearchRow}>
                <Ionicons name="search-outline" size={22} color="#087EA3" />
                <TextInput style={styles.itemSearchInput} value={itemSearch} onChangeText={setItemSearch} placeholder={t('delivery_note.search_item')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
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
                    <Text style={[styles.categoryText, activeCategory === category && styles.categoryTextActive]} allowFontScaling={false}>{t(`delivery_note.categories.${category}`)}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.recentTitle} allowFontScaling={false}>{t('delivery_note.recent_products')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={styles.itemList}>
                {filteredItems.map((item) => (
                  <TouchableOpacity key={item.id} style={styles.pickerRow} activeOpacity={0.76} onPress={() => addDeliveryItem(item)}>
                    <View style={styles.pickerIcon}>
                      <Ionicons name="cube-outline" size={20} color="#087EA3" />
                    </View>
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                      <Text style={styles.pickerMeta} allowFontScaling={false}>{money(item.price)} | {t('delivery_note.stock_count', { stock: item.stock, unit: item.units[0] })}</Text>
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
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('delivery_note.settings_title')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                  <Ionicons name="close" size={25} color="#8C93A0" />
                </TouchableOpacity>
              </View>

              {settings.map((setting) => (
                <TouchableOpacity key={setting} style={styles.settingRow} activeOpacity={0.75} onPress={() => toggleSetting(setting)}>
                  <Text style={styles.settingText} allowFontScaling={false}>{t(`delivery_note.settings.${setting}`)}</Text>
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
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('delivery_note.more_options')}</Text>
              {moreOptions.map((option) => (
                <TouchableOpacity key={option} style={styles.optionRow} activeOpacity={0.75} onPress={() => setMoreVisible(false)}>
                  <Text style={[styles.optionText, option === 'delete' && styles.deleteText]} allowFontScaling={false}>{t(`delivery_note.more.${option}`)}</Text>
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

function mapCustomerRow(row: DbRow): Customer {
  return {
    id: String(row.id),
    name: String(row.name ?? 'Customer'),
    phone: row.phone ? String(row.phone) : undefined,
    balance: Number(row.current_balance ?? row.opening_balance ?? 0),
  };
}

function mapProductRow(row: InventoryProductRow): InventoryItem {
  return {
    id: row.id,
    name: row.name || 'Unnamed Item',
    stock: Number(row.current_stock ?? 0),
    price: Number(row.sale_price ?? 0),
    units: getAvailableProductUnits(row.unit, row.secondary_unit),
    secondaryUnit: row.secondary_unit ? getUnitCode(row.secondary_unit) : undefined,
    conversionRate: row.conversion_rate ? Number(row.conversion_rate) : undefined,
    category: row.category_name || 'Uncategorized',
  };
}

function mergeCustomers(priority: Customer[], rows: Customer[]) {
  const map = new Map<string, Customer>();
  [...priority, ...rows].forEach((customer) => map.set(customer.id, customer));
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
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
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
  deliveryItemCard: {
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    backgroundColor: '#FAFDFF',
    padding: 12,
  },
  itemCardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  itemTitleWrap: { flex: 1, minWidth: 0 },
  deliveryItemName: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  deliveryMeta: { color: '#0BA679', fontSize: 11, fontWeight: '700', marginTop: 3 },
  removeLineButton: { width: 28, height: 28, alignItems: 'flex-end', justifyContent: 'flex-start' },
  lineGrid: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  readOnlyBox: {
    flex: 0.9,
    height: 42,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  smallLabel: { color: '#8A909C', fontSize: 9, fontWeight: '800' },
  smallValue: { color: COLORS.textDark, fontSize: 12, fontWeight: '900', marginTop: 2 },
  unitBox: {
    flex: 0.9,
    height: 42,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  unitText: { color: '#087EA3', fontSize: 12, fontWeight: '900', marginTop: 2 },
  lineInput: {
    flex: 0.95,
    height: 42,
    borderWidth: 1,
    borderColor: '#087EA3',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 8,
  },
  remarksInput: {
    height: 42,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    marginTop: 10,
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
