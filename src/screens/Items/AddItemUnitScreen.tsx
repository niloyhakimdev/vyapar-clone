import React, { useMemo, useState } from 'react';
import {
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

type UnitKey = 'piece' | 'feet' | 'meter' | 'kg' | 'gram' | 'carton' | 'bundle' | 'roll';
type UnitTarget = 'primary' | 'secondary';

const unitKeys: UnitKey[] = ['piece', 'feet', 'meter', 'kg', 'gram', 'carton', 'bundle', 'roll'];

export default function AddItemUnitScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const [primaryUnit, setPrimaryUnit] = useState<UnitKey | null>(route?.params?.primaryUnit ?? null);
  const [secondaryUnit, setSecondaryUnit] = useState<UnitKey | null>(route?.params?.secondaryUnit ?? null);
  const [conversionRate, setConversionRate] = useState(route?.params?.conversionRate ?? '');
  const [pickerTarget, setPickerTarget] = useState<UnitTarget | null>(null);

  const canShowConversion = !!primaryUnit && !!secondaryUnit && primaryUnit !== secondaryUnit;

  const selectedLabel = useMemo(() => {
    if (!primaryUnit) return '';
    return t(`item.unit_short.${primaryUnit}`);
  }, [conversionRate, primaryUnit, secondaryUnit, t]);

  const selectUnit = (unit: UnitKey) => {
    if (pickerTarget === 'primary') {
      setPrimaryUnit(unit);
    } else {
      setSecondaryUnit(unit);
    }
    setPickerTarget(null);
  };

  const saveUnit = () => {
    navigation.navigate({
      name: 'AddItem',
      params: {
        selectedUnit: {
          primaryUnit,
          secondaryUnit,
          conversionRate,
          label: selectedLabel || (primaryUnit ? t(`item.units.${primaryUnit}`) : ''),
        },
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
        <TouchableOpacity style={styles.selectField} activeOpacity={0.8} onPress={() => setPickerTarget('primary')}>
          <Text style={[styles.selectText, primaryUnit && styles.selectedText]} allowFontScaling={false}>
            {primaryUnit ? t(`item.units.${primaryUnit}`) : t('item.primary_unit')}
          </Text>
          <Ionicons name="chevron-down" size={24} color="#9AA0AA" />
        </TouchableOpacity>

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
                placeholder="0.0"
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
              <ScrollView showsVerticalScrollIndicator={false}>
                {unitKeys.map((unit) => (
                  <TouchableOpacity key={unit} style={styles.unitRow} onPress={() => selectUnit(unit)}>
                    <Text style={styles.unitRowText} allowFontScaling={false}>{t(`item.units.${unit}`)}</Text>
                    {(pickerTarget === 'primary' ? primaryUnit : secondaryUnit) === unit ? (
                      <Ionicons name="checkmark-circle" size={22} color="#0078B8" />
                    ) : null}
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

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 64,
    backgroundColor: '#087EA3',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'flex-start', justifyContent: 'center' },
  headerTitle: { color: COLORS.white, fontSize: 20, fontWeight: '700' },
  content: { flex: 1, backgroundColor: COLORS.white, paddingHorizontal: 22, paddingTop: 40 },
  selectField: {
    height: 58,
    borderWidth: 1.2,
    borderColor: '#AEB5BE',
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  secondaryField: { marginTop: 28 },
  selectText: { color: '#737986', fontSize: 15, fontWeight: '600' },
  selectedText: { color: COLORS.textDark },
  conversionBlock: { marginTop: 26 },
  divider: { height: 1, backgroundColor: '#D9DDE5', marginBottom: 24 },
  conversionTitle: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', marginBottom: 20 },
  conversionRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'nowrap' },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#087EA3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#087EA3' },
  conversionText: { color: '#737986', fontSize: 13, fontWeight: '700', maxWidth: 86 },
  equalText: { color: COLORS.textDark, fontSize: 15, fontWeight: '800', marginHorizontal: 8 },
  conversionInput: {
    width: 88,
    height: 36,
    borderWidth: 1,
    borderColor: '#AEB5BE',
    color: COLORS.textDark,
    textAlign: 'center',
    fontSize: 13,
    paddingHorizontal: 8,
    marginRight: 8,
  },
  helperText: { color: '#7D8490', fontSize: 12, lineHeight: 18, marginTop: 16 },
  bottomBar: { height: 66, flexDirection: 'row', backgroundColor: COLORS.white, elevation: 8 },
  cancelButton: { flex: 1, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: '#EEF1F4' },
  cancelText: { color: '#26313C', fontSize: 15, fontWeight: '700' },
  saveButton: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2196F3' },
  saveText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  unitSheet: {
    maxHeight: '66%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingTop: 22,
    paddingBottom: 18,
  },
  sheetTitle: { color: COLORS.textDark, fontSize: 18, fontWeight: '800', paddingHorizontal: 24, marginBottom: 12 },
  unitRow: {
    height: 54,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F0F1F4',
  },
  unitRowText: { color: COLORS.textDark, fontSize: 15, fontWeight: '600' },
});
