import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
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
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { enqueueEntityMutation } from '../../offline/offlineQueue';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { createProduct } from '../../services/InventoryService';
import { useAuthStore } from '../../store/useAuthStore';
import { listInventoryUnits, saveInventoryUnit } from '../../services/InventoryQueryService';

const itemImagesDir = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}item-images/`;

async function persistItemImage(sourceUri: string): Promise<string> {
  try {
    if (itemImagesDir) {
      await FileSystem.makeDirectoryAsync(itemImagesDir, { intermediates: true }).catch(() => undefined);
      const filename = `item_${Date.now()}_${Math.floor(Math.random() * 10000)}.jpg`;
      const dest = `${itemImagesDir}${filename}`;
      await FileSystem.copyAsync({ from: sourceUri, to: dest });
      return dest;
    }
  } catch (error) {
    console.warn('Failed to copy item image, using original URI', error);
  }
  return sourceUri;
}
import {
  formatUnitConversion,
  getUnitCode,
  getUnitKey,
  STANDARD_UNITS,
  UnitDefinition,
  UnitKey,
  UNIT_KEY_TO_CODE,
} from '../../utils/unitConversion';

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
  // Persistent edit mode tracking so it's NEVER lost across renders or param updates
  const isEditRef = useRef(route?.params?.mode === 'edit' || Boolean(route?.params?.item?.id));
  const editItemIdRef = useRef<string | null>(route?.params?.item?.id ? String(route?.params?.item?.id) : null);
  const isEditMode = isEditRef.current;
  const initialItem = route?.params?.item;
  const companyId = useAuthStore((state) => state.companyId);

  const initialPrimary = initialItem?.unit ? getUnitCode(initialItem.unit) : 'PCS';
  const initialSecondary =
    initialItem?.secondary_unit || initialItem?.secondaryUnit
      ? getUnitCode(initialItem.secondary_unit || initialItem.secondaryUnit)
      : null;
  const initialRate =
    initialItem?.conversion_rate != null || initialItem?.conversionRate != null
      ? String(initialItem.conversion_rate ?? initialItem.conversionRate)
      : '1';

  const [itemMode, setItemMode] = useState<ItemMode>('product');
  const [activeTab, setActiveTab] = useState<EntryTab>('pricing');
  const [itemName, setItemName] = useState(initialItem?.name ?? '');
  const [unitLabel, setUnitLabel] = useState(initialPrimary);
  const [selectedUnit, setSelectedUnit] = useState<any>(() => {
    if (initialItem?.selectedUnit) return initialItem.selectedUnit;
    if (initialItem?.unit) {
      return {
        primaryUnit: getUnitKey(initialPrimary),
        secondaryUnit: initialSecondary ? getUnitKey(initialSecondary) : null,
        conversionRate: initialRate,
        primaryCode: initialPrimary,
        secondaryCode: initialSecondary,
        label: formatUnitConversion(initialPrimary, initialSecondary, initialRate),
      };
    }
    return {
      primaryUnit: 'piece' as UnitKey,
      secondaryUnit: null,
      conversionRate: '1',
      primaryCode: 'PCS',
      secondaryCode: null,
      label: 'PCS',
    };
  });
  const [itemCode, setItemCode] = useState(initialItem?.code ?? initialItem?.sku ?? '');
  const [barcode, setBarcode] = useState(initialItem?.barcode ?? '');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | null>(() => {
    if (initialItem?.categoryKey) return initialItem.categoryKey;
    if (initialItem?.category_name || initialItem?.category) {
      const match = categoryKeys.find(
        (key) => key.toLowerCase() === String(initialItem.category_name || initialItem.category).toLowerCase(),
      );
      if (match) return match;
    }
    return null;
  });
  const [categoryDraft, setCategoryDraft] = useState<CategoryKey | null>(selectedCategory);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryVisible, setCategoryVisible] = useState(false);
  const [salePrice, setSalePrice] = useState(
    initialItem?.salePrice != null
      ? String(initialItem.salePrice)
      : initialItem?.sale_price != null
      ? String(initialItem.sale_price)
      : '',
  );
  const [purchasePrice, setPurchasePrice] = useState(
    initialItem?.purchasePrice != null
      ? String(initialItem.purchasePrice)
      : initialItem?.purchase_price != null
      ? String(initialItem.purchase_price)
      : '',
  );
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [taxPercent, setTaxPercent] = useState('');
  const [openingStock, setOpeningStock] = useState(
    initialItem?.stock != null
      ? String(initialItem.stock)
      : initialItem?.current_stock != null
      ? String(initialItem.current_stock)
      : '',
  );
  const [stockDate] = useState('16/05/2026');
  const [stockValue, setStockValue] = useState(() => {
    if (initialItem?.opening_stock_value != null && Number(initialItem.opening_stock_value) > 0) {
      return String(initialItem.opening_stock_value);
    }
    const s = Number(initialItem?.stock ?? initialItem?.current_stock ?? 0);
    const p = Number(initialItem?.purchasePrice ?? initialItem?.purchase_price ?? 0);
    if (s > 0 && p > 0) return (s * p).toFixed(2);
    return '';
  });
  const [minimumStock, setMinimumStock] = useState(() => {
    const min = initialItem?.low_stock_qty ?? initialItem?.lowStockQty;
    return min != null && Number(min) > 0 ? String(min) : '';
  });
  const [location, setLocation] = useState(initialItem?.location ?? '');
  const [description, setDescription] = useState(initialItem?.description ?? '');
  const [imageUri, setImageUri] = useState<string | null>(initialItem?.image_uri || initialItem?.imageUri || null);
  const [cameraModalVisible, setCameraModalVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [trackInventory, setTrackInventory] = useState(true);
  const [wholesaleEnabled, setWholesaleEnabled] = useState(false);
  const [taxEnabled, setTaxEnabled] = useState(false);

  // In-Screen Unit Selection Modal States
  const [unitModalVisible, setUnitModalVisible] = useState(false);
  const [modalPrimaryUnit, setModalPrimaryUnit] = useState<string>(() => initialPrimary);
  const [modalSecondaryUnit, setModalSecondaryUnit] = useState<string | null>(() => initialSecondary);
  const [modalConversionRate, setModalConversionRate] = useState<string>(() =>
    initialRate && parseFloat(initialRate) > 1 ? initialRate : '',
  );
  const [modalUnitTarget, setModalUnitTarget] = useState<'primary' | 'secondary'>('primary');
  const [unitSearch, setUnitSearch] = useState('');
  const [customUnits, setCustomUnits] = useState<{ code: string; name: string; display: string }[]>([]);
  const [addCustomVisible, setAddCustomVisible] = useState(false);
  const [customUnitName, setCustomUnitName] = useState('');
  const [customUnitCode, setCustomUnitCode] = useState('');

  // Load custom units from database if any
  useEffect(() => {
    if (!companyId) return;
    listInventoryUnits(companyId)
      .then((rows) => {
        const customRows = (rows || []).filter(
          (r) => r && r.unit && !STANDARD_UNITS.some((u) => u.code === String(r.unit).trim().toUpperCase()),
        );
        if (customRows.length > 0) {
          setCustomUnits(
            customRows.map((r) => {
              const code = String(r.unit || '').trim().toUpperCase();
              const name = String(r.name || code).trim();
              return {
                code,
                name,
                display: `${name.toUpperCase()} ( ${code} )`,
              };
            }),
          );
        }
      })
      .catch((err) => console.warn('Failed to load inventory units', err));
  }, [companyId]);

  const allAvailableUnits = useMemo(() => {
    const list: { key?: string; code: string; name: string; display: string; isCustom?: boolean }[] = [
      ...STANDARD_UNITS.map((u) => ({
        key: u.key,
        code: u.code,
        name: t(`item.units.${u.key}`, u.display),
        display: u.display,
      })),
      ...customUnits.map((u) => ({
        key: undefined,
        code: u.code,
        name: u.name,
        display: u.display,
        isCustom: true,
      })),
    ];
    const q = unitSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        String(u.display || '').toLowerCase().includes(q) ||
        String(u.code || '').toLowerCase().includes(q) ||
        String(u.name || '').toLowerCase().includes(q),
    );
  }, [customUnits, unitSearch, t]);

  const openUnitModal = () => {
    const p =
      selectedUnit?.primaryCode ||
      (selectedUnit?.primaryUnit ? getUnitCode(selectedUnit.primaryUnit) : getUnitCode(unitLabel || 'PCS'));
    const s =
      selectedUnit?.secondaryCode ||
      (selectedUnit?.secondaryUnit ? getUnitCode(selectedUnit.secondaryUnit) : null);
    const r =
      selectedUnit?.conversionRate && parseFloat(selectedUnit.conversionRate) > 1
        ? String(selectedUnit.conversionRate)
        : '';
    setModalPrimaryUnit(p);
    setModalSecondaryUnit(s);
    setModalConversionRate(r);
    setModalUnitTarget('primary');
    setUnitSearch('');
    setAddCustomVisible(false);
    setUnitModalVisible(true);
  };

  const applyUnitSelection = () => {
    if (!modalPrimaryUnit) {
      Alert.alert(t('item.validation_title'), t('item.primary_unit'));
      return;
    }
    const pCode = getUnitCode(modalPrimaryUnit);
    const sCode = modalSecondaryUnit && modalSecondaryUnit !== modalPrimaryUnit ? getUnitCode(modalSecondaryUnit) : null;
    let rateNum = parseFloat(modalConversionRate) || 1;

    if (sCode && (!modalConversionRate || rateNum <= 0)) {
      Alert.alert(t('item.validation_title'), 'Please enter a valid conversion rate greater than 0.');
      return;
    }

    let summary = pCode;
    if (sCode && rateNum > 0) {
      summary = `${pCode} (1 ${pCode} = ${rateNum} ${sCode})`;
    }

    const nextUnitObj = {
      primaryUnit: getUnitKey(pCode),
      secondaryUnit: sCode ? getUnitKey(sCode) : null,
      conversionRate: sCode ? String(rateNum) : '1',
      primaryCode: pCode,
      secondaryCode: sCode,
      label: summary,
    };

    setSelectedUnit(nextUnitObj);
    setUnitLabel(pCode);
    setUnitModalVisible(false);
  };

  const handleCreateCustomUnit = async () => {
    const trimmedName = customUnitName.trim();
    const trimmedCode = (customUnitCode.trim() || trimmedName.slice(0, 3)).toUpperCase();
    if (!trimmedName) {
      Alert.alert(t('item.validation_title'), 'Please enter a unit name.');
      return;
    }
    const newUnit = {
      code: trimmedCode,
      name: trimmedName,
      display: `${trimmedName.toUpperCase()} ( ${trimmedCode} )`,
    };
    setCustomUnits((prev) => [newUnit, ...prev.filter((u) => u.code !== trimmedCode)]);
    if (companyId) {
      try {
        await saveInventoryUnit(companyId, { name: trimmedName, code: trimmedCode, decimal: true });
      } catch (err) {
        console.warn('Failed to save custom unit', err);
      }
    }
    if (modalUnitTarget === 'primary') {
      setModalPrimaryUnit(trimmedCode);
    } else {
      setModalSecondaryUnit(trimmedCode);
    }
    setCustomUnitName('');
    setCustomUnitCode('');
    setAddCustomVisible(false);
  };

  useEffect(() => {
    const incomingUnit = route?.params?.selectedUnit;
    if (incomingUnit) {
      setSelectedUnit(incomingUnit);
      const pCode = incomingUnit.primaryCode || getUnitCode(incomingUnit.primaryUnit);
      setUnitLabel(pCode);
    }
  }, [route?.params?.selectedUnit]);

  const conversionSummary = useMemo(() => {
    if (!selectedUnit) return '';
    const pCode = selectedUnit.primaryCode || (selectedUnit.primaryUnit ? getUnitCode(selectedUnit.primaryUnit) : 'PCS');
    const sCode =
      selectedUnit.secondaryCode || (selectedUnit.secondaryUnit ? getUnitCode(selectedUnit.secondaryUnit) : null);
    const rate = selectedUnit.conversionRate || '1';

    if (!sCode || sCode === pCode || parseFloat(rate) <= 1) {
      return pCode;
    }
    return `1 ${pCode} = ${rate} ${sCode}`;
  }, [selectedUnit]);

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

  const handlePurchasePriceChange = (val: string) => {
    setPurchasePrice(val);
    const pNum = parseFloat(val) || 0;
    const sNum = parseFloat(openingStock) || 0;
    if (sNum > 0 && pNum > 0) {
      setStockValue((sNum * pNum).toFixed(2));
    }
  };

  const handleOpeningStockChange = (val: string) => {
    setOpeningStock(val);
    const sNum = parseFloat(val) || 0;
    const pNum = parseFloat(purchasePrice) || 0;
    if (sNum > 0 && pNum > 0) {
      setStockValue((sNum * pNum).toFixed(2));
    }
  };

  const assignCode = () => {
    const code = `HG-${Date.now().toString().slice(-6)}`;
    setItemCode(code);
  };

  const handleTakePhoto = async () => {
    try {
      setCameraModalVisible(false);
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t('item.camera_options'), 'Camera permission is required to capture product photos.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const savedUri = await persistItemImage(result.assets[0].uri);
        setImageUri(savedUri);
      }
    } catch (error) {
      console.warn('Camera capture failed', error);
      Alert.alert(t('item.camera_options'), 'Could not capture photo.');
    }
  };

  const handlePickFromGallery = async () => {
    try {
      setCameraModalVisible(false);
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t('item.camera_options'), 'Photo gallery permission is required to select photos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const savedUri = await persistItemImage(result.assets[0].uri);
        setImageUri(savedUri);
      }
    } catch (error) {
      console.warn('Gallery pick failed', error);
      Alert.alert(t('item.camera_options'), 'Could not select photo.');
    }
  };

  const handleRemoveImage = () => {
    setCameraModalVisible(false);
    setImageUri(null);
  };

  const handleScanBarcode = () => {
    setCameraModalVisible(false);
    Alert.alert(
      t('item.scan_barcode'),
      'Please enter or update the barcode in the Barcode field below.',
    );
  };

  const clearForm = () => {
    setItemName('');
    setUnitLabel('PCS');
    setSelectedUnit({
      primaryUnit: 'piece',
      secondaryUnit: null,
      conversionRate: '1',
      primaryCode: 'PCS',
      secondaryCode: null,
      label: 'PCS',
    });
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
    setImageUri(null);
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
      const primaryCode = selectedUnit?.primaryCode
        ? selectedUnit.primaryCode
        : selectedUnit?.primaryUnit
        ? getUnitCode(selectedUnit.primaryUnit)
        : getUnitCode(unitLabel || 'PCS');

      const secondaryCode = selectedUnit?.secondaryCode
        ? selectedUnit.secondaryCode
        : selectedUnit?.secondaryUnit
        ? getUnitCode(selectedUnit.secondaryUnit)
        : null;

      const rateVal = selectedUnit?.conversionRate ? parseFloat(selectedUnit.conversionRate) : 1;
      const parsedSale = Number.parseFloat(salePrice) || 0;
      const parsedPurchase = Number.parseFloat(purchasePrice) || 0;
      const parsedOpening = trackInventory ? Number.parseFloat(openingStock) || 0 : 0;
      const parsedValue = Number.parseFloat(stockValue) || (parsedOpening * parsedPurchase);

      const productInput = {
        companyId,
        name: itemName.trim(),
        sku: itemCode.trim() || null,
        barcode: barcode.trim() || null,
        unit: primaryCode,
        secondaryUnit: secondaryCode && secondaryCode !== primaryCode ? secondaryCode : null,
        conversionRate: rateVal > 0 ? rateVal : 1,
        salePrice: parsedSale,
        purchasePrice: parsedPurchase,
        openingStock: parsedOpening,
        openingStockValue: parsedValue,
        lowStockQty: Number.parseFloat(minimumStock) || 0,
        location: location.trim() || null,
        description: description.trim() || null,
        imageUri: imageUri || null,
        categoryId: selectedCategory || null,
      };

      const targetProductId = editItemIdRef.current || (initialItem?.id ? String(initialItem.id) : null);
      if (isEditMode && targetProductId) {
        const updatedProduct = await repositories.products.update(targetProductId, {
          name: productInput.name,
          sku: productInput.sku,
          barcode: productInput.barcode,
          unit: productInput.unit,
          secondary_unit: productInput.secondaryUnit,
          conversion_rate: productInput.conversionRate,
          sale_price: productInput.salePrice,
          purchase_price: productInput.purchasePrice,
          current_stock: productInput.openingStock,
          opening_stock_value: productInput.openingStockValue,
          low_stock_qty: productInput.lowStockQty,
          location: productInput.location,
          description: productInput.description,
          image_uri: imageUri || null,
          category_id: productInput.categoryId,
          sync_status: 'pending',
        } as Partial<DbRow>);
        await enqueueEntityMutation({
          companyId,
          entityType: 'products',
          entityId: updatedProduct.id,
          operation: 'update',
          payload: updatedProduct,
        });
        Alert.alert(
          t('common.success', 'Success'),
          t('item.item_updated', 'Item updated successfully!'),
          [{ text: t('common.ok', 'OK'), onPress: () => navigation.goBack() }]
        );
        return;
      } else {
        await createProduct(productInput);
      }

      if (keepOpen) {
        clearForm();
        Alert.alert(t('common.success', 'Success'), t('item.item_created', 'Item created successfully!'));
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
            onChangeText={handlePurchasePriceChange}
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
              onChangeText={handleOpeningStockChange}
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
        <TouchableOpacity
          style={styles.headerIcon}
          activeOpacity={0.75}
          onPress={() => setCameraModalVisible(true)}
        >
          <Ionicons name="camera-outline" size={25} color="#0078B8" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.headerIcon}
          activeOpacity={0.75}
          onPress={() => setSettingsVisible(true)}
        >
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
                  onPress={openUnitModal}
                >
                  <Text style={styles.selectUnitText} numberOfLines={1} allowFontScaling={false}>
                    {unitLabel ? `${unitLabel} (${t('item.edit_unit')})` : t('item.add_unit')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {itemMode === 'product' && conversionSummary ? (
              <Text style={styles.conversionSummary} allowFontScaling={false}>
                {conversionSummary}
              </Text>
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

            {imageUri ? (
              <View style={styles.imagePreviewCard}>
                <Image source={{ uri: imageUri }} style={styles.imageThumbnail} />
                <View style={styles.imagePreviewInfo}>
                  <Text style={styles.imagePreviewTitle} allowFontScaling={false}>
                    {t('item.image_attached')}
                  </Text>
                  <View style={styles.imagePreviewBtnRow}>
                    <TouchableOpacity
                      style={styles.imageChangeBtn}
                      activeOpacity={0.7}
                      onPress={() => setCameraModalVisible(true)}
                    >
                      <Ionicons name="camera-outline" size={14} color="#0078B8" />
                      <Text style={styles.imageChangeText} allowFontScaling={false}>
                        {t('item.change_image')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.imageRemoveBtn}
                      activeOpacity={0.7}
                      onPress={handleRemoveImage}
                    >
                      <Ionicons name="trash-outline" size={14} color="#EF4444" />
                      <Text style={styles.imageRemoveText} allowFontScaling={false}>
                        {t('item.remove_image')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.imageUploadCard}
                activeOpacity={0.7}
                onPress={() => setCameraModalVisible(true)}
              >
                <View style={styles.imageIconBox}>
                  <Ionicons name="camera-outline" size={22} color="#087EA3" />
                </View>
                <View style={styles.imageTextWrap}>
                  <Text style={styles.imageTitle} allowFontScaling={false}>{t('item.upload_item_image')}</Text>
                  <Text style={styles.imageSub} allowFontScaling={false}>{t('item.upload_item_image_hint')}</Text>
                </View>
                <Ionicons name="add-circle" size={22} color="#087EA3" />
              </TouchableOpacity>
            )}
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

      {/* Camera / Image Action Modal */}
      <Modal
        visible={cameraModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCameraModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setCameraModalVisible(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.actionSheetModal}>
              <View style={styles.actionSheetHeader}>
                <Text style={styles.actionSheetTitle} allowFontScaling={false}>
                  {t('item.camera_options')}
                </Text>
                <TouchableOpacity
                  style={styles.actionSheetClose}
                  onPress={() => setCameraModalVisible(false)}
                >
                  <Ionicons name="close" size={24} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <View style={styles.actionSheetBody}>
                <TouchableOpacity
                  style={styles.actionSheetOption}
                  activeOpacity={0.7}
                  onPress={handleTakePhoto}
                >
                  <View style={[styles.actionOptionIconWrap, { backgroundColor: '#EAF6FF' }]}>
                    <Ionicons name="camera" size={22} color="#0078B8" />
                  </View>
                  <View style={styles.actionOptionTextWrap}>
                    <Text style={styles.actionOptionTitle} allowFontScaling={false}>
                      {t('item.take_photo')}
                    </Text>
                    <Text style={styles.actionOptionSubtitle} allowFontScaling={false}>
                      Capture photo directly using device camera
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionSheetOption}
                  activeOpacity={0.7}
                  onPress={handlePickFromGallery}
                >
                  <View style={[styles.actionOptionIconWrap, { backgroundColor: '#ECFDF5' }]}>
                    <Ionicons name="images" size={22} color="#10B981" />
                  </View>
                  <View style={styles.actionOptionTextWrap}>
                    <Text style={styles.actionOptionTitle} allowFontScaling={false}>
                      {t('item.choose_gallery')}
                    </Text>
                    <Text style={styles.actionOptionSubtitle} allowFontScaling={false}>
                      Select photo from gallery or downloads
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.actionSheetOption}
                  activeOpacity={0.7}
                  onPress={handleScanBarcode}
                >
                  <View style={[styles.actionOptionIconWrap, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="barcode" size={22} color="#D97706" />
                  </View>
                  <View style={styles.actionOptionTextWrap}>
                    <Text style={styles.actionOptionTitle} allowFontScaling={false}>
                      {t('item.scan_barcode')}
                    </Text>
                    <Text style={styles.actionOptionSubtitle} allowFontScaling={false}>
                      Add or edit barcode and product code
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                </TouchableOpacity>

                {imageUri ? (
                  <TouchableOpacity
                    style={[styles.actionSheetOption, styles.actionOptionDestructive]}
                    activeOpacity={0.7}
                    onPress={handleRemoveImage}
                  >
                    <View style={[styles.actionOptionIconWrap, { backgroundColor: '#FEE2E2' }]}>
                      <Ionicons name="trash-outline" size={22} color="#EF4444" />
                    </View>
                    <View style={styles.actionOptionTextWrap}>
                      <Text style={[styles.actionOptionTitle, { color: '#EF4444' }]} allowFontScaling={false}>
                        {t('item.remove_image')}
                      </Text>
                      <Text style={styles.actionOptionSubtitle} allowFontScaling={false}>
                        Remove the attached photo from this item
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* Item Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSettingsVisible(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.actionSheetModal}>
              <View style={styles.actionSheetHeader}>
                <Text style={styles.actionSheetTitle} allowFontScaling={false}>
                  {t('item.item_settings')}
                </Text>
                <TouchableOpacity
                  style={styles.actionSheetClose}
                  onPress={() => setSettingsVisible(false)}
                >
                  <Ionicons name="close" size={24} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.settingsModalBody} showsVerticalScrollIndicator={false}>
                <View style={styles.settingToggleItem}>
                  <View style={styles.settingToggleInfo}>
                    <Text style={styles.settingToggleTitle} allowFontScaling={false}>
                      {t('item.enable_wholesale_price')}
                    </Text>
                    <Text style={styles.settingToggleDescription} allowFontScaling={false}>
                      Show wholesale pricing field in pricing tab
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.smallSwitch, wholesaleEnabled && styles.smallSwitchOn]}
                    activeOpacity={0.8}
                    onPress={() => setWholesaleEnabled((v) => !v)}
                  >
                    <View style={[styles.smallSwitchKnob, wholesaleEnabled && styles.smallSwitchKnobOn]} />
                  </TouchableOpacity>
                </View>

                <View style={styles.settingToggleItem}>
                  <View style={styles.settingToggleInfo}>
                    <Text style={styles.settingToggleTitle} allowFontScaling={false}>
                      {t('item.enable_vat')}
                    </Text>
                    <Text style={styles.settingToggleDescription} allowFontScaling={false}>
                      Configure GST/VAT percentage and tax rates
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.smallSwitch, taxEnabled && styles.smallSwitchOn]}
                    activeOpacity={0.8}
                    onPress={() => setTaxEnabled((v) => !v)}
                  >
                    <View style={[styles.smallSwitchKnob, taxEnabled && styles.smallSwitchKnobOn]} />
                  </TouchableOpacity>
                </View>

                <View style={styles.settingToggleItem}>
                  <View style={styles.settingToggleInfo}>
                    <Text style={styles.settingToggleTitle} allowFontScaling={false}>
                      {t('item.track_inventory')}
                    </Text>
                    <Text style={styles.settingToggleDescription} allowFontScaling={false}>
                      Update stock quantity automatically on sales and purchases
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.smallSwitch, trackInventory && styles.smallSwitchOn]}
                    activeOpacity={0.8}
                    onPress={() => setTrackInventory((v) => !v)}
                  >
                    <View style={[styles.smallSwitchKnob, trackInventory && styles.smallSwitchKnobOn]} />
                  </TouchableOpacity>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.settingsDoneButton}
                activeOpacity={0.85}
                onPress={() => setSettingsVisible(false)}
              >
                <Text style={styles.settingsDoneText} allowFontScaling={false}>
                  {t('common.done') || 'Done'}
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* In-Screen Unit Selection & Conversion Modal (Never leaves AddItemScreen!) */}
      <Modal visible={unitModalVisible} transparent animationType="slide" onRequestClose={() => setUnitModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setUnitModalVisible(false)}>
            <TouchableWithoutFeedback>
              <View style={styles.unitModalContainer}>
                {/* Modal Header */}
                <View style={styles.unitModalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.unitModalTitle} allowFontScaling={false}>
                      {t('item.add_item_unit')}
                    </Text>
                    <Text style={styles.unitModalSubtitle} allowFontScaling={false}>
                      {modalUnitTarget === 'primary' ? t('item.primary_unit') : t('item.secondary_unit')}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.modalClose} onPress={() => setUnitModalVisible(false)}>
                    <Ionicons name="close" size={26} color="#9294A5" />
                  </TouchableOpacity>
                </View>

                {/* Target Switcher: Primary Unit vs Secondary Unit */}
                <View style={styles.unitTargetRow}>
                  <TouchableOpacity
                    style={[styles.unitTargetBtn, modalUnitTarget === 'primary' && styles.unitTargetBtnActive]}
                    onPress={() => { setModalUnitTarget('primary'); setUnitSearch(''); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.unitTargetLabel} allowFontScaling={false}>{t('item.primary_unit')}</Text>
                    <Text style={[styles.unitTargetValue, modalUnitTarget === 'primary' && styles.unitTargetValueActive]} numberOfLines={1} allowFontScaling={false}>
                      {modalPrimaryUnit || 'Select'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.unitTargetBtn, modalUnitTarget === 'secondary' && styles.unitTargetBtnActive]}
                    onPress={() => { setModalUnitTarget('secondary'); setUnitSearch(''); }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.unitTargetLabel} allowFontScaling={false}>{t('item.secondary_unit')}</Text>
                    <Text style={[styles.unitTargetValue, modalUnitTarget === 'secondary' && styles.unitTargetValueActive]} numberOfLines={1} allowFontScaling={false}>
                      {modalSecondaryUnit || t('item.single_unit')}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Conversion Rate Setup (if secondary unit selected) */}
                {modalSecondaryUnit && modalSecondaryUnit !== modalPrimaryUnit ? (
                  <View style={styles.modalConversionCard}>
                    <Text style={styles.modalConversionTitle} allowFontScaling={false}>
                      {t('item.select_conversion_rate')}
                    </Text>
                    <View style={styles.modalConversionRow}>
                      <Text style={styles.modalConversionUnit} allowFontScaling={false}>
                        1 {modalPrimaryUnit}
                      </Text>
                      <Text style={styles.modalConversionEqual} allowFontScaling={false}>=</Text>
                      <TextInput
                        style={styles.modalConversionInput}
                        value={modalConversionRate}
                        onChangeText={setModalConversionRate}
                        placeholder="e.g. 50"
                        placeholderTextColor="#969BA7"
                        keyboardType="numeric"
                        allowFontScaling={false}
                      />
                      <Text style={styles.modalConversionUnit} allowFontScaling={false}>
                        {modalSecondaryUnit}
                      </Text>
                    </View>
                    <Text style={styles.modalConversionHint} allowFontScaling={false}>
                      1 {modalPrimaryUnit} = {modalConversionRate || '50'} {modalSecondaryUnit} (e.g. Cement 1 Bag = 50 Kg)
                    </Text>
                  </View>
                ) : null}

                {/* Search Bar matching Vyapar screenshots */}
                <View style={styles.unitSearchContainer}>
                  <Ionicons name="search-outline" size={20} color="#087EA3" />
                  <TextInput
                    style={styles.unitSearchInput}
                    value={unitSearch}
                    onChangeText={setUnitSearch}
                    placeholder={t('item.search_unit')}
                    placeholderTextColor="#969BA7"
                    allowFontScaling={false}
                  />
                  {unitSearch ? (
                    <TouchableOpacity onPress={() => setUnitSearch('')}>
                      <Ionicons name="close-circle" size={18} color="#969BA7" />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Add Custom Unit Inline */}
                {addCustomVisible ? (
                  <View style={styles.customUnitBox}>
                    <Text style={styles.customUnitHeading} allowFontScaling={false}>{t('item.add_custom_unit')}</Text>
                    <View style={styles.customUnitInputs}>
                      <TextInput
                        style={[styles.customInput, { flex: 2 }]}
                        value={customUnitName}
                        onChangeText={setCustomUnitName}
                        placeholder={t('item.enter_unit_name')}
                        placeholderTextColor="#969BA7"
                        allowFontScaling={false}
                      />
                      <TextInput
                        style={[styles.customInput, { flex: 1 }]}
                        value={customUnitCode}
                        onChangeText={setCustomUnitCode}
                        placeholder={t('item.enter_unit_code')}
                        placeholderTextColor="#969BA7"
                        autoCapitalize="characters"
                        allowFontScaling={false}
                      />
                    </View>
                    <View style={styles.customUnitButtons}>
                      <TouchableOpacity style={styles.customCancelBtn} onPress={() => setAddCustomVisible(false)}>
                        <Text style={styles.customCancelText} allowFontScaling={false}>{t('common.cancel')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.customSaveBtn} onPress={handleCreateCustomUnit}>
                        <Text style={styles.customSaveText} allowFontScaling={false}>{t('common.save')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.addUnitRowBtn}
                    activeOpacity={0.7}
                    onPress={() => setAddCustomVisible(true)}
                  >
                    <Ionicons name="add-circle" size={20} color="#087EA3" />
                    <Text style={styles.addUnitRowText} allowFontScaling={false}>{t('item.add_custom_unit')}</Text>
                  </TouchableOpacity>
                )}

                {/* Unit List */}
                <ScrollView style={styles.unitListScroll} showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="handled">
                  {modalUnitTarget === 'secondary' ? (
                    <TouchableOpacity
                      key="single_unit"
                      style={[styles.unitListItem, modalSecondaryUnit === null && styles.unitListItemSelected]}
                      onPress={() => setModalSecondaryUnit(null)}
                    >
                      <Text style={[styles.unitListItemText, modalSecondaryUnit === null && styles.unitListItemTextSelected]} allowFontScaling={false}>
                        {t('item.single_unit')}
                      </Text>
                      {modalSecondaryUnit === null ? (
                        <Ionicons name="checkmark-circle" size={22} color="#087EA3" />
                      ) : null}
                    </TouchableOpacity>
                  ) : null}

                  {allAvailableUnits.map((u) => {
                    const isSelected =
                      modalUnitTarget === 'primary'
                        ? modalPrimaryUnit === u.code
                        : modalSecondaryUnit === u.code;

                    return (
                      <TouchableOpacity
                        key={u.code}
                        style={[styles.unitListItem, isSelected && styles.unitListItemSelected]}
                        onPress={() => {
                          if (modalUnitTarget === 'primary') {
                            setModalPrimaryUnit(u.code);
                          } else {
                            setModalSecondaryUnit(u.code);
                            if (!modalConversionRate) {
                              setModalConversionRate(u.code === 'KG' ? '50' : '10');
                            }
                          }
                        }}
                      >
                        <Text style={[styles.unitListItemText, isSelected && styles.unitListItemTextSelected]} allowFontScaling={false}>
                          {u.display}
                        </Text>
                        {isSelected ? (
                          <Ionicons name="checkmark-circle" size={22} color="#087EA3" />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                {/* Modal Bottom Buttons */}
                <View style={styles.unitModalBottomBar}>
                  <TouchableOpacity style={styles.unitModalCancel} onPress={() => setUnitModalVisible(false)}>
                    <Text style={styles.unitModalCancelText} allowFontScaling={false}>{t('common.cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.unitModalApply} onPress={applyUnitSelection}>
                    <Text style={styles.unitModalApplyText} allowFontScaling={false}>{t('common.save')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </TouchableOpacity>
        </KeyboardAvoidingView>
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
  imagePreviewCard: {
    marginTop: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D6EAF8',
    backgroundColor: '#F6FBFF',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  imageThumbnail: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#E5E7EB',
  },
  imagePreviewInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  imagePreviewTitle: {
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  imagePreviewBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  imageChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EAF6FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  imageChangeText: {
    color: '#0078B8',
    fontSize: 12,
    fontWeight: '700',
  },
  imageRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  imageRemoveText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '700',
  },
  actionSheetModal: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 28,
    maxHeight: '80%',
  },
  actionSheetHeader: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEEF2',
  },
  actionSheetTitle: {
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '700',
  },
  actionSheetClose: {
    padding: 6,
  },
  actionSheetBody: {
    paddingVertical: 8,
  },
  actionSheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F6F8',
  },
  actionOptionDestructive: {
    borderBottomWidth: 0,
  },
  actionOptionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  actionOptionTextWrap: {
    flex: 1,
  },
  actionOptionTitle: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  actionOptionSubtitle: {
    color: '#858B96',
    fontSize: 12,
    fontWeight: '500',
  },
  settingsModalBody: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    maxHeight: 380,
  },
  settingToggleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  settingToggleInfo: {
    flex: 1,
    paddingRight: 16,
  },
  settingToggleTitle: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  settingToggleDescription: {
    color: '#858B96',
    fontSize: 12,
    fontWeight: '500',
  },
  settingsDoneButton: {
    height: 48,
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 24,
    backgroundColor: '#0078B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsDoneText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  // Unit Selection Modal Styles
  unitModalContainer: {
    width: '92%',
    maxHeight: '85%',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  unitModalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  unitModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  unitModalSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#087EA3',
    marginTop: 2,
  },
  unitTargetRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    marginBottom: 10,
  },
  unitTargetBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E6EE',
    backgroundColor: '#F8FAFC',
  },
  unitTargetBtnActive: {
    borderColor: '#087EA3',
    backgroundColor: '#F0F9FF',
  },
  unitTargetLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#667085',
    marginBottom: 2,
  },
  unitTargetValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#344054',
  },
  unitTargetValueActive: {
    color: '#087EA3',
  },
  modalConversionCard: {
    backgroundColor: '#F0F9FF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  modalConversionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0369A1',
    marginBottom: 8,
  },
  modalConversionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalConversionUnit: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  modalConversionEqual: {
    fontSize: 16,
    fontWeight: '800',
    color: '#087EA3',
  },
  modalConversionInput: {
    width: 70,
    height: 38,
    borderWidth: 1.5,
    borderColor: '#087EA3',
    borderRadius: 8,
    backgroundColor: COLORS.white,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textDark,
  },
  modalConversionHint: {
    fontSize: 11,
    color: '#0369A1',
    marginTop: 6,
    fontWeight: '500',
  },
  unitSearchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F6F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
    gap: 8,
  },
  unitSearchInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
    color: COLORS.textDark,
  },
  addUnitRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    marginBottom: 6,
  },
  addUnitRowText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#087EA3',
  },
  customUnitBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E6EE',
  },
  customUnitHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#344054',
    marginBottom: 8,
  },
  customUnitInputs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  customInput: {
    height: 38,
    borderWidth: 1,
    borderColor: '#D4D8E0',
    borderRadius: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    fontSize: 13,
    color: COLORS.textDark,
  },
  customUnitButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  customCancelBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  customCancelText: {
    fontSize: 13,
    color: '#667085',
    fontWeight: '600',
  },
  customSaveBtn: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: '#087EA3',
  },
  customSaveText: {
    fontSize: 13,
    color: COLORS.white,
    fontWeight: '700',
  },
  unitListScroll: {
    maxHeight: 250,
  },
  unitListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  unitListItemSelected: {
    backgroundColor: '#F0F9FF',
  },
  unitListItemText: {
    fontSize: 14,
    color: '#344054',
    fontWeight: '500',
  },
  unitListItemTextSelected: {
    color: '#087EA3',
    fontWeight: '800',
  },
  unitModalBottomBar: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F2F5',
  },
  unitModalCancel: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D4D8E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitModalCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#667085',
  },
  unitModalApply: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#087EA3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitModalApplyText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
});
