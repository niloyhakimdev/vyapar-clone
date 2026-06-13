import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import {
  deleteExpenseCategory,
  deleteExpense,
  ExpenseCategoryRow,
  ExpenseRow,
  getExpenseById,
  listExpenseCategories,
  listExpenses,
  saveExpenseCategory,
} from '../../services/ExpenseQueryService';

type ExpenseTab = 'categories' | 'items';
type ExpenseType = 'direct' | 'indirect';

type ExpenseCategoryRecord = {
  id: string;
  name: string;
  type: ExpenseType;
  amount: number;
  linkedTransactions: number;
};

type ExpenseItemRecord = {
  id: string;
  name: string;
  categoryId?: string | null;
  categoryName: string;
  amount: number;
  date: string;
  paymentType: string;
  notes?: string | null;
};

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const mapCategory = (row: ExpenseCategoryRow): ExpenseCategoryRecord => ({
  id: row.id,
  name: row.name,
  type: row.description === 'direct' ? 'direct' : 'indirect',
  amount: Number(row.total_amount ?? 0),
  linkedTransactions: Number(row.expense_count ?? 0),
});

const mapExpense = (row: ExpenseRow): ExpenseItemRecord => ({
  id: row.id,
  name: row.name,
  categoryId: row.category_id,
  categoryName: row.category_name || 'Uncategorized',
  amount: Number(row.amount ?? 0),
  date: formatDate(row.expense_date),
  paymentType: row.payment_method || 'cash',
  notes: row.notes,
});

export function ExpenseOverviewScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [activeTab, setActiveTab] = useState<ExpenseTab>('categories');
  const [categories, setCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [items, setItems] = useState<ExpenseItemRecord[]>([]);
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState('');

  const refresh = useCallback(() => {
    let active = true;
    if (!companyId) return undefined;
    Promise.all([listExpenseCategories(companyId), listExpenses(companyId)])
      .then(([categoryRows, expenseRows]) => {
        if (!active) return;
        setCategories(categoryRows.map(mapCategory));
        setItems(expenseRows.map(mapExpense));
      })
      .catch((error) => {
        console.warn('Failed to load expenses overview', error);
      });
    return () => {
      active = false;
    };
  }, [companyId]);

  useFocusEffect(refresh);

  const filteredCategories = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return categories;
    return categories.filter((category) => category.name.toLowerCase().includes(text));
  }, [categories, query]);

  const filteredItems = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(text) ||
        item.categoryName.toLowerCase().includes(text) ||
        item.date.toLowerCase().includes(text),
    );
  }, [items, query]);

  const total =
    activeTab === 'categories'
      ? filteredCategories.reduce((sum, item) => sum + item.amount, 0)
      : filteredItems.reduce((sum, item) => sum + item.amount, 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        navigation={navigation}
        title="Expense"
        rightIcon="search-outline"
        onRightPress={() => setSearchVisible((value) => !value)}
      />

      <View style={styles.tabRow}>
        <TabButton label="Categories" active={activeTab === 'categories'} onPress={() => setActiveTab('categories')} />
        <TabButton label="Items" active={activeTab === 'items'} onPress={() => setActiveTab('items')} />
      </View>

      {searchVisible ? (
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={25} color="#087EA3" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={activeTab === 'categories' ? 'Search Categories' : 'Search Expense Items'}
            placeholderTextColor="#9AA1AD"
            allowFontScaling={false}
          />
        </View>
      ) : null}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel} allowFontScaling={false}>Total:</Text>
        <Text style={styles.totalAmount} allowFontScaling={false}>{money(total)}</Text>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {activeTab === 'categories'
          ? filteredCategories.map((category) => (
              <TouchableOpacity
                key={category.id}
                style={styles.categoryRow}
                activeOpacity={0.78}
                onPress={() => navigation.navigate('ExpenseCategoryDetails', { categoryId: category.id })}
              >
                <Text style={styles.categoryName} numberOfLines={1} allowFontScaling={false}>{category.name}</Text>
                <Text style={styles.rowAmount} allowFontScaling={false}>{money(category.amount)}</Text>
              </TouchableOpacity>
            ))
          : filteredItems.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.itemRow}
                activeOpacity={0.78}
                onPress={() => navigation.navigate('ExpenseItemDetails', { itemId: item.id })}
              >
                <View style={styles.itemMain}>
                  <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                  <Text style={styles.itemMeta} numberOfLines={1} allowFontScaling={false}>{item.categoryName} • {item.date}</Text>
                </View>
                <Text style={styles.rowAmount} allowFontScaling={false}>{money(item.amount)}</Text>
              </TouchableOpacity>
            ))}
      </ScrollView>

      <AddExpenseButton onPress={() => navigation.navigate('Expense')} />
    </SafeAreaView>
  );
}

export function ExpenseCategoryDetailsScreen({ navigation, route }: any) {
  const categoryId = route?.params?.categoryId as string | undefined;
  const companyId = useAuthStore((state) => state.companyId);
  const [category, setCategory] = useState<ExpenseCategoryRecord | undefined>(undefined);
  const [items, setItems] = useState<ExpenseItemRecord[]>([]);
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [editVisible, setEditVisible] = useState(false);
  const [categoryName, setCategoryName] = useState(category?.name || '');
  const [categoryType, setCategoryType] = useState<ExpenseType>(category?.type || 'indirect');
  const [errorText, setErrorText] = useState('');

  const refresh = useCallback(() => {
    let active = true;
    if (!companyId || !categoryId) return undefined;
    Promise.all([listExpenseCategories(companyId), listExpenses(companyId, { categoryId })])
      .then(([categoryRows, expenseRows]) => {
        if (!active) return;
        const nextCategory = categoryRows.map(mapCategory).find((item) => item.id === categoryId);
        setCategory(nextCategory);
        setItems(expenseRows.map(mapExpense));
      })
      .catch((error) => {
        console.warn('Failed to load expense category details', error);
      });
    return () => {
      active = false;
    };
  }, [companyId, categoryId]);

  useFocusEffect(refresh);

  const filteredItems = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return items;
    return items.filter((item) => item.name.toLowerCase().includes(text) || item.date.toLowerCase().includes(text));
  }, [items, query]);

  const openEdit = () => {
    setCategoryName(category?.name || '');
    setCategoryType(category?.type || 'indirect');
    setErrorText('');
    setEditVisible(true);
  };

  const saveCategory = async () => {
    if (!companyId || !category) return;
    try {
      const updated = await saveExpenseCategory(companyId, {
        id: category.id,
        name: categoryName,
        description: categoryType,
      });
      setCategory(mapCategory({ ...(updated as any), expense_count: category.linkedTransactions, total_amount: category.amount }));
      setEditVisible(false);
    } catch (error) {
      console.warn('Failed to update expense category', error);
      setErrorText(error instanceof Error ? error.message : 'Could not save category.');
    }
  };

  const removeCategory = async () => {
    if (!category) return;
    if (category.linkedTransactions > 0) {
      setErrorText('This category has linked expense transactions. Delete or move those expenses first.');
      return;
    }
    try {
      await deleteExpenseCategory(category.id);
      setEditVisible(false);
      navigation.goBack();
    } catch (error) {
      console.warn('Failed to delete expense category', error);
      setErrorText(error instanceof Error ? error.message : 'Could not delete category.');
    }
  };

  if (!category) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Header navigation={navigation} title="Expense Category" />
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle} allowFontScaling={false}>Category not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        navigation={navigation}
        title={category.name}
        rightIcon="search-outline"
        onRightPress={() => setSearchVisible((value) => !value)}
        secondIcon="create-outline"
        onSecondPress={openEdit}
      />

      {searchVisible ? (
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={25} color="#087EA3" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search Expense Items"
            placeholderTextColor="#9AA1AD"
            allowFontScaling={false}
          />
        </View>
      ) : null}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabelMuted} allowFontScaling={false}>Total:</Text>
        <Text style={styles.totalAmount} allowFontScaling={false}>{money(category.amount)}</Text>
      </View>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {filteredItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.itemRow}
            activeOpacity={0.78}
            onPress={() => navigation.navigate('ExpenseItemDetails', { itemId: item.id })}
          >
            <View style={styles.itemMain}>
              <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
              <Text style={styles.itemMeta} numberOfLines={1} allowFontScaling={false}>{item.date} • {item.paymentType}</Text>
            </View>
            <Text style={styles.rowAmount} allowFontScaling={false}>{money(item.amount)}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <AddExpenseButton onPress={() => navigation.navigate('Expense', { categoryId: category.id, categoryName: category.name })} />

      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setEditVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.editSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>Edit Expense Category</Text>
                <TouchableOpacity style={styles.sheetClose} activeOpacity={0.75} onPress={() => setEditVisible(false)}>
                  <Ionicons name="close" size={24} color="#8A91A0" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel} allowFontScaling={false}>Expense Category</Text>
                <TextInput
                  style={styles.modalInput}
                  value={categoryName}
                  onChangeText={setCategoryName}
                  placeholder="Expense Category"
                  placeholderTextColor="#9AA1AD"
                  allowFontScaling={false}
                />
              </View>

              <Text style={styles.modalLabel} allowFontScaling={false}>Expense Type</Text>
              <View style={styles.typeRow}>
                <TypeChip label="Direct Expense" active={categoryType === 'direct'} onPress={() => setCategoryType('direct')} />
                <TypeChip label="Indirect Expense" active={categoryType === 'indirect'} onPress={() => setCategoryType('indirect')} />
              </View>

              {errorText ? <Text style={styles.errorText} allowFontScaling={false}>{errorText}</Text> : null}

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.deleteModalButton} activeOpacity={0.78} onPress={removeCategory}>
                  <Text style={styles.deleteModalText} allowFontScaling={false}>DELETE</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveModalButton} activeOpacity={0.78} onPress={saveCategory}>
                  <Text style={styles.saveModalText} allowFontScaling={false}>SAVE</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

export function ExpenseItemDetailsScreen({ navigation, route }: any) {
  const itemId = route?.params?.itemId as string | undefined;
  const companyId = useAuthStore((state) => state.companyId);
  const [item, setItem] = useState<ExpenseItemRecord | undefined>(undefined);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !itemId) return undefined;
      getExpenseById(companyId, itemId)
        .then((row) => {
          if (active) setItem(row ? mapExpense(row) : undefined);
        })
        .catch((error) => {
          console.warn('Failed to load expense item details', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, itemId]),
  );

  if (!item) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Header navigation={navigation} title="Expense Item" />
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle} allowFontScaling={false}>Expense item not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const remove = async () => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before deleting expense.');
      return;
    }
    await deleteExpense(companyId, item.id);
    setConfirmDelete(false);
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Expense Item" rightIcon="create-outline" onRightPress={() => navigation.navigate('Expense', { expenseItem: item })} />
      <ScrollView style={styles.detailScreen} contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
        <View style={styles.detailCard}>
          <Text style={styles.detailTitle} allowFontScaling={false}>{item.name}</Text>
          <Text style={styles.detailSub} allowFontScaling={false}>{item.categoryName}</Text>
          <View style={styles.detailDivider} />
          <DetailLine label="Amount" value={money(item.amount)} valueGreen />
          <DetailLine label="Date" value={item.date} />
          <DetailLine label="Payment Method" value={item.paymentType === 'cash' ? 'Cash' : item.paymentType} />
          <DetailLine label="Notes" value={item.notes || 'Add Note'} />
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.bottomDelete} activeOpacity={0.82} onPress={() => setConfirmDelete(true)}>
          <Text style={styles.bottomDeleteText} allowFontScaling={false}>Delete</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.bottomEdit} activeOpacity={0.82} onPress={() => navigation.navigate('Expense', { expenseItem: item })}>
          <Text style={styles.bottomEditText} allowFontScaling={false}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ConfirmModal
        visible={confirmDelete}
        title="Delete this expense?"
        body="This expense item will be removed from category totals and reports."
        onCancel={() => setConfirmDelete(false)}
        onDelete={remove}
      />
    </SafeAreaView>
  );
}

function Header({
  navigation,
  title,
  rightIcon,
  secondIcon,
  onRightPress,
  onSecondPress,
}: {
  navigation: any;
  title: string;
  rightIcon?: string;
  secondIcon?: string;
  onRightPress?: () => void;
  onSecondPress?: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#29475B" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      {rightIcon ? (
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onRightPress}>
          <Ionicons name={rightIcon as any} size={27} color="#29475B" />
        </TouchableOpacity>
      ) : null}
      {secondIcon ? (
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onSecondPress}>
          <Ionicons name={secondIcon as any} size={25} color="#29475B" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function TabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.tabButton} activeOpacity={0.78} onPress={onPress}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} allowFontScaling={false}>{label}</Text>
      <View style={[styles.tabUnderline, active && styles.tabUnderlineActive]} />
    </TouchableOpacity>
  );
}

function TypeChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.typeChip, active && styles.typeChipActive]} activeOpacity={0.78} onPress={onPress}>
      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function AddExpenseButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.addExpenseButton} activeOpacity={0.86} onPress={onPress}>
      <View style={styles.addIconCircle}>
        <Ionicons name="add" size={24} color="#EF1744" />
      </View>
      <Text style={styles.addExpenseText} allowFontScaling={false}>Add Expenses</Text>
    </TouchableOpacity>
  );
}

function DetailLine({ label, value, valueGreen }: { label: string; value: string; valueGreen?: boolean }) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.detailValue, valueGreen && styles.detailValueGreen]} numberOfLines={2} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function ConfirmModal({
  visible,
  title,
  body,
  onCancel,
  onDelete,
}: {
  visible: boolean;
  title: string;
  body: string;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.confirmOverlay}>
        <View style={styles.confirmCard}>
          <Text style={styles.confirmTitle} allowFontScaling={false}>{title}</Text>
          <Text style={styles.confirmBody} allowFontScaling={false}>{body}</Text>
          <View style={styles.confirmActions}>
            <TouchableOpacity style={styles.cancelButton} activeOpacity={0.75} onPress={onCancel}>
              <Text style={styles.cancelText} allowFontScaling={false}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.confirmDeleteButton} activeOpacity={0.75} onPress={onDelete}>
              <Text style={styles.confirmDeleteText} allowFontScaling={false}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 74,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E9EDF2',
  },
  headerIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#29475B', fontSize: 21, fontWeight: '900', marginLeft: 8 },
  tabRow: { height: 76, flexDirection: 'row', backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  tabText: { color: '#29475B', fontSize: 15, fontWeight: '800', marginBottom: 24 },
  tabTextActive: { color: '#0A83D8' },
  tabUnderline: { height: 3, alignSelf: 'stretch', backgroundColor: 'transparent' },
  tabUnderlineActive: { backgroundColor: '#0A83D8' },
  searchWrap: {
    height: 56,
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E7ED',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    elevation: 1,
  },
  searchInput: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingLeft: 12 },
  totalRow: {
    minHeight: 68,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 30,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  totalLabel: { color: COLORS.textDark, fontSize: 16, fontWeight: '900', marginRight: 18 },
  totalLabelMuted: { color: '#9AA1AD', fontSize: 16, fontWeight: '900', marginRight: 18 },
  totalAmount: { color: '#0A83D8', fontSize: 16, fontWeight: '900' },
  list: { flex: 1, backgroundColor: COLORS.white },
  listContent: { paddingBottom: 112 },
  categoryRow: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 30,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  categoryName: { flex: 1, color: COLORS.textDark, fontSize: 17, fontWeight: '800', marginRight: 16 },
  rowAmount: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  itemRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 30,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
  },
  itemMain: { flex: 1, minWidth: 0, marginRight: 14 },
  itemName: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  itemMeta: { color: '#8C93A0', fontSize: 12, fontWeight: '700', marginTop: 7 },
  addExpenseButton: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 20,
    minWidth: 230,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EF1744',
    paddingHorizontal: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    elevation: 6,
    shadowColor: '#4F5968',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  addIconCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  addExpenseText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { color: '#687080', fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  editSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 22, paddingBottom: 20 },
  sheetHeader: { minHeight: 64, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF2F5' },
  sheetTitle: { flex: 1, color: COLORS.textDark, fontSize: 18, fontWeight: '900' },
  sheetClose: { width: 42, height: 42, alignItems: 'flex-end', justifyContent: 'center' },
  modalField: { marginTop: 20 },
  modalLabel: { color: '#687080', fontSize: 12, fontWeight: '900', marginBottom: 8 },
  modalInput: {
    height: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#9FA7B2',
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
    paddingHorizontal: 14,
  },
  typeRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  typeChip: { flex: 1, height: 46, borderRadius: 23, backgroundColor: '#F1F3F6', alignItems: 'center', justifyContent: 'center' },
  typeChipActive: { backgroundColor: '#EAF6FF', borderWidth: 1, borderColor: '#0A83D8' },
  typeChipText: { color: '#7A8290', fontSize: 13, fontWeight: '900' },
  typeChipTextActive: { color: '#0A83D8' },
  errorText: { color: COLORS.danger, fontSize: 12, fontWeight: '800', lineHeight: 18, marginTop: 14 },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 22 },
  deleteModalButton: { flex: 1, height: 48, borderRadius: 8, backgroundColor: '#FFF1F1', alignItems: 'center', justifyContent: 'center' },
  saveModalButton: { flex: 1, height: 48, borderRadius: 8, backgroundColor: '#0A83D8', alignItems: 'center', justifyContent: 'center' },
  deleteModalText: { color: COLORS.danger, fontSize: 13, fontWeight: '900' },
  saveModalText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
  detailScreen: { flex: 1, backgroundColor: '#F2F4F6' },
  detailContent: { padding: 16, paddingBottom: 96 },
  detailCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  detailTitle: { color: COLORS.textDark, fontSize: 19, fontWeight: '900' },
  detailSub: { color: '#8B93A0', fontSize: 13, fontWeight: '800', marginTop: 8 },
  detailDivider: { height: 1, backgroundColor: '#EEF2F5', marginVertical: 16 },
  detailLine: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F0F3F6' },
  detailLabel: { flex: 1, color: '#687080', fontSize: 13, fontWeight: '800' },
  detailValue: { flex: 1, color: COLORS.textDark, fontSize: 13, fontWeight: '900', textAlign: 'right' },
  detailValueGreen: { color: '#16A873' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 62, flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#DDE2E8', backgroundColor: COLORS.white },
  bottomDelete: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bottomEdit: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A83D8' },
  bottomDeleteText: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  bottomEditText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  confirmCard: { width: '100%', borderRadius: 14, backgroundColor: COLORS.white, padding: 18 },
  confirmTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  confirmBody: { color: '#687080', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 8 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelButton: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F4F7' },
  confirmDeleteButton: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.danger },
  cancelText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  confirmDeleteText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
});
