import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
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
import { useAuthStore } from '../../store/useAuthStore';
import {
  getInventorySummary,
  InventoryCategoryRow,
  InventoryProductRow,
  InventoryUnitRow,
  deleteProductCategory,
  listInventoryUnits,
  listLowStockProducts,
  listProductCategories,
  listProducts,
  saveInventoryUnit,
  saveProductCategory,
} from '../../services/InventoryQueryService';
import { exportAndShareReport, exportReport } from '../../services/ActionService';
import { formatUnitConversion, getUnitCode } from '../../utils/unitConversion';

type StockStatus = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';

type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  category: string;
  salePrice: number;
  purchasePrice: number;
  stock: number;
  minStock: number;
  unit: string;
  secondaryUnit?: string;
  conversionRate?: number;
  location?: string;
  description?: string;
};

type UnitRow = {
  id: string;
  name: string;
  code: string;
  decimal: boolean;
  itemCount?: number;
  stockQty?: number;
};

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const reportFilters = ['today', 'this_week', 'this_month', 'custom'];

const mapProduct = (row: InventoryProductRow): InventoryItem => ({
  id: row.id,
  name: row.name,
  sku: row.sku || '',
  category: row.category_name || 'Uncategorized',
  salePrice: Number(row.sale_price ?? 0),
  purchasePrice: Number(row.purchase_price ?? 0),
  stock: Number(row.current_stock ?? 0),
  minStock: Number(row.low_stock_qty ?? 0),
  unit: row.unit || 'PCS',
  secondaryUnit: row.secondary_unit ? getUnitCode(row.secondary_unit) : undefined,
  conversionRate: row.conversion_rate ? Number(row.conversion_rate) : undefined,
  location: row.location || undefined,
  description: row.description || undefined,
});

const mapUnit = (row: InventoryUnitRow): UnitRow => ({
  id: row.unit,
  name: row.name || row.unit,
  code: row.unit,
  decimal: Boolean(row.decimal),
  itemCount: Number(row.item_count ?? 0),
  stockQty: Number(row.stock_qty ?? 0),
});

function InventoryHeader({ title, navigation, right }: { title: string; navigation: any; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      {right ?? <View style={styles.headerIcon} />}
    </View>
  );
}

function SearchBar({ value, onChangeText, placeholder }: { value: string; onChangeText: (value: string) => void; placeholder: string }) {
  return (
    <View style={styles.searchBar}>
      <Ionicons name="search-outline" size={22} color="#087EA3" />
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9AA1AD"
        allowFontScaling={false}
      />
      <TouchableOpacity style={styles.filterTap}>
        <Ionicons name="filter-outline" size={20} color="#667085" />
      </TouchableOpacity>
    </View>
  );
}

export function InventoryItemsListScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StockStatus>('all');
  const [items, setItems] = useState<InventoryItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listProducts(companyId)
        .then((rows) => {
          if (active) setItems(rows.map(mapProduct));
        })
        .catch((error) => {
          console.warn('Failed to load inventory items', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch = !query
        || item.name.toLowerCase().includes(query)
        || item.sku.toLowerCase().includes(query)
        || item.category.toLowerCase().includes(query);
      const matchesStatus =
        status === 'all'
          || (status === 'in_stock' && item.stock > item.minStock)
          || (status === 'low_stock' && item.stock > 0 && item.stock <= item.minStock)
          || (status === 'out_of_stock' && item.stock <= 0);
      return matchesSearch && matchesStatus;
    });
  }, [items, search, status]);

  const renderItemCard = (item: InventoryItem) => {
    const isLowStock = item.stock <= item.minStock;
    const isOut = item.stock <= 0;

    return (
      <TouchableOpacity
        key={item.id}
        style={styles.itemCard}
        activeOpacity={0.82}
        onPress={() => navigation.navigate('ItemDetails', { item })}
      >
        <View style={styles.thumbnail}>
          <Ionicons name="cube-outline" size={24} color="#087EA3" />
        </View>
        <View style={styles.itemInfo}>
          <View style={styles.itemTopRow}>
            <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
            <View style={[styles.stockPill, isOut ? styles.outPill : isLowStock ? styles.lowPill : styles.inPill]}>
              <Text style={[styles.stockPillText, isOut ? styles.outText : isLowStock ? styles.lowText : styles.inText]} allowFontScaling={false}>
                {isOut ? t('inventory_module.out_of_stock') : isLowStock ? t('inventory_module.low_stock') : t('inventory_module.in_stock')}
              </Text>
            </View>
          </View>
          <Text style={styles.itemMeta} allowFontScaling={false}>{t('inventory_module.sku')}: {item.sku || '-'} - {item.category}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.itemSmallText} allowFontScaling={false}>{t('inventory_module.purchase')}: {money(item.purchasePrice)}</Text>
            <Text style={styles.itemSmallText} allowFontScaling={false}>{t('inventory_module.sale')}: {money(item.salePrice)}</Text>
          </View>
          <Text style={styles.stockText} allowFontScaling={false}>
            {t('inventory_module.stock')}: {item.stock} {item.unit}
            {item.secondaryUnit && item.conversionRate ? ` (${(item.stock * item.conversionRate).toFixed(1).replace(/\.0$/, '')} ${item.secondaryUnit})` : ''}
          </Text>
        </View>
        <View style={styles.itemActions}>
          <TouchableOpacity style={styles.iconTap} onPress={() => navigation.navigate('AddItem', { mode: 'edit', item })}>
            <Ionicons name="pencil-outline" size={19} color="#667085" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconTap} onPress={() => Alert.alert(item.name, `${t('inventory_module.stock')}: ${item.stock} ${item.unit}`)}>
            <Ionicons name="ellipsis-vertical" size={19} color="#667085" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <InventoryHeader title={t('inventory_module.items_list')} navigation={navigation} />
      <View style={styles.screen}>
        <SearchBar value={search} onChangeText={setSearch} placeholder={t('inventory_module.search_items')} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <TouchableOpacity style={styles.filterChip}>
            <Text style={styles.filterChipText} allowFontScaling={false}>{t('inventory_module.all_categories')}</Text>
            <Ionicons name="chevron-down" size={15} color="#667085" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.filterChip}>
            <Text style={styles.filterChipText} allowFontScaling={false}>{t('inventory_module.stock_status')}</Text>
            <Ionicons name="chevron-down" size={15} color="#667085" />
          </TouchableOpacity>
        </ScrollView>

        <View style={styles.statusTabs}>
          {(['all', 'in_stock', 'low_stock', 'out_of_stock'] as StockStatus[]).map((tab) => (
            <TouchableOpacity key={tab} style={[styles.statusTab, status === tab && styles.statusTabActive]} onPress={() => setStatus(tab)}>
              <Text style={[styles.statusTabText, status === tab && styles.statusTabTextActive]} numberOfLines={1} allowFontScaling={false}>
                {t(`inventory_module.${tab}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
          {visibleItems.map(renderItemCard)}
          {!visibleItems.length ? (
            <View style={styles.emptyState}>
              <Ionicons name="cube-outline" size={34} color="#9AA1AD" />
              <Text style={styles.emptyText} allowFontScaling={false}>{t('inventory_module.add_item')}</Text>
            </View>
          ) : null}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.85} onPress={() => navigation.navigate('AddItem')}>
          <Ionicons name="add" size={24} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>{t('inventory_module.add_item')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export function InventoryCategoriesScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [search, setSearch] = useState('');
  const [categoryList, setCategoryList] = useState<Array<{ id: string; name: string; items: number; value: number }>>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const filtered = categoryList.filter((category) => category.name.toLowerCase().includes(search.trim().toLowerCase()));

  const loadCategories = useCallback(async () => {
    if (!companyId) return;
    const rows = await listProductCategories(companyId);
    setCategoryList(rows.map((row: InventoryCategoryRow) => ({
      id: row.id,
      name: row.name,
      items: Number(row.item_count ?? 0),
      value: Number(row.stock_value ?? 0),
    })));
  }, [companyId]);

  useFocusEffect(
    useCallback(() => {
      loadCategories().catch((error) => {
        console.warn('Failed to load inventory categories', error);
      });
    }, [loadCategories]),
  );

  const addCategory = async () => {
    if (!categoryName.trim()) return;
    if (!companyId) return;
    await saveProductCategory(companyId, { id: editingCategoryId ?? undefined, name: categoryName.trim() });
    setCategoryName('');
    setEditingCategoryId(null);
    setModalVisible(false);
    await loadCategories();
  };

  const openEditCategory = (category: { id: string; name: string }) => {
    setEditingCategoryId(category.id);
    setCategoryName(category.name);
    setModalVisible(true);
  };

  const confirmDeleteCategory = (category: { id: string; name: string }) => {
    Alert.alert(category.name, t('common.delete'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteProductCategory(category.id)
            .then(loadCategories)
            .catch((error) => Alert.alert('Error', error instanceof Error ? error.message : 'Delete failed'));
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <InventoryHeader
        title={t('inventory_module.categories')}
        navigation={navigation}
        right={
          <TouchableOpacity style={styles.headerIcon} onPress={() => setModalVisible(true)}>
            <Ionicons name="add-circle-outline" size={24} color="#087EA3" />
          </TouchableOpacity>
        }
      />
      <ScrollView style={styles.screen} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        <SearchBar value={search} onChangeText={setSearch} placeholder={t('inventory_module.search_categories')} />
        <TouchableOpacity style={styles.addCategoryButton} activeOpacity={0.82} onPress={() => setModalVisible(true)}>
          <Ionicons name="add" size={20} color="#087EA3" />
          <Text style={styles.addCategoryButtonText} allowFontScaling={false}>{t('inventory_module.add_category')}</Text>
        </TouchableOpacity>
        {filtered.map((category) => (
          <View key={category.id} style={styles.categoryCard}>
            <View style={styles.categoryIcon}>
              <Ionicons name="folder-open-outline" size={22} color="#087EA3" />
            </View>
            <View style={styles.categoryInfo}>
              <Text style={styles.categoryName} allowFontScaling={false}>{category.name}</Text>
              <Text style={styles.categoryMeta} allowFontScaling={false}>{category.items} {t('inventory_module.items')} - {money(category.value)} {t('inventory_module.stock_value')}</Text>
            </View>
            <View style={styles.rowMenu}>
              <TouchableOpacity style={styles.iconTap} onPress={() => openEditCategory(category)}><Ionicons name="create-outline" size={19} color="#667085" /></TouchableOpacity>
              <TouchableOpacity style={styles.iconTap} onPress={() => Alert.alert(category.name, 'Category merge can be done by editing item categories locally.')}><Ionicons name="git-merge-outline" size={19} color="#667085" /></TouchableOpacity>
              <TouchableOpacity style={styles.iconTap} onPress={() => confirmDeleteCategory(category)}><Ionicons name="trash-outline" size={19} color="#E63946" /></TouchableOpacity>
            </View>
          </View>
        ))}
        {!filtered.length ? (
          <View style={styles.emptyState}>
            <Ionicons name="folder-open-outline" size={34} color="#9AA1AD" />
            <Text style={styles.emptyText} allowFontScaling={false}>{t('inventory_module.add_category')}</Text>
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.unitSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('inventory_module.add_category')}</Text>
                <TouchableOpacity onPress={() => {
                  setModalVisible(false);
                  setEditingCategoryId(null);
                  setCategoryName('');
                }}>
                  <Ionicons name="close" size={24} color="#8A91A0" />
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.modalInput}
                value={categoryName}
                onChangeText={setCategoryName}
                placeholder={t('inventory_module.category_name')}
                placeholderTextColor="#9AA1AD"
                allowFontScaling={false}
              />
              <TouchableOpacity style={styles.primaryButton} onPress={addCategory}>
                <Text style={styles.primaryButtonText} allowFontScaling={false}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

export function InventoryUnitsScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [unitName, setUnitName] = useState('');
  const [shortForm, setShortForm] = useState('');
  const [allowDecimal, setAllowDecimal] = useState(false);

  const loadUnits = useCallback(async () => {
    if (!companyId) return;
    const rows = await listInventoryUnits(companyId);
    setUnits(rows.map(mapUnit));
  }, [companyId]);

  useFocusEffect(
    useCallback(() => {
      loadUnits().catch((error) => {
        console.warn('Failed to load inventory units', error);
      });
    }, [loadUnits]),
  );

  const addUnit = async () => {
    if (!unitName.trim() || !shortForm.trim()) return;
    if (!companyId) return;
    await saveInventoryUnit(companyId, { name: unitName.trim(), code: shortForm.trim().toUpperCase(), decimal: allowDecimal });
    setUnitName('');
    setShortForm('');
    setAllowDecimal(false);
    setModalVisible(false);
    await loadUnits();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <InventoryHeader
        title={t('inventory_module.units')}
        navigation={navigation}
        right={
          <TouchableOpacity style={styles.headerIcon} onPress={() => setModalVisible(true)}>
            <Ionicons name="add-circle-outline" size={24} color="#087EA3" />
          </TouchableOpacity>
        }
      />
      <ScrollView style={styles.screen} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {units.map((unit) => (
          <View key={unit.id} style={styles.unitRow}>
            <View style={styles.unitBadge}>
              <Text style={styles.unitBadgeText} allowFontScaling={false}>{unit.code}</Text>
            </View>
            <View style={styles.unitInfo}>
              <Text style={styles.categoryName} allowFontScaling={false}>{unit.name}</Text>
              <Text style={styles.categoryMeta} allowFontScaling={false}>
                {unit.decimal ? t('inventory_module.decimal_yes') : t('inventory_module.decimal_no')} - {unit.itemCount ?? 0} {t('inventory_module.items')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => Alert.alert(unit.name, `${unit.stockQty ?? 0} ${unit.code}`)}>
              <Ionicons name="chevron-forward" size={20} color="#9AA1AD" />
            </TouchableOpacity>
          </View>
        ))}
        {!units.length ? (
          <View style={styles.emptyState}>
            <Ionicons name="resize-outline" size={34} color="#9AA1AD" />
            <Text style={styles.emptyText} allowFontScaling={false}>{t('inventory_module.add_unit')}</Text>
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.unitSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('inventory_module.add_unit')}</Text>
                <TouchableOpacity onPress={() => setModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#8A91A0" />
                </TouchableOpacity>
              </View>
              <TextInput style={styles.modalInput} value={unitName} onChangeText={setUnitName} placeholder={t('inventory_module.unit_name')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
              <TextInput style={styles.modalInput} value={shortForm} onChangeText={setShortForm} placeholder={t('inventory_module.short_form')} placeholderTextColor="#9AA1AD" allowFontScaling={false} />
              <TouchableOpacity style={styles.switchRow} onPress={() => setAllowDecimal((current) => !current)}>
                <Text style={styles.switchText} allowFontScaling={false}>{t('inventory_module.allow_decimal')}</Text>
                <View style={[styles.smallSwitch, allowDecimal && styles.smallSwitchOn]}>
                  <View style={[styles.smallSwitchKnob, allowDecimal && styles.smallSwitchKnobOn]} />
                </View>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryButton} onPress={addUnit}>
                <Text style={styles.primaryButtonText} allowFontScaling={false}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

export function InventoryLowStockScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [lowItems, setLowItems] = useState<InventoryItem[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listLowStockProducts(companyId)
        .then((rows) => {
          if (active) setLowItems(rows.map(mapProduct));
        })
        .catch((error) => {
          console.warn('Failed to load low stock products', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <InventoryHeader title={t('inventory_module.low_stock_alerts')} navigation={navigation} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        <View style={styles.lowStockSummary}>
          <Ionicons name="alert-circle-outline" size={24} color="#E05E49" />
          <View>
            <Text style={styles.summaryTitle} allowFontScaling={false}>{lowItems.length} {t('inventory_module.low_stock_items')}</Text>
            <Text style={styles.summarySub} allowFontScaling={false}>{t('inventory_module.reorder_hint')}</Text>
          </View>
        </View>

        {lowItems.map((item) => {
          const shortage = Math.max(item.minStock - item.stock, 0);
          return (
            <View key={item.id} style={styles.lowStockCard}>
              <View style={styles.itemTopRow}>
                <Text style={styles.itemName} allowFontScaling={false}>{item.name}</Text>
                <Text style={styles.shortageText} allowFontScaling={false}>{t('inventory_module.shortage')}: {shortage} {item.unit}</Text>
              </View>
              <View style={styles.lowStockGrid}>
                <View style={styles.lowMetric}><Text style={styles.lowLabel}>{t('inventory_module.current')}</Text><Text style={styles.lowValue}>{item.stock} {item.unit}</Text></View>
                <View style={styles.lowMetric}><Text style={styles.lowLabel}>{t('inventory_module.minimum')}</Text><Text style={styles.lowValue}>{item.minStock} {item.unit}</Text></View>
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.outlineAction} onPress={() => navigation.navigate('AdjustStock', { item })}><Text style={styles.outlineActionText}>{t('inventory_module.restock')}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.outlineAction} onPress={() => navigation.navigate('PurchaseOrder')}><Text style={styles.outlineActionText}>{t('inventory_module.purchase_order')}</Text></TouchableOpacity>
                <TouchableOpacity style={styles.outlineAction} onPress={() => navigation.navigate('AddItem', { mode: 'edit', item })}><Text style={styles.outlineActionText}>{t('inventory_module.edit_alert')}</Text></TouchableOpacity>
              </View>
            </View>
          );
        })}
        {!lowItems.length ? (
          <View style={styles.emptyState}>
            <Ionicons name="checkmark-circle-outline" size={34} color="#16A373" />
            <Text style={styles.emptyText} allowFontScaling={false}>{t('inventory_module.low_stock_items')}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

export function InventoryReportScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [activeFilter, setActiveFilter] = useState('this_month');
  const [reportItems, setReportItems] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState({ itemCount: 0, stockQty: 0, stockValue: 0, lowStockCount: 0 });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      Promise.all([getInventorySummary(companyId), listProducts(companyId)])
        .then(([nextSummary, rows]) => {
          if (!active) return;
          setSummary(nextSummary);
          setReportItems(rows.map(mapProduct));
        })
        .catch((error) => {
          console.warn('Failed to load inventory report', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const summaryCards = [
    { key: 'total_stock_value', value: money(summary.stockValue), icon: 'cube-outline', color: '#12B886' },
    { key: 'total_items', value: String(summary.itemCount), icon: 'layers-outline', color: '#087EA3' },
    { key: 'low_stock_items', value: String(summary.lowStockCount), icon: 'alert-circle-outline', color: '#E05E49' },
    { key: 'out_of_stock_items', value: String(reportItems.filter((item) => item.stock <= 0).length), icon: 'ban-outline', color: '#9B6BD6' },
  ];
  const maxStock = Math.max(...reportItems.map((item) => item.stock), 1);
  const chartHeights = reportItems.slice(0, 5).map((item) => Math.max(16, Math.min(96, (item.stock / maxStock) * 96)));
  const topProducts = [...reportItems].sort((a, b) => (b.stock * b.purchasePrice) - (a.stock * a.purchasePrice)).slice(0, 3);

  const handleExport = async (type: string) => {
    if (type === 'share') {
      await exportAndShareReport('inventory_reports', 'pdf');
      return;
    }
    await exportReport('inventory_reports', type === 'excel' ? 'excel' : 'pdf');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <InventoryHeader title={t('inventory_module.inventory_report')} navigation={navigation} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {reportFilters.map((filter) => (
            <TouchableOpacity key={filter} style={[styles.dateChip, activeFilter === filter && styles.dateChipActive]} onPress={() => setActiveFilter(filter)}>
              <Text style={[styles.dateChipText, activeFilter === filter && styles.dateChipTextActive]} allowFontScaling={false}>
                {t(`inventory_module.filters.${filter}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.reportGrid}>
          {summaryCards.map((card) => (
            <View key={card.key} style={styles.reportCard}>
              <Ionicons name={card.icon as any} size={22} color={card.color} />
              <Text style={styles.reportLabel} allowFontScaling={false}>{t(`inventory_module.report.${card.key}`)}</Text>
              <Text style={styles.reportValue} allowFontScaling={false}>{card.value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.analyticsCard}>
          <Text style={styles.sectionTitle} allowFontScaling={false}>{t('inventory_module.inventory_movement')}</Text>
          <View style={styles.barChart}>
            {(chartHeights.length ? chartHeights : [16]).map((height, index) => (
              <View key={index} style={styles.barWrap}>
                <View style={[styles.bar, { height }]} />
              </View>
            ))}
          </View>
        </View>

        <View style={styles.analyticsCard}>
          <Text style={styles.sectionTitle} allowFontScaling={false}>{t('inventory_module.fast_selling_products')}</Text>
          {topProducts.map((item, index) => (
            <View key={item.id} style={styles.simpleReportRow}>
              <Text style={styles.simpleName} allowFontScaling={false}>{index + 1}. {item.name}</Text>
              <Text style={styles.simpleValue} allowFontScaling={false}>{item.stock} {item.unit}</Text>
            </View>
          ))}
          {!topProducts.length ? <Text style={styles.emptyText} allowFontScaling={false}>{t('inventory_module.add_item')}</Text> : null}
        </View>

        <View style={styles.analyticsCard}>
          <Text style={styles.sectionTitle} allowFontScaling={false}>{t('inventory_module.tables')}</Text>
          {['most_sold', 'most_purchased', 'top_profitable', 'dead_stock'].map((key) => (
            <TouchableOpacity key={key} style={styles.simpleReportRow} onPress={() => Alert.alert(t(`inventory_module.table_names.${key}`), 'This table uses saved local inventory data.')}>
              <Text style={styles.simpleName} allowFontScaling={false}>{t(`inventory_module.table_names.${key}`)}</Text>
              <Ionicons name="chevron-forward" size={18} color="#9AA1AD" />
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.exportRow}>
          {['pdf', 'excel', 'share'].map((type) => (
            <TouchableOpacity key={type} style={styles.exportButton} onPress={() => handleExport(type)}>
              <Ionicons name={type === 'share' ? 'share-social-outline' : 'document-text-outline'} size={18} color="#087EA3" />
              <Text style={styles.exportText} allowFontScaling={false}>{t(`inventory_module.export.${type}`)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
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
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E6EAF0',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 20, fontWeight: '900', marginLeft: 4 },
  screen: { flex: 1, backgroundColor: '#F3F5F7' },
  searchBar: {
    height: 52,
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E7ED',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    elevation: 1,
  },
  searchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '700', paddingHorizontal: 10 },
  filterTap: { width: 44, height: 50, alignItems: 'center', justifyContent: 'center' },
  filterRow: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8, gap: 9 },
  filterChip: {
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E7ED',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterChipText: { color: '#4B5563', fontSize: 12, fontWeight: '800' },
  statusTabs: { flexDirection: 'row', paddingHorizontal: 14, gap: 7, marginBottom: 8 },
  statusTab: { flex: 1, height: 34, borderRadius: 17, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E7ED', paddingHorizontal: 4 },
  statusTabActive: { backgroundColor: '#EAF6FF', borderColor: '#087EA3' },
  statusTabText: { color: '#69707D', fontSize: 11, fontWeight: '800' },
  statusTabTextActive: { color: '#087EA3' },
  listContent: { paddingBottom: 96 },
  itemCard: {
    marginHorizontal: 14,
    marginBottom: 10,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  thumbnail: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  itemInfo: { flex: 1, minWidth: 0 },
  itemTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  itemName: { flex: 1, color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  itemMeta: { color: '#7A8290', fontSize: 11, fontWeight: '700', marginTop: 5 },
  priceRow: { flexDirection: 'row', gap: 12, marginTop: 8, flexWrap: 'wrap' },
  itemSmallText: { color: '#475467', fontSize: 11, fontWeight: '800' },
  stockText: { color: '#087EA3', fontSize: 12, fontWeight: '900', marginTop: 7 },
  stockPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  inPill: { backgroundColor: '#E8F8EF' },
  lowPill: { backgroundColor: '#FFF4E0' },
  outPill: { backgroundColor: '#FFE9E7' },
  stockPillText: { fontSize: 9, fontWeight: '900' },
  inText: { color: '#128A64' },
  lowText: { color: '#B56B00' },
  outText: { color: '#D94832' },
  itemActions: { width: 34, alignItems: 'center', justifyContent: 'space-between' },
  iconTap: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A83D8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 7,
    elevation: 5,
  },
  fabText: { color: COLORS.white, fontSize: 14, fontWeight: '900' },
  categoryCard: {
    marginHorizontal: 14,
    marginTop: 12,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
  },
  addCategoryButton: {
    height: 44,
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 22,
    backgroundColor: '#EAF6FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  addCategoryButtonText: { color: '#087EA3', fontSize: 13, fontWeight: '900' },
  categoryIcon: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  categoryInfo: { flex: 1, minWidth: 0 },
  categoryName: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  categoryMeta: { color: '#7A8290', fontSize: 12, fontWeight: '700', marginTop: 5 },
  rowMenu: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  unitRow: { marginHorizontal: 14, marginTop: 10, backgroundColor: COLORS.white, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', elevation: 1 },
  unitBadge: { width: 46, height: 38, borderRadius: 8, backgroundColor: '#EEF7FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  unitBadgeText: { color: '#087EA3', fontSize: 12, fontWeight: '900' },
  unitInfo: { flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  unitSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 22 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  sheetTitle: { color: COLORS.textDark, fontSize: 18, fontWeight: '900' },
  modalInput: { height: 52, borderWidth: 1, borderColor: '#D9DEE6', borderRadius: 8, paddingHorizontal: 14, color: COLORS.textDark, fontSize: 14, fontWeight: '700', marginBottom: 12 },
  switchRow: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  switchText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  smallSwitch: { width: 40, height: 23, borderRadius: 12, backgroundColor: '#D7D9DE', padding: 2, justifyContent: 'center' },
  smallSwitchOn: { backgroundColor: '#BDEEDB' },
  smallSwitchKnob: { width: 19, height: 19, borderRadius: 10, backgroundColor: '#84878E' },
  smallSwitchKnobOn: { backgroundColor: '#16A373', transform: [{ translateX: 17 }] },
  primaryButton: { height: 50, borderRadius: 10, backgroundColor: '#0A83D8', alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  lowStockSummary: { margin: 14, backgroundColor: COLORS.white, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 2 },
  summaryTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  summarySub: { color: '#7A8290', fontSize: 12, fontWeight: '700', marginTop: 4 },
  lowStockCard: { marginHorizontal: 14, marginBottom: 10, backgroundColor: COLORS.white, borderRadius: 12, padding: 14, elevation: 2 },
  shortageText: { color: '#E05E49', fontSize: 12, fontWeight: '900' },
  lowStockGrid: { flexDirection: 'row', gap: 10, marginTop: 14 },
  lowMetric: { flex: 1, backgroundColor: '#F7F8FA', borderRadius: 8, padding: 10 },
  lowLabel: { color: '#7A8290', fontSize: 11, fontWeight: '800' },
  lowValue: { color: COLORS.textDark, fontSize: 14, fontWeight: '900', marginTop: 4 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  outlineAction: { flex: 1, height: 34, borderRadius: 17, borderWidth: 1, borderColor: '#D6EAF8', alignItems: 'center', justifyContent: 'center' },
  outlineActionText: { color: '#087EA3', fontSize: 11, fontWeight: '900' },
  dateChip: { height: 36, borderRadius: 18, backgroundColor: COLORS.white, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E2E7ED' },
  dateChipActive: { backgroundColor: '#0A83D8', borderColor: '#0A83D8' },
  dateChipText: { color: '#667085', fontSize: 12, fontWeight: '900' },
  dateChipTextActive: { color: COLORS.white },
  reportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14, marginTop: 6 },
  reportCard: { width: '48%', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, elevation: 2 },
  reportLabel: { color: '#69707D', fontSize: 12, fontWeight: '800', marginTop: 8 },
  reportValue: { color: COLORS.textDark, fontSize: 17, fontWeight: '900', marginTop: 7 },
  analyticsCard: { marginHorizontal: 14, marginTop: 12, backgroundColor: COLORS.white, borderRadius: 12, padding: 16, elevation: 2 },
  sectionTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900', marginBottom: 14 },
  barChart: { height: 112, flexDirection: 'row', alignItems: 'flex-end', gap: 16, paddingHorizontal: 10, paddingBottom: 8 },
  barWrap: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 100, backgroundColor: '#F5F8FB', borderRadius: 8 },
  bar: { width: 18, borderRadius: 9, backgroundColor: '#0A83D8' },
  simpleReportRow: { minHeight: 42, borderTopWidth: 1, borderTopColor: '#EEF1F4', flexDirection: 'row', alignItems: 'center' },
  simpleName: { flex: 1, color: COLORS.textDark, fontSize: 13, fontWeight: '800' },
  simpleValue: { color: '#667085', fontSize: 13, fontWeight: '900' },
  exportRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, marginTop: 12 },
  exportButton: { flex: 1, height: 42, borderRadius: 21, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#D6EAF8', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  exportText: { color: '#087EA3', fontSize: 12, fontWeight: '900' },
  emptyState: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  emptyText: { color: '#7A8290', fontSize: 13, fontWeight: '800', textAlign: 'center' },
});
