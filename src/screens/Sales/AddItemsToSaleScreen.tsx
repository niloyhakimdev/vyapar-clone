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
import { hasPermission, useSettingsStore } from '../../store/useSettingsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { InventoryProductRow, listInventoryUnits, listProducts } from '../../services/InventoryQueryService';

import { convertUnitPrice, getAvailableProductUnits, getUnitCode } from '../../utils/unitConversion';

type SaleItemSuggestion = {
  id: string;
  name: string;
  purchasePrice: number;
  rate: number;
  stock: number;
  unit: string;
  secondaryUnit?: string;
  conversionRate?: number;
  units: string[];
};

const money = (amount: number) => Number(amount || 0).toFixed(2);
const shortUnit = (unit: string) => {
  const match = unit.match(/\(([^)]+)\)/);
  return match?.[1]?.toUpperCase() || unit;
};

export default function AddItemsToSaleScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const settings = useSettingsStore((state) => state.settings);
  const [savedItems, setSavedItems] = useState<SaleItemSuggestion[]>([]);
  const [unitRows, setUnitRows] = useState<string[]>([]);
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('PCS');
  const [rate, setRate] = useState('');
  const [totalAmount, setTotalAmount] = useState('0.00');
  const [selectedItem, setSelectedItem] = useState<SaleItemSuggestion | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [unitVisible, setUnitVisible] = useState(false);
  const [unitSearch, setUnitSearch] = useState('');

  const qty = parseFloat(quantity) || 1;
  const rateValue = parseFloat(rate) || 0;
  const subtotal = rateValue * qty;

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!companyId) {
        setSavedItems([]);
        setUnitRows([]);
        return undefined;
      }
      Promise.all([listProducts(companyId), listInventoryUnits(companyId)])
        .then(([products, units]) => {
          if (!mounted) return;
          setSavedItems(products.map(productRowToSuggestion));
          setUnitRows(units.map((row) => `${row.name || row.unit} (${row.unit})`));
        })
        .catch(() => {
          if (mounted) {
            setSavedItems([]);
            setUnitRows(['Pieces (PCS)']);
          }
        });
      return () => {
        mounted = false;
      };
    }, [companyId]),
  );

  const filteredItems = useMemo(() => {
    const query = itemName.trim().toLowerCase();
    if (!query) return savedItems;
    return savedItems.filter((item) => item.name.toLowerCase().includes(query));
  }, [itemName, savedItems]);

  const filteredUnits = useMemo(() => {
    const query = unitSearch.trim().toLowerCase();
    if (!query) return unitRows;
    return unitRows.filter((row) => row.toLowerCase().includes(query));
  }, [unitSearch]);

  const pickItem = (item: SaleItemSuggestion) => {
    setSelectedItem(item);
    setItemName(item.name);
    setRate(String(item.rate));
    setUnit(item.unit);
    setQuantity('1');
    setTotalAmount(money(item.rate));
    setShowSuggestions(false);
  };

  const changeQuantity = (text: string) => {
    setQuantity(text);
    const nextQty = parseFloat(text) || 0;
    setTotalAmount(money(nextQty * rateValue));
  };

  const changeRate = (text: string) => {
    setRate(text);
    const nextRate = parseFloat(text) || 0;
    setTotalAmount(money(nextRate * qty));
  };

  const selectUnit = (rawUnit: string) => {
    const nextUnit = shortUnit(rawUnit);
    if (selectedItem?.secondaryUnit && selectedItem?.conversionRate) {
      const convertedRate = convertUnitPrice(selectedItem.rate, selectedItem.unit, nextUnit, selectedItem.secondaryUnit, selectedItem.conversionRate);
      setRate(String(convertedRate));
      setTotalAmount(money(convertedRate * qty));
    }
    setUnit(nextUnit);
    setUnitVisible(false);
  };

  const saveItem = (newAfterSave = false) => {
    if (!hasPermission(settings, 'salesAccess') || !hasPermission(settings, 'createPermission')) {
      Alert.alert('Access restricted', 'Your current role cannot create sales entries.');
      return;
    }
    const name = itemName.trim();
    if (!name) return;

    navigation.navigate({
      name: 'SaleInvoice',
      params: {
        saleItem: {
          lineId: `${Date.now()}-${name}`,
          id: selectedItem?.id || `${Date.now()}`,
          name,
          stock: selectedItem?.stock ?? 0,
          rate: rateValue,
          units: selectedItem ? selectedItem.units : [unit],
          secondaryUnit: selectedItem?.secondaryUnit,
          conversionRate: selectedItem?.conversionRate,
          quantity: qty,
          selectedUnit: unit,
          discount: 0,
          tax: 0,
          manualTotal: parseFloat(totalAmount) || subtotal,
        },
        keepAddingItems: newAfterSave,
      },
      merge: true,
    });

    if (newAfterSave) {
      setSelectedItem(null);
      setItemName('');
      setQuantity('');
      setUnit('PCS');
      setRate('');
      setTotalAmount('0.00');
      setShowSuggestions(false);
      return;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#1C4D58" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {t('sale.add_items_to_sale')}
        </Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.navigate('InventoryUnits')}>
          <Ionicons name="settings-outline" size={24} color="#687080" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.formSection}>
            <View style={styles.itemInputWrap}>
              {showSuggestions ? (
                <Text style={styles.floatingLabel} allowFontScaling={false}>
                  {t('sale.item_name')}
                </Text>
              ) : null}
              <TextInput
                style={[styles.input, showSuggestions && styles.focusedInput]}
                value={itemName}
                onChangeText={(text) => {
                  setItemName(text);
                  setSelectedItem(null);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder={t('sale.item_name')}
                placeholderTextColor="#969BA7"
                autoFocus
                allowFontScaling={false}
              />

              {showSuggestions ? (
                <View style={styles.suggestionBox}>
                  <View style={styles.suggestionHeader}>
                    <Text style={styles.suggestionTitle} allowFontScaling={false}>
                      {t('sale.showing_saved_items')}
                    </Text>
                    <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddItem')}>
                      <Text style={styles.addNewText} allowFontScaling={false}>
                        {t('sale.add_new_item')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {filteredItems.length ? filteredItems.map((item) => (
                    <TouchableOpacity key={item.id} style={styles.suggestionRow} activeOpacity={0.75} onPress={() => pickItem(item)}>
                      <View style={styles.suggestionInfo}>
                        <Text style={styles.suggestionName} numberOfLines={1} allowFontScaling={false}>
                          {item.name}
                        </Text>
                        <View style={styles.suggestionMetaRow}>
                          <Text style={styles.suggestionMeta} numberOfLines={1} allowFontScaling={false}>
                            {t('sale.purchase_price_value', { price: money(item.purchasePrice) })}
                          </Text>
                          <View style={styles.metaDivider} />
                          <Text style={[styles.suggestionMeta, item.stock <= 0 && styles.outStock]} numberOfLines={1} allowFontScaling={false}>
                            {t('sale.in_stock_value', { stock: item.stock })}
                          </Text>
                        </View>
                      </View>
                      <Ionicons name="chevron-forward" size={21} color="#9BA1AA" />
                    </TouchableOpacity>
                  )) : (
                    <View style={styles.emptySuggestion}>
                      <Text style={styles.emptySuggestionText} allowFontScaling={false}>
                        No saved items found. Add an item to inventory first.
                      </Text>
                    </View>
                  )}
                </View>
              ) : null}
            </View>

            <View style={styles.twoColRow}>
              <TextInput
                style={[styles.input, styles.halfInput]}
                value={quantity}
                onChangeText={changeQuantity}
                placeholder={t('sale.quantity')}
                placeholderTextColor="#969BA7"
                keyboardType="numeric"
                allowFontScaling={false}
              />

              <TouchableOpacity style={[styles.input, styles.unitField]} activeOpacity={0.8} onPress={() => setUnitVisible(true)}>
                <Text style={[styles.unitText, unit && styles.unitTextSelected]} allowFontScaling={false}>
                  {unit || t('sale.unit')}
                </Text>
                <Ionicons name="caret-down" size={16} color="#858B96" />
              </TouchableOpacity>
            </View>

            <View style={styles.rateWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>
                {t('sale.rate_price_unit')}
              </Text>
              <TextInput
                style={styles.input}
                value={rate}
                onChangeText={changeRate}
                placeholder={t('sale.rate_price_unit')}
                placeholderTextColor="#969BA7"
                keyboardType="numeric"
                allowFontScaling={false}
              />
            </View>
          </View>

          <View style={styles.blueSeparator} />

          <View style={styles.totalSection}>
            <Text style={styles.totalTitle} allowFontScaling={false}>
              {t('sale.totals_taxes')}
            </Text>
            <View style={styles.totalDivider} />

            <View style={styles.totalRow}>
              <Text style={styles.subtotalLabel} allowFontScaling={false}>
                {t('sale.subtotal_rate_qty')}
              </Text>
              <Text style={styles.subtotalValue} allowFontScaling={false}>
                {'\u09F3'} {money(subtotal)}
              </Text>
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalAmountLabel} allowFontScaling={false}>
                {t('sale.total_amount_colon')}
              </Text>
              <View style={styles.totalInputWrap}>
                <Text style={styles.takaText} allowFontScaling={false}>{'\u09F3'}</Text>
                <TextInput
                  style={styles.totalInput}
                  value={totalAmount}
                  onChangeText={setTotalAmount}
                  keyboardType="numeric"
                  allowFontScaling={false}
                />
              </View>
            </View>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.82} onPress={() => saveItem(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('sale.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.82} onPress={() => saveItem(false)}>
            <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={unitVisible} transparent animationType="slide" onRequestClose={() => setUnitVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setUnitVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.unitSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>
                  {t('sale.change_item_unit')}
                </Text>
                <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={() => setUnitVisible(false)}>
                  <Ionicons name="close" size={28} color={COLORS.textDark} />
                </TouchableOpacity>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={24} color="#8F97A4" />
                <TextInput
                  style={styles.unitSearchInput}
                  value={unitSearch}
                  onChangeText={setUnitSearch}
                  placeholder={t('sale.search_unit')}
                  placeholderTextColor="#8F97A4"
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.addUnitButton}
                activeOpacity={0.75}
                onPress={() => {
                  setUnitVisible(false);
                  navigation.navigate('InventoryUnits');
                }}
              >
                <Text style={styles.addNewText} allowFontScaling={false}>
                  {t('sale.add_new_unit')}
                </Text>
              </TouchableOpacity>

              <ScrollView showsVerticalScrollIndicator={false}>
                {filteredUnits.map((row) => (
                  <TouchableOpacity
                    key={row}
                    style={styles.unitRow}
                    activeOpacity={0.75}
                    onPress={() => selectUnit(row)}
                  >
                    <Text style={styles.unitRowText} allowFontScaling={false}>{row}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

function productRowToSuggestion(row: InventoryProductRow): SaleItemSuggestion {
  const units = getAvailableProductUnits(row.unit, row.secondary_unit);
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    purchasePrice: Number(row.purchase_price ?? 0),
    rate: Number(row.sale_price ?? 0),
    stock: Number(row.current_stock ?? 0),
    unit: String(units[0] || 'PCS'),
    secondaryUnit: row.secondary_unit ? getUnitCode(row.secondary_unit) : undefined,
    conversionRate: row.conversion_rate ? Number(row.conversion_rate) : undefined,
    units,
  };
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF3',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 19, fontWeight: '800', marginLeft: 4 },
  keyboardWrap: { flex: 1, backgroundColor: '#F5F6F8' },
  scrollContent: { paddingBottom: 86 },
  formSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 48, paddingBottom: 28 },
  itemInputWrap: { position: 'relative', zIndex: 4 },
  floatingLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 5,
    backgroundColor: COLORS.white,
    color: '#087EA3',
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 5,
  },
  input: {
    minHeight: 58,
    borderWidth: 1.2,
    borderColor: '#9FA6B0',
    borderRadius: 6,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    paddingHorizontal: 16,
    backgroundColor: COLORS.white,
  },
  focusedInput: { borderWidth: 2, borderColor: '#087EA3' },
  suggestionBox: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: '#E1E5EA',
    elevation: 3,
    marginTop: -1,
    marginBottom: 24,
  },
  suggestionHeader: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F4',
  },
  suggestionTitle: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  addNewText: { color: '#087EA3', fontSize: 14, fontWeight: '800' },
  suggestionRow: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  suggestionInfo: { flex: 1, minWidth: 0 },
  suggestionName: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', marginBottom: 10 },
  suggestionMetaRow: { flexDirection: 'row', alignItems: 'center' },
  suggestionMeta: { color: '#6F7682', fontSize: 12, fontWeight: '700', maxWidth: 155 },
  metaDivider: { width: 1, height: 18, backgroundColor: '#DEE2E8', marginHorizontal: 16 },
  outStock: { color: '#D64F68' },
  emptySuggestion: { minHeight: 74, justifyContent: 'center', paddingHorizontal: 22 },
  emptySuggestionText: { color: '#6F7682', fontSize: 13, fontWeight: '800' },
  twoColRow: { flexDirection: 'row', gap: 18, marginTop: 40 },
  halfInput: { flex: 1 },
  unitField: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unitText: { color: '#969BA7', fontSize: 16, fontWeight: '700' },
  unitTextSelected: { color: COLORS.textDark },
  rateWrap: { position: 'relative', marginTop: 40 },
  blueSeparator: { height: 16, backgroundColor: '#F0F2F4' },
  totalSection: { backgroundColor: COLORS.white, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 32 },
  totalTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '800', marginBottom: 22 },
  totalDivider: { height: 1, backgroundColor: '#E3E6EA', marginBottom: 20 },
  totalRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subtotalLabel: { color: '#777E89', fontSize: 13, fontWeight: '800', flex: 1 },
  subtotalValue: { color: '#5F6773', fontSize: 13, fontWeight: '800' },
  totalAmountLabel: { color: COLORS.textDark, fontSize: 17, fontWeight: '900', flex: 1 },
  totalInputWrap: {
    width: 140,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1.3,
    borderStyle: 'dashed',
    borderBottomColor: '#767D89',
  },
  takaText: { width: 30, color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  totalInput: { flex: 1, color: COLORS.textDark, fontSize: 16, fontWeight: '800', paddingVertical: 4, textAlign: 'right' },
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
  saveButton: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.secondary },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'flex-end' },
  unitSheet: {
    maxHeight: '82%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 18,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  sheetTitle: { color: COLORS.textDark, fontSize: 18, fontWeight: '900' },
  closeButton: { width: 38, height: 38, alignItems: 'flex-end', justifyContent: 'center' },
  searchBox: {
    height: 54,
    borderRadius: 6,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E8EAEE',
    elevation: 3,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 26,
  },
  unitSearchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingHorizontal: 14 },
  addUnitButton: { marginBottom: 22 },
  unitRow: { minHeight: 58, justifyContent: 'center' },
  unitRowText: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
});
