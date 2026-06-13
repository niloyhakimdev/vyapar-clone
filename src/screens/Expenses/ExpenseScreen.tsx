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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import {
  ExpenseCategoryRow,
  ExpenseRow,
  listExpenseCategories,
  saveExpense as saveExpenseRecord,
  saveExpenseCategory,
} from '../../services/ExpenseQueryService';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';

type ExpenseCategory = {
  id: string;
  name: string;
};

type ExpenseItem = {
  id: string;
  name: string;
  qty: string;
  rate: string;
  taxPercent: string;
};

const paymentTypes = ['cash', 'bank', 'mobile_banking', 'card', 'cheque'];
const moreOptions = ['print_expense', 'share_pdf', 'save_draft', 'duplicate_entry', 'delete_expense', 'export_report'];
const settings = ['auto_numbering', 'tax_calculation', 'default_payment_method', 'receipt_upload', 'category_reports', 'profit_loss_sync'];

const money = (amount: number) =>
  Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatInputDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

const parseInputDate = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!match) {
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
  }
  const [, day, month, year] = match;
  const fullYear = Number(year.length === 2 ? `20${year}` : year);
  return new Date(fullYear, Number(month) - 1, Number(day)).toISOString();
};

const mapCategory = (category: ExpenseCategoryRow): ExpenseCategory => ({
  id: category.id,
  name: category.name,
});

export default function ExpenseScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const editingItem = route?.params?.expenseItem as ExpenseRow | undefined;
  const presetCategory = route?.params?.categoryName as string | undefined;
  const presetCategoryId = route?.params?.categoryId as string | undefined;

  const [taxEnabled, setTaxEnabled] = useState(false);
  const [expenseNo, setExpenseNo] = useState(`EXP-${Date.now().toString().slice(-5)}`);
  const [expenseDate, setExpenseDate] = useState(formatInputDate(new Date()));
  const [categoryQuery, setCategoryQuery] = useState(editingItem?.category_name || presetCategory || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(editingItem?.category_id ?? presetCategoryId ?? null);
  const [showCategories, setShowCategories] = useState(false);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [items, setItems] = useState<ExpenseItem[]>([
    editingItem
      ? { id: editingItem.id, name: editingItem.name, qty: '1', rate: String(editingItem.amount), taxPercent: '0' }
      : { id: '1', name: '', qty: '', rate: '', taxPercent: '0' },
  ]);
  const [paymentType, setPaymentType] = useState('cash');
  const [notes, setNotes] = useState(editingItem?.notes || '');
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [moreVisible, setMoreVisible] = useState(false);
  const [settingValues, setSettingValues] = useState<Record<string, boolean>>({
    auto_numbering: true,
    tax_calculation: false,
    default_payment_method: true,
    receipt_upload: true,
    category_reports: true,
    profit_loss_sync: true,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listExpenseCategories(companyId)
        .then((rows) => {
          if (!active) return;
          const mapped = rows.map(mapCategory);
          setCategories(mapped);
          if (!selectedCategoryId && categoryQuery.trim()) {
            const match = mapped.find((category) => category.name.toLowerCase() === categoryQuery.trim().toLowerCase());
            if (match) setSelectedCategoryId(match.id);
          }
        })
        .catch((error) => {
          console.warn('Failed to load expense categories', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, selectedCategoryId, categoryQuery]),
  );

  const categoryOptions = useMemo(() => categories, [categories]);

  const filteredCategories = useMemo(() => {
    const query = categoryQuery.trim().toLowerCase();
    if (!query) return categoryOptions;
    return categoryOptions.filter((category) => category.name.toLowerCase().includes(query));
  }, [categoryOptions, categoryQuery]);

  const totals = useMemo(() => {
    return items.reduce(
      (sum, item) => {
        const qty = parseFloat(item.qty) || 0;
        const rate = parseFloat(item.rate) || 0;
        const subtotal = qty * rate;
        const taxPercent = parseFloat(item.taxPercent) || 0;
        const taxAmount = taxEnabled ? (subtotal * taxPercent) / 100 : 0;

        return {
          qty: sum.qty + qty,
          subtotal: sum.subtotal + subtotal,
          tax: sum.tax + taxAmount,
          total: sum.total + subtotal + taxAmount,
        };
      },
      { qty: 0, subtotal: 0, tax: 0, total: 0 },
    );
  }, [items, taxEnabled]);

  const updateItem = (id: string, patch: Partial<ExpenseItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addItem = () => {
    setItems((current) => [
      ...current,
      {
        id: `${Date.now()}`,
        name: '',
        qty: '',
        rate: '',
        taxPercent: taxEnabled ? '0' : '0',
      },
    ]);
  };

  const selectCategory = (category: ExpenseCategory) => {
    setCategoryQuery(category.name);
    setSelectedCategoryId(category.id);
    setShowCategories(false);
  };

  const addCurrentCategory = async () => {
    const name = categoryQuery.trim();
    if (!name) return;
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before adding category.');
      return;
    }
    const exists = categoryOptions.some((category) => category.name.toLowerCase() === name.toLowerCase());
    if (!exists) {
      const created = await saveExpenseCategory(companyId, { name });
      const category = mapCategory({ ...(created as any), expense_count: 0, total_amount: 0 });
      setCategories((current) => [category, ...current]);
      setSelectedCategoryId(category.id);
    } else {
      const category = categoryOptions.find((item) => item.name.toLowerCase() === name.toLowerCase());
      setSelectedCategoryId(category?.id ?? null);
    }
    setShowCategories(false);
  };

  const toggleSetting = (key: string) => {
    setSettingValues((current) => ({ ...current, [key]: !current[key] }));
  };

  const toggleTax = () => {
    setTaxEnabled((current) => {
      const next = !current;
      setSettingValues((values) => ({ ...values, tax_calculation: next }));
      return next;
    });
  };

  const saveExpense = async (saveAndNew = false) => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving expense.');
      return;
    }
    const firstItem = items.find((item) => item.name.trim());
    const categoryName = categoryQuery.trim() || firstItem?.name.trim() || 'Miscellaneous';
    let categoryId = selectedCategoryId;
    try {
      if (!categoryId) {
        const existing = categoryOptions.find((category) => category.name.toLowerCase() === categoryName.toLowerCase());
        if (existing) {
          categoryId = existing.id;
        } else {
          const created = await saveExpenseCategory(companyId, { name: categoryName });
          categoryId = String(created.id);
          setCategories((current) => [mapCategory({ ...(created as any), expense_count: 0, total_amount: 0 }), ...current]);
        }
      }

      await saveExpenseRecord(companyId, {
        id: saveAndNew ? undefined : editingItem?.id,
        categoryId,
        expenseDate: parseInputDate(expenseDate),
        name: firstItem?.name.trim() || categoryName,
        amount: totals.total,
        taxAmount: totals.tax,
        paymentMethod: paymentType,
        notes,
      });
    } catch (error) {
      console.warn('Failed to save expense', error);
      Alert.alert('Could not save expense', error instanceof Error ? error.message : 'Please try again.');
      return;
    }

    if (saveAndNew) {
      setExpenseNo(`EXP-${Date.now().toString().slice(-5)}`);
      setItems([{ id: `${Date.now()}`, name: '', qty: '', rate: '', taxPercent: taxEnabled ? '0' : '0' }]);
      setNotes('');
      return;
    }

    navigation.navigate('ExpenseOverview');
  };

  const resetExpense = () => {
    setExpenseNo(`EXP-${Date.now().toString().slice(-5)}`);
    setCategoryQuery('');
    setSelectedCategoryId(null);
    setShowCategories(false);
    setItems([{ id: `${Date.now()}`, name: '', qty: '', rate: '', taxPercent: taxEnabled ? '0' : '0' }]);
    setPaymentType('cash');
    setNotes('');
  };

  const handleMoreOption = async (option: string) => {
    setMoreVisible(false);
    if (option === 'print_expense') {
      await exportAndPrintReport('cashflow_reports');
      return;
    }
    if (option === 'share_pdf') {
      await exportAndShareReport('cashflow_reports', 'pdf');
      return;
    }
    if (option === 'export_report') {
      await exportReport('profit_loss_reports', 'excel');
      return;
    }
    if (option === 'duplicate_entry') {
      setExpenseNo(`EXP-${Date.now().toString().slice(-5)}`);
      Alert.alert('Entry duplicated', 'Review and save this as a new expense.');
      return;
    }
    if (option === 'save_draft') {
      Alert.alert('Draft saved locally', 'This expense screen keeps your current entry until you leave it.');
      return;
    }
    if (option === 'delete_expense') {
      resetExpense();
    }
  };

  const renderTopField = (label: string, value: string, onChange: (text: string) => void, keyboardType: 'default' | 'numeric' = 'default') => (
    <View style={styles.topField}>
      <Text style={styles.topLabel} allowFontScaling={false}>{label}</Text>
      <View style={styles.topValueRow}>
        <TextInput style={styles.topInput} value={value} onChangeText={onChange} keyboardType={keyboardType} allowFontScaling={false} />
        <Ionicons name="chevron-down" size={15} color="#969BA7" />
      </View>
    </View>
  );

  const renderCategoryDropdown = () => {
    if (!showCategories) return null;

    return (
      <View style={styles.categoryDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownHint} allowFontScaling={false}>{t('expense.showing_expenses')}</Text>
          <TouchableOpacity style={styles.addCategoryAction} activeOpacity={0.75} onPress={addCurrentCategory}>
            <Ionicons name="add" size={16} color={COLORS.white} />
            <Text style={styles.addCategoryText} allowFontScaling={false}>{t('expense.add_expense_category')}</Text>
          </TouchableOpacity>
        </View>

        {filteredCategories.map((category) => (
          <TouchableOpacity key={category.id} style={styles.categoryRow} activeOpacity={0.75} onPress={() => selectCategory(category)}>
            <Text style={styles.categoryName} numberOfLines={1} allowFontScaling={false}>{category.name}</Text>
            <Ionicons name="chevron-forward" size={17} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderExpenseRow = (item: ExpenseItem, index: number) => {
    const qty = parseFloat(item.qty) || 0;
    const rate = parseFloat(item.rate) || 0;
    const subtotal = qty * rate;
    const taxPercent = parseFloat(item.taxPercent) || 0;
    const taxAmount = taxEnabled ? (subtotal * taxPercent) / 100 : 0;
    const total = subtotal + taxAmount;

    return (
      <View key={item.id} style={styles.tableRow}>
        <View style={[styles.tableCell, styles.itemNameCell]}>
          <TextInput
            style={styles.tableInput}
            value={item.name}
            onChangeText={(text) => updateItem(item.id, { name: text })}
            placeholder={index === 0 ? t('expense.table.item_name') : ''}
            placeholderTextColor="#A0A5AE"
            returnKeyType="next"
            allowFontScaling={false}
          />
        </View>
        <View style={[styles.tableCell, styles.qtyCell]}>
          <TextInput
            style={[styles.tableInput, styles.centerInput]}
            value={item.qty}
            onChangeText={(text) => updateItem(item.id, { qty: text })}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#A0A5AE"
            allowFontScaling={false}
          />
        </View>
        <View style={[styles.tableCell, styles.rateCell]}>
          <TextInput
            style={[styles.tableInput, styles.centerInput]}
            value={item.rate}
            onChangeText={(text) => updateItem(item.id, { rate: text })}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#A0A5AE"
            allowFontScaling={false}
          />
        </View>
        {taxEnabled ? (
          <>
            <View style={[styles.tableCell, styles.taxPercentCell]}>
              <TextInput
                style={[styles.tableInput, styles.centerInput]}
                value={item.taxPercent}
                onChangeText={(text) => updateItem(item.id, { taxPercent: text })}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor="#A0A5AE"
                allowFontScaling={false}
              />
            </View>
            <View style={[styles.tableCell, styles.taxAmountCell]}>
              <Text style={styles.tableValue} numberOfLines={1} allowFontScaling={false}>{money(taxAmount)}</Text>
            </View>
          </>
        ) : null}
        <View style={[styles.tableCell, styles.amountCell]}>
          <Text style={styles.tableValue} numberOfLines={1} allowFontScaling={false}>{money(total)}</Text>
        </View>
      </View>
    );
  };

  const renderPaymentModal = () => (
    <Modal visible={paymentVisible} transparent animationType="fade" onRequestClose={() => setPaymentVisible(false)}>
      <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={() => setPaymentVisible(false)}>
        <TouchableWithoutFeedback>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('expense.payment_type')}</Text>
              <TouchableOpacity style={styles.sheetClose} onPress={() => setPaymentVisible(false)}>
                <Ionicons name="close" size={24} color="#8A90A0" />
              </TouchableOpacity>
            </View>
            {paymentTypes.map((type) => (
              <TouchableOpacity
                key={type}
                style={styles.sheetAction}
                activeOpacity={0.75}
                onPress={() => {
                  setPaymentType(type);
                  setPaymentVisible(false);
                }}
              >
                <Ionicons name={type === 'cash' ? 'cash-outline' : type === 'bank' ? 'business-outline' : 'card-outline'} size={21} color="#087EA3" />
                <Text style={styles.sheetActionText} allowFontScaling={false}>{t(`expense.payment.${type}`)}</Text>
                {paymentType === type ? <Ionicons name="checkmark-circle" size={21} color="#16A373" /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );

  const renderSettingsModal = () => (
    <Modal visible={settingsVisible} transparent animationType="fade" onRequestClose={() => setSettingsVisible(false)}>
      <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={() => setSettingsVisible(false)}>
        <TouchableWithoutFeedback>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('expense.settings_title')}</Text>
              <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)}>
                <Ionicons name="close" size={24} color="#8A90A0" />
              </TouchableOpacity>
            </View>
            {settings.map((setting) => (
              <TouchableOpacity
                key={setting}
                style={styles.sheetAction}
                activeOpacity={0.75}
                onPress={() => {
                  if (setting === 'tax_calculation') {
                    toggleTax();
                  } else {
                    toggleSetting(setting);
                  }
                }}
              >
                <Ionicons name="settings-outline" size={20} color="#087EA3" />
                <Text style={styles.sheetActionText} allowFontScaling={false}>{t(`expense.settings.${setting}`)}</Text>
                <View style={[styles.smallSwitch, settingValues[setting] && styles.smallSwitchOn]}>
                  <View style={[styles.smallSwitchKnob, settingValues[setting] && styles.smallSwitchKnobOn]} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );

  const renderMoreModal = () => (
    <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
      <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={() => setMoreVisible(false)}>
        <TouchableWithoutFeedback>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{t('expense.more_options')}</Text>
              <TouchableOpacity style={styles.sheetClose} onPress={() => setMoreVisible(false)}>
                <Ionicons name="close" size={24} color="#8A90A0" />
              </TouchableOpacity>
            </View>
            {moreOptions.map((option) => (
              <TouchableOpacity key={option} style={styles.sheetAction} activeOpacity={0.75} onPress={() => handleMoreOption(option)}>
                <Ionicons
                  name={option === 'delete_expense' ? 'trash-outline' : option === 'export_report' ? 'download-outline' : 'document-text-outline'}
                  size={21}
                  color={option === 'delete_expense' ? '#E63946' : '#087EA3'}
                />
                <Text style={[styles.sheetActionText, option === 'delete_expense' && styles.deleteText]} allowFontScaling={false}>
                  {t(`expense.more.${option}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.keyboardView} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{t('expense.title')}</Text>

          <View style={styles.headerActions}>
            <Text style={styles.taxLabel} allowFontScaling={false}>{t('expense.tax')}</Text>
            <TouchableOpacity style={[styles.taxSwitch, taxEnabled && styles.taxSwitchOn]} activeOpacity={0.8} onPress={toggleTax}>
              <View style={[styles.taxKnob, taxEnabled && styles.taxKnobOn]} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerIcon} onPress={() => setSettingsVisible(true)}>
              <Ionicons name="settings-outline" size={24} color="#606778" />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.docInfo}>
            {renderTopField(t('expense.expense_no'), expenseNo, setExpenseNo, 'numeric')}
            <View style={styles.docDivider} />
            {renderTopField(t('expense.date'), expenseDate, setExpenseDate)}
          </View>

          <View style={styles.formSection}>
            <View style={styles.fieldWrap}>
              <Text style={[styles.floatingLabel, showCategories && styles.floatingLabelActive]} allowFontScaling={false}>
                {t('expense.category')}
              </Text>
              <TextInput
                style={[styles.inputField, showCategories && styles.inputFieldActive]}
                value={categoryQuery}
                onChangeText={(text) => {
                  setCategoryQuery(text);
                  setShowCategories(true);
                }}
                onFocus={() => setShowCategories(true)}
                placeholder={t('expense.category')}
                placeholderTextColor="#9EA3AD"
                allowFontScaling={false}
              />
              {renderCategoryDropdown()}
            </View>
          </View>

          <View style={styles.tableHeaderRow}>
            <Text style={styles.sectionTitle} allowFontScaling={false}>{t('expense.billed_items')}</Text>
            <TouchableOpacity activeOpacity={0.75} onPress={() => setItems([])}>
              <Text style={styles.deleteItemsText} allowFontScaling={false}>{t('expense.delete_items')}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tableScroll} keyboardShouldPersistTaps="handled">
            <View style={[styles.table, { minWidth: taxEnabled ? 720 : 560 }]}>
              <View style={[styles.tableRow, styles.tableHead]}>
                <View style={[styles.tableCell, styles.itemNameCell]}>
                  <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.item_name')}</Text>
                </View>
                <View style={[styles.tableCell, styles.qtyCell]}>
                  <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.qty')}</Text>
                </View>
                <View style={[styles.tableCell, styles.rateCell]}>
                  <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.rate')}</Text>
                </View>
                {taxEnabled ? (
                  <>
                    <View style={[styles.tableCell, styles.taxPercentCell]}>
                      <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.tax_percent')}</Text>
                    </View>
                    <View style={[styles.tableCell, styles.taxAmountCell]}>
                      <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.tax_amount')}</Text>
                    </View>
                  </>
                ) : null}
                <View style={[styles.tableCell, styles.amountCell]}>
                  <Text style={styles.tableHeadText} allowFontScaling={false}>{t('expense.table.amount')}</Text>
                </View>
              </View>

              {items.map(renderExpenseRow)}

              <TouchableOpacity style={styles.addItemRow} activeOpacity={0.75} onPress={addItem}>
                <Ionicons name="add-circle" size={20} color="#087EA3" />
                <Text style={styles.addItemText} allowFontScaling={false}>{t('expense.add_expense_item')}</Text>
              </TouchableOpacity>

              <View style={[styles.tableRow, styles.totalRow]}>
                <View style={[styles.tableCell, styles.itemNameCell]}>
                  <Text style={styles.totalLabel} allowFontScaling={false}>{t('expense.table.total')}</Text>
                </View>
                <View style={[styles.tableCell, styles.qtyCell]}>
                  <Text style={styles.totalValue} allowFontScaling={false}>{money(totals.qty)}</Text>
                </View>
                <View style={[styles.tableCell, styles.rateCell]}>
                  <Text style={styles.dashText} allowFontScaling={false}>---</Text>
                </View>
                {taxEnabled ? (
                  <>
                    <View style={[styles.tableCell, styles.taxPercentCell]}>
                      <Text style={styles.dashText} allowFontScaling={false}>---</Text>
                    </View>
                    <View style={[styles.tableCell, styles.taxAmountCell]}>
                      <Text style={styles.totalValue} allowFontScaling={false}>{money(totals.tax)}</Text>
                    </View>
                  </>
                ) : null}
                <View style={[styles.tableCell, styles.amountCell]}>
                  <Text style={styles.totalValue} allowFontScaling={false}>{money(totals.total)}</Text>
                </View>
              </View>
            </View>
          </ScrollView>

          <View style={styles.amountSection}>
            <Text style={styles.amountLabel} allowFontScaling={false}>{t('expense.total_amount')}</Text>
            <View style={styles.amountInputWrap}>
              <Text style={styles.currencySymbol} allowFontScaling={false}>{'\u09F3'}</Text>
              <TextInput
                style={styles.amountInput}
                value={money(totals.total)}
                keyboardType="numeric"
                editable={false}
                allowFontScaling={false}
              />
            </View>
          </View>

          <View style={styles.paymentSection}>
            <View style={styles.paymentRow}>
              <Text style={styles.paymentLabel} allowFontScaling={false}>{t('expense.payment_type')}</Text>
              <TouchableOpacity style={styles.paymentPicker} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
                <Ionicons name="cash-outline" size={22} color="#16A373" />
                <Text style={styles.paymentValue} numberOfLines={1} allowFontScaling={false}>{t(`expense.payment.${paymentType}`)}</Text>
                <Ionicons name="chevron-down" size={17} color="#8A91A0" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.addPaymentButton} activeOpacity={0.75} onPress={() => setPaymentVisible(true)}>
              <Text style={styles.addPaymentText} allowFontScaling={false}>{t('expense.add_payment_type')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteBox}>
                <Text style={styles.fieldLabel} allowFontScaling={false}>{t('expense.description')}</Text>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('expense.add_note_placeholder')}
                  placeholderTextColor="#8E94A3"
                  multiline
                  textAlignVertical="top"
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageBox}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The expense itself will still be saved locally.')}
              >
                <Ionicons name="add-circle" size={20} color="#0A83D8" style={styles.imagePlus} />
                <Ionicons name="image-outline" size={42} color="#B9BDC8" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.documentBox}
              activeOpacity={0.75}
              onPress={() => Alert.alert('Offline attachment', 'Document attachments are not saved yet in this offline build. The expense itself will still be saved locally.')}
            >
              <Ionicons name="document-text-outline" size={20} color="#A5A9B2" />
              <Text style={styles.documentText} allowFontScaling={false}>{t('expense.add_document')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.8} onPress={() => saveExpense(true)}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('expense.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveButton} activeOpacity={0.8} onPress={() => saveExpense(false)}>
            <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.moreButton} activeOpacity={0.75} onPress={() => setMoreVisible(true)}>
            <Ionicons name="ellipsis-vertical" size={24} color="#087EA3" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {renderPaymentModal()}
      {renderSettingsModal()}
      {renderMoreModal()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E8EC',
  },
  headerIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 20,
    fontWeight: '800',
    marginLeft: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  taxLabel: {
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '800',
  },
  taxSwitch: {
    width: 43,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#D7D9DE',
    padding: 2,
    justifyContent: 'center',
  },
  taxSwitchOn: {
    backgroundColor: '#BDEEDB',
  },
  taxKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#84878E',
  },
  taxKnobOn: {
    backgroundColor: '#16A373',
    transform: [{ translateX: 19 }],
  },
  content: {
    flex: 1,
    backgroundColor: '#F2F4F6',
  },
  contentInner: {
    paddingBottom: 96,
  },
  docInfo: {
    minHeight: 74,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EBEEF2',
  },
  topField: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  topLabel: {
    color: '#8D93A0',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 5,
  },
  topValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topInput: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    padding: 0,
  },
  docDivider: {
    width: 1,
    height: 42,
    backgroundColor: '#E1E5EA',
  },
  formSection: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 18,
    zIndex: 5,
  },
  fieldWrap: {
    position: 'relative',
    zIndex: 5,
  },
  floatingLabel: {
    position: 'absolute',
    top: -9,
    left: 18,
    zIndex: 2,
    backgroundColor: COLORS.white,
    paddingHorizontal: 5,
    color: '#8E94A3',
    fontSize: 12,
    fontWeight: '700',
  },
  floatingLabelActive: {
    color: '#087EA3',
  },
  inputField: {
    height: 54,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    paddingHorizontal: 18,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: COLORS.white,
  },
  inputFieldActive: {
    borderColor: '#087EA3',
    borderWidth: 2,
  },
  categoryDropdown: {
    position: 'absolute',
    top: 55,
    left: 0,
    right: 0,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E0E5EB',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    overflow: 'hidden',
    zIndex: 20,
  },
  dropdownHeader: {
    minHeight: 54,
    backgroundColor: '#E9EAEC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    gap: 10,
  },
  dropdownHint: {
    color: '#6E7480',
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  addCategoryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A83D8',
    borderRadius: 15,
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 5,
    maxWidth: '54%',
  },
  addCategoryText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },
  categoryRow: {
    height: 51,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: '#F0F2F4',
  },
  categoryName: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
  },
  tableHeaderRow: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '800',
  },
  deleteItemsText: {
    color: '#8F95A1',
    fontSize: 14,
    fontWeight: '800',
  },
  tableScroll: {
    backgroundColor: COLORS.white,
  },
  table: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#DFE3E8',
  },
  tableRow: {
    flexDirection: 'row',
    minHeight: 54,
  },
  tableHead: {
    backgroundColor: '#F3F4F6',
  },
  tableCell: {
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#DFE3E8',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  itemNameCell: {
    width: 180,
  },
  qtyCell: {
    width: 86,
  },
  rateCell: {
    width: 88,
  },
  taxPercentCell: {
    width: 88,
  },
  taxAmountCell: {
    width: 112,
  },
  amountCell: {
    width: 116,
  },
  tableHeadText: {
    color: '#656B76',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  tableInput: {
    minHeight: 44,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
    paddingVertical: 6,
    paddingHorizontal: 0,
  },
  centerInput: {
    textAlign: 'center',
  },
  tableValue: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'right',
  },
  addItemRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderColor: '#DFE3E8',
    backgroundColor: COLORS.white,
  },
  addItemText: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '800',
  },
  totalRow: {
    minHeight: 58,
    backgroundColor: '#F3F3F4',
  },
  totalLabel: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  totalValue: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  dashText: {
    color: '#B5BAC4',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  amountSection: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    minHeight: 92,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  amountLabel: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '800',
  },
  amountInputWrap: {
    width: 238,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  currencySymbol: {
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '800',
  },
  amountInput: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'right',
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#777D86',
    paddingVertical: 6,
  },
  paymentSection: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    paddingHorizontal: 24,
    paddingVertical: 18,
  },
  paymentRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentLabel: {
    flex: 1,
    color: '#6E7480',
    fontSize: 15,
    fontWeight: '800',
  },
  paymentPicker: {
    maxWidth: '56%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  paymentValue: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
  },
  addPaymentButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
  },
  addPaymentText: {
    color: '#087EA3',
    fontSize: 15,
    fontWeight: '800',
  },
  attachmentSection: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    padding: 24,
  },
  noteImageRow: {
    flexDirection: 'row',
    gap: 18,
  },
  noteBox: {
    flex: 1,
    minHeight: 108,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  fieldLabel: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.white,
    color: '#7F8590',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 4,
    marginTop: -18,
    marginLeft: 8,
  },
  noteInput: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
    paddingTop: 8,
  },
  imageBox: {
    width: 94,
    minHeight: 108,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlus: {
    position: 'absolute',
    top: 28,
    left: 24,
    zIndex: 2,
  },
  documentBox: {
    height: 74,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    marginTop: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  documentText: {
    color: '#A1A5AE',
    fontSize: 14,
    fontWeight: '700',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 58,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E7EAEE',
  },
  saveNewButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveNewText: {
    color: '#6C7380',
    fontSize: 16,
    fontWeight: '800',
  },
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A83D8',
  },
  saveText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '800',
  },
  moreButton: {
    width: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 14,
    maxHeight: '78%',
  },
  sheetHeader: {
    height: 62,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F4',
  },
  sheetTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '800',
  },
  sheetClose: {
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  sheetAction: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  sheetActionText: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
  },
  deleteText: {
    color: '#E63946',
  },
  smallSwitch: {
    width: 38,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D7D9DE',
    padding: 2,
    justifyContent: 'center',
  },
  smallSwitchOn: {
    backgroundColor: '#BDEEDB',
  },
  smallSwitchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#84878E',
  },
  smallSwitchKnobOn: {
    backgroundColor: '#16A373',
    transform: [{ translateX: 16 }],
  },
});
