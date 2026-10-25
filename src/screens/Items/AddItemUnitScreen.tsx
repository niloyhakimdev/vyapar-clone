import React, { useMemo, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import {
  ALL_UNIT_KEYS,
  getUnitKey,
  STANDARD_UNITS,
  UnitKey,
  UNIT_KEY_TO_CODE,
} from '../../utils/unitConversion';

type UnitTarget = 'primary' | 'secondary';

export default function AddItemUnitScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const [primaryUnit, setPrimaryUnit] = useState<UnitKey | null>(() => {
    return route?.params?.primaryUnit ? getUnitKey(route.params.primaryUnit) : 'bag';
  });
  const [secondaryUnit, setSecondaryUnit] = useState<UnitKey | null>(() => {
    return route?.params?.secondaryUnit ? getUnitKey(route.params.secondaryUnit) : null;
  });
  const [conversionRate, setConversionRate] = useState<string>(() => {
    const rate = route?.params?.conversionRate;
    return rate ? String(rate) : '';
  });
  const [pickerTarget, setPickerTarget] = useState<UnitTarget | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const canShowConversion = !!primaryUnit && !!secondaryUnit && primaryUnit !== secondaryUnit;

  const selectUnit = (unit: UnitKey | null) => {
    if (pickerTarget === 'primary') {
      if (unit) setPrimaryUnit(unit);
    } else {
      setSecondaryUnit(unit);
    }
    setPickerTarget(null);
    setSearchQuery('');
  };

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return STANDARD_UNITS;
    return STANDARD_UNITS.filter(
      (u) =>
        u.display.toLowerCase().includes(q) ||
        u.code.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const saveUnit = () => {
    if (!primaryUnit) {
      Alert.alert(t('item.validation_title'), t('item.primary_unit'));
      return;
    }

    const pCode = UNIT_KEY_TO_CODE[primaryUnit] || primaryUnit.toUpperCase();
    const sCode =
      secondaryUnit && secondaryUnit !== primaryUnit
        ? UNIT_KEY_TO_CODE[secondaryUnit] || secondaryUnit.toUpperCase()
        : null;

    let rateNum = parseFloat(conversionRate) || 1;
    if (sCode && (!conversionRate || rateNum <= 0)) {
      Alert.alert(t('item.validation_title'), 'Please enter a valid conversion rate greater than 0.');
      return;
    }

    let summaryLabel = pCode;
    if (sCode && rateNum > 0) {
      summaryLabel = `${pCode} (1 ${pCode} = ${rateNum} ${sCode})`;
    }

    navigation.navigate({
      name: 'AddItem',
      params: {
        selectedUnit: {
          primaryUnit,
          secondaryUnit: sCode ? secondaryUnit : null,
          conversionRate: sCode ? String(rateNum) : '1',
          primaryCode: pCode,
          secondaryCode: sCode,
          label: summaryLabel,
        },
        mode: route?.params?.mode,
        itemId: route?.params?.itemId,
        item: route?.params?.item,
      },
      merge: true,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>{t('item.add_item_unit')}</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.fieldHeading} allowFontScaling={false}>{t('item.primary_unit')}</Text>
        <TouchableOpacity style={styles.selectField} activeOpacity={0.8} onPress={() => setPickerTarget('primary')}>
          <Text style={[styles.selectText, primaryUnit && styles.selectedText]} allowFontScaling={false}>
            {primaryUnit ? t(`item.units.${primaryUnit}`) : t('item.primary_unit')}
          </Text>
          <Ionicons name="chevron-down" size={24} color="#9AA0AA" />
        </TouchableOpacity>

        <Text style={[styles.fieldHeading, { marginTop: 18 }]} allowFontScaling={false}>{t('item.secondary_unit')}</Text>
        <TouchableOpacity style={[styles.selectField, styles.secondaryField]} activeOpacity={0.8} onPress={() => setPickerTarget('secondary')}>
          <Text style={[styles.selectText, secondaryUnit && styles.selectedText]} allowFontScaling={false}>
            {secondaryUnit ? t(`item.units.${secondaryUnit}`) : t('item.secondary_unit')}
          </Text>
          <Ionicons name="chevron-down" size={24} color="#9AA0AA" />
        </TouchableOpacity>

        {canShowConversion ? (
          <View style={styles.conversionBlock}>
            <View style={styles.divider} />
            <Text style={styles.conversionTitle} allowFontScaling={false}>{t('item.select_conversion_rate')}</Text>
            <View style={styles.conversionRow}>
              <View style={styles.radioOuter}>
                <View style={styles.radioInner} />
              </View>
              <Text style={styles.conversionText} numberOfLines={1} allowFontScaling={false}>
                1 {t(`item.unit_short.${primaryUnit}`)}
              </Text>
              <Text style={styles.equalText} allowFontScaling={false}>=</Text>
              <TextInput
                style={styles.conversionInput}
                value={conversionRate}
                onChangeText={setConversionRate}
                keyboardType="numeric"
                placeholder="10"
                placeholderTextColor="#525866"
                allowFontScaling={false}
              />
              <Text style={styles.conversionText} numberOfLines={1} allowFontScaling={false}>
                {t(`item.unit_short.${secondaryUnit}`)}
              </Text>
            </View>
            <Text style={styles.helperText} allowFontScaling={false}>
              {t('item.conversion_helper', {
                primary: t(`item.unit_short.${primaryUnit}`),
                secondary: t(`item.unit_short.${secondaryUnit}`),
              })}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.cancelButton} onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText} allowFontScaling={false}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveButton} onPress={saveUnit}>
          <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={!!pickerTarget} transparent animationType="fade" onRequestClose={() => setPickerTarget(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPickerTarget(null)}>
          <TouchableWithoutFeedback>
            <View style={styles.unitSheet}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>
                {pickerTarget === 'primary' ? t('item.primary_unit') : t('item.secondary_unit')}
              </Text>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={18} color="#087EA3" />
                <TextInput
                  style={styles.searchInput}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={t('item.search_unit')}
                  placeholderTextColor="#969BA7"
                  allowFontScaling={false}
                />
                {searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={16} color="#969BA7" />
                  </TouchableOpacity>
                ) : null}
              </View>
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {pickerTarget === 'secondary' ? (
                  <TouchableOpacity style={styles.unitRow} onPress={() => selectUnit(null)}>
                    <Text style={[styles.unitRowText, { color: '#858B96' }]} allowFontScaling={false}>
                      {t('item.single_unit')}
                    </Text>
                    {secondaryUnit === null ? (
                      <Ionicons name="checkmark-circle" size={22} color="#0078B8" />
                    ) : null}
                  </TouchableOpacity>
                ) : null}
                {filteredUnits.map((u) => {
                  const isSelected = (pickerTarget === 'primary' ? primaryUnit : secondaryUnit) === u.key;
                  return (
                    <TouchableOpacity key={u.code} style={styles.unitRow} onPress={() => selectUnit(u.key)}>
                      <Text style={[styles.unitRowText, isSelected && { color: '#087EA3', fontWeight: '700' }]} allowFontScaling={false}>
                        {u.display}
                      </Text>
                      {isSelected ? (
                        <Ionicons name="checkmark-circle" size={22} color="#0078B8" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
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
    backgroundColor: '#087EA3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  headerIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: COLORS.white, fontSize: 20, fontWeight: '700', marginLeft: 8 },
  content: { padding: 18 },
  fieldHeading: { fontSize: 13, fontWeight: '600', color: '#525866', marginBottom: 6 },
  selectField: {
    height: 52,
    borderWidth: 1,
    borderColor: '#D4D8E0',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    backgroundColor: COLORS.white,
  },
  secondaryField: {
    marginTop: 0,
  },
  selectText: { color: '#858B96', fontSize: 16 },
  selectedText: { color: COLORS.textDark, fontWeight: '600' },
  divider: { height: 1, backgroundColor: '#E2E6EE', marginVertical: 20 },
  conversionBlock: { marginTop: 4 },
  conversionTitle: { color: '#0078B8', fontSize: 16, fontWeight: '700', marginBottom: 14 },
  conversionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F5F7FA',
    padding: 12,
    borderRadius: 8,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#0078B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#0078B8' },
  conversionText: { color: COLORS.textDark, fontSize: 15, fontWeight: '700' },
  equalText: { color: COLORS.textDark, fontSize: 17, fontWeight: '700' },
  conversionInput: {
    minWidth: 64,
    height: 38,
    borderWidth: 1,
    borderColor: '#0078B8',
    borderRadius: 6,
    paddingHorizontal: 8,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    backgroundColor: COLORS.white,
  },
  helperText: { color: '#68707D', fontSize: 13, lineHeight: 18, marginTop: 12 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 72,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#ECEFF3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CFD4DE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: '#69707D', fontSize: 16, fontWeight: '700' },
  saveButton: {
    flex: 1,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#087EA3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  unitSheet: {
    maxHeight: 450,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textDark, marginBottom: 12 },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E9EE',
  },
  unitRowText: { fontSize: 15, color: COLORS.textDark, fontWeight: '500' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F6F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 14,
    color: COLORS.textDark,
  },
});
