import React, { useEffect, useMemo, useState } from 'react';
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
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { enqueueEntityMutation } from '../../offline/offlineQueue';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { createProduct } from '../../services/InventoryService';
import { useAuthStore } from '../../store/useAuthStore';

type ItemMode = 'product' | 'service';
type EntryTab = 'pricing' | 'stock';

type CategoryKey =
  | 'pipe'
  | 'pvc_pipe'
  | 'gi_pipe'
  | 'water_tank'
  | 'fittings'
  | 'valve'
  | 'bathroom_accessories'
  | 'hardware'
  | 'electrical'
  | 'cement'
  | 'sanitary';

const categoryKeys: CategoryKey[] = [
  'pipe',
  'pvc_pipe',
  'gi_pipe',
  'water_tank',
  'fittings',
  'valve',
  'bathroom_accessories',
  'hardware',
  'electrical',
  'cement',
  'sanitary',
];

export default function AddItemScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const isEditMode = route?.params?.mode === 'edit';
  const initialItem = route?.params?.item;
  const companyId = useAuthStore((state) => state.companyId);

  const [itemMode, setItemMode] = useState<ItemMode>('product');
  const [activeTab, setActiveTab] = useState<EntryTab>('pricing');
  const [itemName, setItemName] = useState(initialItem?.name ?? '');
  const [unitLabel, setUnitLabel] = useState(initialItem?.unit ?? '');
  const [selectedUnit, setSelectedUnit] = useState<any>(initialItem?.selectedUnit ?? null);
  const [itemCode, setItemCode] = useState(initialItem?.code ?? initialItem?.sku ?? '');
  const [barcode, setBarcode] = useState(initialItem?.barcode ?? '');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | null>(initialItem?.categoryKey ?? null);
  const [categoryDraft, setCategoryDraft] = useState<CategoryKey | null>(initialItem?.categoryKey ?? null);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryVisible, setCategoryVisible] = useState(false);
  const [salePrice, setSalePrice] = useState(initialItem?.salePrice ? String(initialItem.salePrice) : '');
  const [purchasePrice, setPurchasePrice] = useState(initialItem?.purchasePrice ? String(initialItem.purchasePrice) : '');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [taxPercent, setTaxPercent] = useState('');
  const [openingStock, setOpeningStock] = useState(initialItem?.stock ? String(initialItem.stock) : '');
  const [stockDate] = useState('16/05/2026');
  const [stockValue, setStockValue] = useState('');
  const [minimumStock, setMinimumStock] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [trackInventory, setTrackInventory] = useState(true);
  const [wholesaleEnabled, setWholesaleEnabled] = useState(false);
  const [taxEnabled, setTaxEnabled] = useState(false);

  useEffect(() => {
    const selectedUnit = route?.params?.selectedUnit;
    if (selectedUnit?.label) {
      setUnitLabel(selectedUnit.label);
      setSelectedUnit(selectedUnit);
    }
  }, [route?.params?.selectedUnit]);

  const conversionSummary = useMemo(() => {
    if (!selectedUnit?.primaryUnit) return '';
    if (!selectedUnit?.secondaryUnit || selectedUnit.primaryUnit === selectedUnit.secondaryUnit) {
      return t(`item.units.${selectedUnit.primaryUnit}`);
    }

    const rate = selectedUnit.conversionRate || '0';
    const primary = t(`item.unit_short.${selectedUnit.primaryUnit}`);
    const secondary = t(`item.unit_short.${selectedUnit.secondaryUnit}`);
    return `1 ${primary} = ${rate} ${secondary}`;
  }, [selectedUnit, t]);

  const filteredCategories = useMemo(() => {
    const search = categorySearch.trim().toLowerCase();
    if (!search) return categoryKeys;

    return categoryKeys.filter((key) => t(`item.categories.${key}`).toLowerCase().includes(search));
  }, [categorySearch, t]);

  const profitMargin = useMemo(() => {
    const sale = Number(salePrice) || 0;
    const purchase = Number(purchasePrice) || 0;
    if (!sale || !purchase) return '0.00';
    return (((sale - purchase) / sale) * 100).toFixed(2);
  }, [purchasePrice, salePrice]);

  const assignCode = () => {
    const code = `HG-${Date.now().toString().slice(-6)}`;
    setItemCode(code);
  };

  const clearForm = () => {
    setItemName('');
    setUnitLabel('');
    setSelectedUnit(null);
    setItemCode('');
    setBarcode('');
    setSelectedCategory(null);
    setCategoryDraft(null);
    setSalePrice('');
    setPurchasePrice('');
    setWholesalePrice('');
    setTaxPercent('');
    setOpeningStock('');
    setStockValue('');
    setMinimumStock('');
    setLocation('');
    setDescription('');
    setTrackInventory(true);
    setWholesaleEnabled(false);
    setTaxEnabled(false);
    setActiveTab('pricing');
    setItemMode('product');
  };

  const handleSave = async (keepOpen = false) => {
    if (!itemName.trim()) {
      Alert.alert(t('item.validation_title'), t('item.name_required'));
      return;
    }

    if (!companyId) {
      Alert.alert(t('item.validation_title'), 'Please log in before saving item data.');
      return;
    }

    try {
      const productInput = {
        companyId,
        name: itemName.trim(),
        sku: itemCode.trim() || null,
        barcode: barcode.trim() || null,
        unit: selectedUnit?.primaryUnit ? String(selectedUnit.primaryUnit).toUpperCase() : unitLabel.trim() || 'PCS',
        salePrice: Number.parseFloat(salePrice) || 0,
        purchasePrice: Number.parseFloat(purchasePrice) || 0,
        openingStock: trackInventory ? Number.parseFloat(openingStock) || 0 : 0,
        lowStockQty: Number.parseFloat(minimumStock) || 0,
      };

      const existing = isEditMode && initialItem?.id ? await repositories.products.findById(String(initialItem.id)) : null;
      if (existing) {
        const updatedProduct = await repositories.products.update(String(initialItem.id), {
          name: productInput.name,
          sku: productInput.sku,
          barcode: productInput.barcode,
          unit: productInput.unit,
          sale_price: productInput.salePrice,
          purchase_price: productInput.purchasePrice,
          current_stock: productInput.openingStock,
          low_stock_qty: productInput.lowStockQty,
          sync_status: 'pending',
        } as Partial<DbRow>);
        await enqueueEntityMutation({
          companyId,
          entityType: 'products',
          entityId: updatedProduct.id,
          operation: 'update',
          payload: updatedProduct,
        });
      } else {
        await createProduct(productInput);
      }

      if (keepOpen) {
        clearForm();
      } else {
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error saving item:', error);
      Alert.alert(t('item.validation_title'), t('item.save_failed'));
    }
  };

  const applyCategory = () => {
    setSelectedCategory(categoryDraft);
    setCategoryVisible(false);
  };

  const renderToggle = (label: string, value: boolean, onPress: () => void) => (
    <TouchableOpacity style={styles.toggleRow} activeOpacity={0.78} onPress={onPress}>
      <Text style={styles.toggleLabel} allowFontScaling={false}>{label}</Text>
      <View style={[styles.smallSwitch, value && styles.smallSwitchOn]}>
        <View style={[styles.smallSwitchKnob, value && styles.smallSwitchKnobOn]} />
      </View>
    </TouchableOpacity>
  );

  const renderPricingTab = () => (
    <>
      <View style={styles.formSection}>
        <Text style={styles.sectionHeading} allowFontScaling={false}>{t('item.sale_price')}</Text>
        <View style={styles.sectionDivider} />
        <TextInput
          style={styles.input}
          value={salePrice}
          onChangeText={setSalePrice}
          placeholder={t('item.sale_price')}
          placeholderTextColor="#969BA7"
          keyboardType="numeric"
          allowFontScaling={false}
        />
      </View>

      {itemMode === 'product' ? (
        <View style={styles.formSection}>
          <Text style={styles.sectionHeading} allowFontScaling={false}>{t('item.purchase_price')}</Text>
          <View style={styles.sectionDivider} />
          <TextInput
            style={styles.input}
            value={purchasePrice}
            onChangeText={setPurchasePrice}
            placeholder={t('item.purchase_price')}
            placeholderTextColor="#969BA7"
            keyboardType="numeric"
            allowFontScaling={false}
          />
          {wholesaleEnabled ? (
            <TextInput
              style={styles.input}
              value={wholesalePrice}
              onChangeText={setWholesalePrice}
              placeholder={t('item.wholesale_price')}
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
          ) : null}
          {taxEnabled ? (
            <TextInput
              style={styles.input}
              value={taxPercent}
              onChangeText={setTaxPercent}
              placeholder={t('item.tax_percent')}
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
          ) : null}
          <View style={styles.marginCard}>
            <Text style={styles.marginLabel} allowFontScaling={false}>{t('item.profit_margin')}</Text>
            <Text style={styles.marginValue} allowFontScaling={false}>{profitMargin}%</Text>
          </View>
        </View>
      ) : null}
    </>
  );

  const renderStockTab = () => (
    <View style={styles.formSection}>
      <Text style={styles.sectionHeading} allowFontScaling={false}>{t('item.stock_management')}</Text>
      <View style={styles.sectionDivider} />
      {renderToggle(t('item.track_inventory'), trackInventory, () => setTrackInventory((current) => !current))}

      {trackInventory ? (
        <>
          <View style={styles.twoColumnRow}>
            <TextInput
              style={[styles.input, styles.flexInput]}
              value={openingStock}
              onChangeText={setOpeningStock}
              placeholder={t('item.opening_stock')}
              placeholderTextColor="#969BA7"
              keyboardType="numeric"
              allowFontScaling={false}
            />
            <View style={styles.dateField}>
              <Text style={styles.dateLabel} allowFontScaling={false}>{t('item.as_of_date')}</Text>
              <Text style={styles.dateValue} allowFontScaling={false}>{stockDate}</Text>
              <Ionicons name="calendar-outline" size={18} color="#0078B8" />
            </View>
          </View>

          <TextInput
            style={styles.input}
            value={stockValue}
            onChangeText={setStockValue}
            placeholder={t('item.at_price_per_unit')}
            placeholderTextColor="#969BA7"
            keyboardType="numeric"
            allowFontScaling={false}
          />
          <TextInput
            style={styles.input}
            value={minimumStock}
            onChangeText={setMinimumStock}
            placeholder={t('item.minimum_stock')}
            placeholderTextColor="#969BA7"
            keyboardType="numeric"
            allowFontScaling={false}
          />
          <TextInput
            style={styles.input}
            value={location}
            onChangeText={setLocation}
            placeholder={t('item.item_location')}
            placeholderTextColor="#969BA7"
            allowFontScaling={false}
          />
        </>
      ) : (
        <View style={styles.infoCard}>
          <Ionicons name="information-circle-outline" size={20} color="#087EA3" />
          <Text style={styles.infoText} allowFontScaling={false}>{t('item.track_inventory_hint')}</Text>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{isEditMode ? t('item.edit_item') : t('item.add_item')}</Text>
        <TouchableOpacity style={styles.headerIcon}>
          <Ionicons name="camera-outline" size={25} color="#0078B8" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon}>
          <Ionicons name="settings-outline" size={25} color="#69707D" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardWrap}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.toggleBand}>
            <Text style={[styles.modeLabel, itemMode === 'product' && styles.activeModeLabel]} allowFontScaling={false}>{t('item.product')}</Text>
            <TouchableOpacity
              style={[styles.modeSwitch, itemMode === 'service' && styles.serviceSwitch]}
              activeOpacity={0.8}
              onPress={() => setItemMode((mode) => (mode === 'product' ? 'service' : 'product'))}
            >
              <View style={[styles.switchKnob, itemMode === 'service' && styles.serviceKnob]} />
            </TouchableOpacity>
            <Text style={[styles.modeLabel, itemMode === 'service' && styles.activeModeLabel]} allowFontScaling={false}>{t('item.services')}</Text>
          </View>

          <View style={styles.blueDivider} />

          <View style={styles.basicSection}>
            <View style={styles.nameInputWrap}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>{t('item.item_name_required')}</Text>
              <TextInput
                style={[styles.nameInput, itemMode === 'service' && styles.serviceNameInput]}
                value={itemName}
                onChangeText={setItemName}
                placeholder={t('item.item_name_placeholder')}
                placeholderTextColor="#969BA7"
                autoFocus={!isEditMode}
                allowFontScaling={false}
              />
              {itemMode === 'product' ? (
                <TouchableOpacity
                  style={styles.selectUnitButton}
                  activeOpacity={0.8}
                  onPress={() =>
                    navigation.navigate('AddItemUnit', {
                      primaryUnit: selectedUnit?.primaryUnit,
                      secondaryUnit: selectedUnit?.secondaryUnit,
                      conversionRate: selectedUnit?.conversionRate,
                    })
                  }
                >
                  <Text style={styles.selectUnitText} numberOfLines={1} allowFontScaling={false}>
                    {unitLabel ? t('item.edit_unit') : t('item.add_unit')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {itemMode === 'product' && conversionSummary ? (
              <Text style={styles.conversionSummary} allowFontScaling={false}>{conversionSummary}</Text>
            ) : null}

            <View style={styles.codeInputWrap}>
              <TextInput
                style={styles.codeInput}
                value={itemCode}
                onChangeText={setItemCode}
                placeholder={t('item.item_code_barcode')}
                placeholderTextColor="#969BA7"
                allowFontScaling={false}
              />
              <TouchableOpacity style={styles.assignButton} onPress={assignCode}>
                <Text style={styles.assignText} allowFontScaling={false}>{t('item.assign_code')}</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.singleInput}
              value={barcode}
              onChangeText={setBarcode}
              placeholder={t('item.barcode')}
              placeholderTextColor="#969BA7"
              allowFontScaling={false}
            />

            <TouchableOpacity style={styles.categoryButton} activeOpacity={0.8} onPress={() => setCategoryVisible(true)}>
              <Text style={[styles.categoryText, selectedCategory && styles.selectedCategoryText]} allowFontScaling={false}>
                {selectedCategory ? t(`item.categories.${selectedCategory}`) : t('item.item_category')}
              </Text>
              <Ionicons name="caret-down" size={16} color="#858B96" />
            </TouchableOpacity>

            <View style={styles.imageUploadCard}>
              <View style={styles.imageIconBox}>
                <Ionicons name="image-outline" size={22} color="#087EA3" />
              </View>
              <View style={styles.imageTextWrap}>
                <Text style={styles.imageTitle} allowFontScaling={false}>{t('item.upload_item_image')}</Text>
                <Text style={styles.imageSub} allowFontScaling={false}>{t('item.upload_item_image_hint')}</Text>
              </View>
              <Ionicons name="add-circle" size={22} color="#087EA3" />
            </View>
          </View>

          <View style={styles.blueDivider} />

          {itemMode === 'product' ? (
            <View style={styles.optionsSection}>
              {renderToggle(t('item.enable_wholesale_price'), wholesaleEnabled, () => setWholesaleEnabled((current) => !current))}
              {renderToggle(t('item.enable_vat'), taxEnabled, () => setTaxEnabled((current) => !current))}
            </View>
          ) : null}

          {itemMode === 'product' ? <View style={styles.blueDivider} /> : null}

          {itemMode === 'product' ? (
            <View style={styles.tabBar}>
              <TouchableOpacity style={[styles.tabButton, activeTab === 'pricing' && styles.activeTab]} onPress={() => setActiveTab('pricing')}>
                <Text style={[styles.tabText, activeTab === 'pricing' && styles.activeTabText]} allowFontScaling={false}>{t('item.pricing')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.tabButton, activeTab === 'stock' && styles.activeTab]} onPress={() => setActiveTab('stock')}>
                <Text style={[styles.tabText, activeTab === 'stock' && styles.activeTabText]} allowFontScaling={false}>{t('item.stock')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {itemMode === 'service' ? renderPricingTab() : activeTab === 'pricing' ? renderPricingTab() : renderStockTab()}

          <View style={styles.formSection}>
            <Text style={styles.sectionHeading} allowFontScaling={false}>{t('item.description')}</Text>
            <View style={styles.sectionDivider} />
            <TextInput
              style={[styles.input, styles.descriptionInput]}
              value={description}
              onChangeText={setDescription}
              placeholder={t('item.description_placeholder')}
              placeholderTextColor="#969BA7"
              multiline
              allowFontScaling={false}
            />
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.cancelButton} onPress={() => (isEditMode ? navigation.goBack() : handleSave(true))}>
            <Text style={styles.cancelText} allowFontScaling={false}>{isEditMode ? t('common.cancel') : t('sale.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} onPress={() => handleSave(false)}>
            <Text style={styles.saveText} allowFontScaling={false}>{isEditMode ? t('item.update_item') : t('common.save')}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={categoryVisible} transparent animationType="fade" onRequestClose={() => setCategoryVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setCategoryVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.categorySheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle} allowFontScaling={false}>{t('item.select_category')}</Text>
                <TouchableOpacity style={styles.modalClose} onPress={() => setCategoryVisible(false)}>
                  <Ionicons name="close" size={26} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={25} color="#0078B8" />
                <TextInput
                  style={styles.searchInput}
                  value={categorySearch}
                  onChangeText={setCategorySearch}
                  placeholder={t('item.search_category')}
                  placeholderTextColor="#A0A5B0"
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity style={styles.addCategoryRow}>
                <Text style={styles.addCategoryText} allowFontScaling={false}>{t('item.add_new_category')}</Text>
                <Ionicons name="add-circle-outline" size={24} color="#0078B8" />
              </TouchableOpacity>

              <ScrollView style={styles.categoryList} showsVerticalScrollIndicator={false}>
                {filteredCategories.map((category) => (
                  <TouchableOpacity key={category} style={styles.categoryRow} activeOpacity={0.75} onPress={() => setCategoryDraft(category)}>
                    <Text style={styles.categoryRowText} allowFontScaling={false}>{t(`item.categories.${category}`)}</Text>
                    <View style={[styles.checkbox, categoryDraft === category && styles.checkboxSelected]}>
                      {categoryDraft === category ? <Ionicons name="checkmark" size={16} color={COLORS.white} /> : null}
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TouchableOpacity style={styles.applyButton} onPress={applyCategory}>
                <Text style={styles.applyText} allowFontScaling={false}>{t('common.apply')}</Text>
              </TouchableOpacity>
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
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF3',
  },
  headerIcon: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.textDark, fontSize: 20, fontWeight: '700', marginLeft: 10 },
  keyboardWrap: { flex: 1, backgroundColor: COLORS.white },
  scrollContent: { paddingBottom: 86 },
  toggleBand: {
    height: 86,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
  },
  modeLabel: { color: '#A5A8B2', fontSize: 16, fontWeight: '600' },
  activeModeLabel: { color: COLORS.textDark },
  modeSwitch: {
    width: 52,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0D86D9',
    padding: 4,
    justifyContent: 'center',
  },
  serviceSwitch: { backgroundColor: '#75808F' },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: COLORS.white },
  serviceKnob: { alignSelf: 'flex-end' },
  blueDivider: { height: 16, backgroundColor: '#EAF6FF' },
  basicSection: { backgroundColor: COLORS.white, paddingHorizontal: 20, paddingVertical: 22 },
  nameInputWrap: { position: 'relative', marginBottom: 10 },
  floatingLabel: {
    position: 'absolute',
    left: 14,
    top: -10,
    zIndex: 3,
    backgroundColor: COLORS.white,
    color: '#0078B8',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 5,
  },
  nameInput: {
    minHeight: 62,
    borderWidth: 2,
    borderColor: '#0078B8',
    borderRadius: 6,
    paddingLeft: 18,
    paddingRight: 132,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
  },
  serviceNameInput: {
    paddingRight: 18,
  },
  selectUnitButton: {
    position: 'absolute',
    right: 10,
    top: 12,
    maxWidth: 116,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EAF6FF',
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  selectUnitText: { color: '#0078B8', fontSize: 12, fontWeight: '800' },
  conversionSummary: {
    color: '#858B96',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'right',
    marginBottom: 18,
    paddingRight: 12,
  },
  codeInputWrap: { position: 'relative', marginBottom: 18 },
  codeInput: {
    minHeight: 58,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    paddingLeft: 18,
    paddingRight: 136,
    color: COLORS.textDark,
    fontSize: 14,
  },
  assignButton: {
    position: 'absolute',
    right: 10,
    top: 10,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EAF6FF',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  assignText: { color: '#0078B8', fontSize: 12, fontWeight: '800' },
  singleInput: {
    minHeight: 54,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    paddingHorizontal: 18,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 18,
  },
  categoryButton: {
    minHeight: 58,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryText: { color: '#969BA7', fontSize: 14, fontWeight: '600' },
  selectedCategoryText: { color: COLORS.textDark },
  imageUploadCard: {
    minHeight: 68,
    marginTop: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D6EAF8',
    backgroundColor: '#F6FBFF',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  imageIconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  imageTextWrap: { flex: 1, minWidth: 0 },
  imageTitle: { color: COLORS.textDark, fontSize: 13, fontWeight: '900' },
  imageSub: { color: '#7A8290', fontSize: 11, fontWeight: '700', marginTop: 3 },
  optionsSection: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 10,
  },
  toggleRow: {
    minHeight: 46,
    borderRadius: 10,
    backgroundColor: '#F7F9FB',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLabel: { flex: 1, color: COLORS.textDark, fontSize: 13, fontWeight: '800' },
  smallSwitch: { width: 42, height: 24, borderRadius: 12, backgroundColor: '#D7D9DE', padding: 2, justifyContent: 'center' },
  smallSwitchOn: { backgroundColor: '#BDEEDB' },
  smallSwitchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#858B96' },
  smallSwitchKnobOn: { backgroundColor: '#16A373', transform: [{ translateX: 18 }] },
  tabBar: {
    height: 58,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E7E9EE',
  },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  activeTab: { borderBottomColor: '#EF1744' },
  tabText: { color: '#969BA7', fontSize: 15, fontWeight: '700' },
  activeTabText: { color: '#C62B54' },
  formSection: { backgroundColor: COLORS.white, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14 },
  sectionHeading: { color: COLORS.textDark, fontSize: 13, fontWeight: '800', marginBottom: 14 },
  sectionDivider: { height: 1, backgroundColor: '#ECEEF2', marginBottom: 16 },
  input: {
    minHeight: 50,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    color: COLORS.textDark,
    fontSize: 14,
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  twoColumnRow: { flexDirection: 'row', gap: 12 },
  flexInput: { flex: 1 },
  dateField: {
    flex: 1,
    minHeight: 50,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  dateLabel: { position: 'absolute', top: -9, left: 12, backgroundColor: COLORS.white, color: '#858B96', fontSize: 10, paddingHorizontal: 4 },
  dateValue: { color: COLORS.textDark, fontSize: 13, fontWeight: '700' },
  marginCard: {
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F3FBF7',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  marginLabel: { color: '#4B5563', fontSize: 12, fontWeight: '800' },
  marginValue: { color: '#12A06A', fontSize: 15, fontWeight: '900' },
  infoCard: {
    borderRadius: 10,
    backgroundColor: '#F6FBFF',
    borderWidth: 1,
    borderColor: '#D6EAF8',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  infoText: { flex: 1, color: '#4B5563', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  descriptionInput: {
    minHeight: 82,
    paddingTop: 14,
    textAlignVertical: 'top',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 66,
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    elevation: 8,
  },
  cancelButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#EEF1F4' },
  cancelText: { color: '#5E6673', fontSize: 15, fontWeight: '700' },
  saveButton: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EF1744' },
  saveText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', justifyContent: 'flex-end' },
  categorySheet: {
    height: '82%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingBottom: 22,
  },
  modalHeader: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEEF2',
  },
  modalTitle: { color: COLORS.textDark, fontSize: 19, fontWeight: '800' },
  modalClose: { width: 42, height: 42, alignItems: 'flex-end', justifyContent: 'center' },
  searchBox: {
    height: 58,
    marginHorizontal: 24,
    marginTop: 24,
    borderWidth: 1,
    borderColor: '#D9DDE5',
    borderRadius: 7,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, color: COLORS.textDark, fontSize: 14, marginLeft: 12 },
  addCategoryRow: {
    height: 70,
    marginTop: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F0F1F4',
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addCategoryText: { color: '#0078B8', fontSize: 16, fontWeight: '800' },
  categoryList: { flex: 1 },
  categoryRow: {
    height: 58,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F4',
  },
  categoryRowText: { color: COLORS.textDark, fontSize: 15, fontWeight: '600' },
  checkbox: {
    width: 27,
    height: 27,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#858B96',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: { backgroundColor: '#EF1744', borderColor: '#EF1744' },
  applyButton: {
    height: 56,
    marginHorizontal: 24,
    borderRadius: 28,
    backgroundColor: '#EF1744',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
});
