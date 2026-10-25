import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { adjustStock } from '../../services/InventoryService';
import { InventoryProductRow, listProducts, listStockMovements, StockMovementRow } from '../../services/InventoryQueryService';
import {
  convertToBaseQuantity,
  getAvailableProductUnits,
  getUnitCode,
} from '../../utils/unitConversion';

type AdjustmentType = 'add' | 'reduce' | 'damage' | 'lost' | 'returned';

const adjustmentTypes: AdjustmentType[] = ['add', 'reduce', 'damage', 'lost', 'returned'];

type StockAdjustItem = {
  id: string;
  name: string;
  sku: string;
  stock: number;
  unit: string;
  secondary_unit?: string | null;
  conversion_rate?: number | null;
};

export default function AdjustStockScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [adjustmentType, setAdjustmentType] = useState<AdjustmentType>('add');
  const initialItem = mapRouteItem(route?.params?.item);
  const [items, setItems] = useState<StockAdjustItem[]>(initialItem ? [initialItem] : []);
  const [selectedItem, setSelectedItem] = useState<StockAdjustItem | null>(initialItem);
  const [selectedUnit, setSelectedUnit] = useState<string>(initialItem?.unit ?? 'PCS');
  const [recentMovements, setRecentMovements] = useState<StockMovementRow[]>([]);
  const [adjustmentDate, setAdjustmentDate] = useState(formatInputDate(new Date()));
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');

  const quantityNumber = Number(quantity) || 0;
  const isStockIncrease = adjustmentType === 'add' || adjustmentType === 'returned';

  const effectiveQty = useMemo(() => {
    if (!selectedItem) return quantityNumber;
    return convertToBaseQuantity(
      quantityNumber,
      selectedUnit,
      selectedItem.unit,
      selectedItem.secondary_unit,
      selectedItem.conversion_rate,
    );
  }, [quantityNumber, selectedItem, selectedUnit]);

  const newStock = useMemo(() => {
    const next = isStockIncrease ? (selectedItem?.stock ?? 0) + effectiveQty : (selectedItem?.stock ?? 0) - effectiveQty;
    return Math.max(next, 0);
  }, [effectiveQty, isStockIncrease, selectedItem?.stock]);

  const availableUnits = useMemo(() => {
    if (!selectedItem) return ['PCS'];
    return getAvailableProductUnits(selectedItem.unit, selectedItem.secondary_unit);
  }, [selectedItem]);

  const actionColor = isStockIncrease ? '#12B886' : '#E05E49';

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      Promise.all([listProducts(companyId), listStockMovements(companyId)])
        .then(([productRows, movements]) => {
          if (!active) return;
          const mappedItems = productRows.map(mapProduct);
          setItems(mappedItems);
          setSelectedItem((current) => {
            if (current?.id) return mappedItems.find((item) => item.id === current.id) ?? current;
            return mappedItems[0] ?? null;
          });
          setRecentMovements(movements.slice(0, 5));
        })
        .catch((error) => {
          console.warn('Failed to load stock adjustment data', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const cycleItem = () => {
    if (!items.length) return;
    const currentIndex = items.findIndex((item) => item.id === selectedItem?.id);
    const nextItem = items[(currentIndex + 1) % items.length];
    setSelectedItem(nextItem);
    setSelectedUnit(nextItem.unit);
  };

  const saveAdjustment = async () => {
    if (!companyId || !selectedItem) return;
    try {
      const result = await adjustStock({
        companyId,
        productId: selectedItem.id,
        quantity: quantityNumber,
        unit: selectedUnit,
        direction: isStockIncrease ? 'in' : 'out',
        notes: [
          adjustmentType,
          selectedUnit !== selectedItem.unit ? `${quantityNumber} ${selectedUnit}` : '',
          reason,
          details,
          adjustmentDate,
        ]
          .filter(Boolean)
          .join(' | '),
      });
      if (!result.ok) {
        Alert.alert('Stock adjustment', result.message);
        return;
      }
      navigation.goBack();
    } catch (error) {
      Alert.alert('Stock adjustment', error instanceof Error ? error.message : 'Failed to save stock adjustment.');
    }
  };

  const renderTypeChip = (type: AdjustmentType) => {
    const selected = adjustmentType === type;
    return (
      <TouchableOpacity
        key={type}
        style={[
          styles.typeChip,
          selected && { backgroundColor: type === 'add' || type === 'returned' ? '#E8F8EF' : '#FFF0ED', borderColor: actionColor },
        ]}
        activeOpacity={0.78}
        onPress={() => setAdjustmentType(type)}
      >
        <Text style={[styles.typeChipText, selected && { color: actionColor }]} numberOfLines={1} allowFontScaling={false}>
          {t(`inventory_module.adjustment_types.${type}`)}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {t('item.adjust_stock')}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
            {adjustmentTypes.map(renderTypeChip)}
          </ScrollView>

          <TouchableOpacity style={styles.itemSelect} activeOpacity={0.8} onPress={cycleItem}>
            <View style={styles.itemSelectIcon}>
              <Ionicons name="cube-outline" size={22} color="#087EA3" />
            </View>
            <View style={styles.itemSelectTextWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('inventory_module.item_select')}</Text>
              <Text style={styles.itemName} allowFontScaling={false}>{selectedItem?.name ?? t('inventory_module.item_select')}</Text>
              <Text style={styles.itemMeta} allowFontScaling={false}>{selectedItem?.sku ?? '-'}</Text>
            </View>
            <Ionicons name="chevron-down" size={20} color="#8A909C" />
          </TouchableOpacity>

          <View style={styles.currentStockCard}>
            <Text style={styles.metricLabel} allowFontScaling={false}>{t('inventory_module.current_stock')}</Text>
            <Text style={styles.metricValue} allowFontScaling={false}>{selectedItem?.stock ?? 0} {selectedItem?.unit ?? ''}</Text>
          </View>

          <View style={styles.dateField}>
            <Text style={styles.fieldLabel} allowFontScaling={false}>{t('item.enter_adjustment_date')}</Text>
            <TextInput
              style={styles.dateInput}
              value={adjustmentDate}
              onChangeText={setAdjustmentDate}
              placeholder="21/05/2026"
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
            <TouchableOpacity style={styles.calendarButton} activeOpacity={0.75} onPress={() => setAdjustmentDate(formatInputDate(new Date()))}>
              <Ionicons name="calendar-outline" size={24} color="#087EA3" />
            </TouchableOpacity>
          </View>

          {availableUnits.length > 1 ? (
            <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 18, marginTop: 14 }}>
              {availableUnits.map((u) => {
                const isActive = selectedUnit === u;
                return (
                  <TouchableOpacity
                    key={u}
                    style={{
                      paddingHorizontal: 16,
                      paddingVertical: 8,
                      borderRadius: 16,
                      backgroundColor: isActive ? actionColor : '#EAECEF',
                    }}
                    activeOpacity={0.8}
                    onPress={() => setSelectedUnit(u)}
                  >
                    <Text
                      style={{
                        color: isActive ? COLORS.white : '#4A505A',
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                      allowFontScaling={false}
                    >
                      {u}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          <View style={styles.twoColumnRow}>
            <TextInput
              style={[styles.input, styles.halfInput]}
              value={quantity}
              onChangeText={setQuantity}
              placeholder={`${t('inventory_module.adjustment_qty')} (${selectedUnit})`}
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
            <TextInput
              style={[styles.input, styles.halfInput]}
              value={price}
              onChangeText={setPrice}
              placeholder={t('item.enter_price')}
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
          </View>

          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder={t('inventory_module.reason')}
            placeholderTextColor="#969BA7"
            allowFontScaling={false}
          />

          <TextInput
            style={[styles.input, styles.detailsInput]}
            value={details}
            onChangeText={setDetails}
            placeholder={t('inventory_module.notes')}
            placeholderTextColor="#969BA7"
            multiline
            allowFontScaling={false}
          />

          <View style={styles.previewCard}>
            <Text style={styles.sectionTitle} allowFontScaling={false}>{t('inventory_module.stock_preview')}</Text>
            <View style={styles.previewFlow}>
              <View style={styles.previewMetric}>
                <Text style={styles.previewLabel} allowFontScaling={false}>{t('inventory_module.old_stock')}</Text>
                <Text style={styles.previewValue} allowFontScaling={false}>{selectedItem?.stock ?? 0} {selectedItem?.unit ?? ''}</Text>
              </View>
              <Ionicons name="arrow-forward" size={22} color="#9AA1AD" />
              <View style={styles.previewMetric}>
                <Text style={styles.previewLabel} allowFontScaling={false}>{t('inventory_module.new_stock')}</Text>
                <Text style={[styles.previewValue, { color: actionColor }]} allowFontScaling={false}>{newStock} {selectedItem?.unit ?? ''}</Text>
              </View>
            </View>
          </View>

          <View style={styles.historyCard}>
            <Text style={styles.sectionTitle} allowFontScaling={false}>{t('inventory_module.recent_adjustments')}</Text>
            {recentMovements.map((row) => (
              <View key={row.id} style={styles.historyRow}>
                <View>
                  <Text style={styles.historyName} allowFontScaling={false}>{row.type}</Text>
                  <Text style={styles.historyMeta} allowFontScaling={false}>{formatDisplayDate(row.movement_date)}</Text>
                </View>
                <Text style={[styles.historyQty, { color: Number(row.qty_in) > 0 ? '#12B886' : '#E05E49' }]} allowFontScaling={false}>
                  {Number(row.qty_in) > 0 ? '+' : '-'}{Number(row.qty_in || row.qty_out || 0)} 
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={[styles.saveButton, { backgroundColor: actionColor }]} activeOpacity={0.86} onPress={saveAdjustment}>
            <Text style={styles.saveText} allowFontScaling={false}>
              {isStockIncrease ? t('item.add_stock') : t('item.reduce_stock')}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const mapProduct = (row: InventoryProductRow): StockAdjustItem => ({
  id: row.id,
  name: row.name,
  sku: row.sku || row.barcode || '',
  stock: Number(row.current_stock ?? 0),
  unit: row.unit ? getUnitCode(row.unit) : 'PCS',
  secondary_unit: row.secondary_unit ? getUnitCode(row.secondary_unit) : null,
  conversion_rate: Number(row.conversion_rate) > 0 ? Number(row.conversion_rate) : 1,
});

const mapRouteItem = (item: any): StockAdjustItem | null => {
  if (!item?.id) return null;
  return {
    id: String(item.id),
    name: String(item.name ?? ''),
    sku: String(item.sku ?? item.code ?? ''),
    stock: Number(item.stock ?? item.current_stock ?? 0),
    unit: item.unit ? getUnitCode(item.unit) : 'PCS',
    secondary_unit: item.secondary_unit ? getUnitCode(item.secondary_unit) : null,
    conversion_rate: Number(item.conversion_rate) > 0 ? Number(item.conversion_rate) : 1,
  };
};

const formatInputDate = (value: Date) =>
  value.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

const formatDisplayDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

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
  headerIcon: {
    width: 42,
    height: 42,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 20,
    fontWeight: '800',
    marginLeft: 4,
  },
  keyboardWrap: { flex: 1, backgroundColor: '#F4F6F8' },
  content: {
    paddingTop: 14,
    paddingBottom: 112,
  },
  typeRow: {
    paddingHorizontal: 18,
    gap: 8,
    paddingBottom: 14,
  },
  typeChip: {
    height: 38,
    minWidth: 96,
    borderRadius: 19,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E1E6EC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  typeChipText: {
    color: '#667085',
    fontSize: 12,
    fontWeight: '900',
  },
  itemSelect: {
    marginHorizontal: 18,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D9DEE6',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 1,
  },
  itemSelectIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#EAF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  itemSelectTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  floatingLabel: {
    color: '#087EA3',
    fontSize: 11,
    fontWeight: '900',
    marginBottom: 4,
  },
  itemName: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '900',
  },
  itemMeta: {
    color: '#7A8290',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  currentStockCard: {
    marginHorizontal: 18,
    marginTop: 12,
    backgroundColor: '#EEF7FF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricLabel: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '800',
  },
  metricValue: {
    color: '#087EA3',
    fontSize: 18,
    fontWeight: '900',
  },
  dateField: {
    position: 'relative',
    minHeight: 56,
    marginHorizontal: 18,
    marginTop: 18,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 8,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
  },
  fieldLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 2,
    backgroundColor: COLORS.white,
    color: '#8A909C',
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 4,
  },
  dateInput: {
    minHeight: 54,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
    paddingLeft: 16,
    paddingRight: 58,
  },
  calendarButton: {
    position: 'absolute',
    right: 10,
    top: 8,
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoColumnRow: {
    flexDirection: 'row',
    marginHorizontal: 18,
    gap: 12,
  },
  halfInput: {
    flex: 1,
    marginHorizontal: 0,
  },
  input: {
    minHeight: 54,
    marginHorizontal: 18,
    marginTop: 16,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 8,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '800',
    paddingHorizontal: 16,
  },
  detailsInput: {
    minHeight: 76,
    paddingTop: 16,
    textAlignVertical: 'top',
  },
  previewCard: {
    marginHorizontal: 18,
    marginTop: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    elevation: 1,
  },
  sectionTitle: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 12,
  },
  previewFlow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewMetric: {
    flex: 1,
    backgroundColor: '#F7F8FA',
    borderRadius: 10,
    padding: 12,
  },
  previewLabel: {
    color: '#7A8290',
    fontSize: 11,
    fontWeight: '800',
  },
  previewValue: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '900',
    marginTop: 6,
  },
  historyCard: {
    marginHorizontal: 18,
    marginTop: 16,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    elevation: 1,
  },
  historyRow: {
    minHeight: 46,
    borderTopWidth: 1,
    borderTopColor: '#EEF1F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyName: {
    color: COLORS.textDark,
    fontSize: 13,
    fontWeight: '900',
  },
  historyMeta: {
    color: '#7A8290',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  historyQty: {
    fontSize: 13,
    fontWeight: '900',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
  },
  saveButton: {
    height: 54,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '900',
  },
});
