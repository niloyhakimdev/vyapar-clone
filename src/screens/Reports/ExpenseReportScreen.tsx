import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { COLORS } from '../../constants/theme';
import { exportReport as exportReportFile } from '../../services/ActionService';
import {
  ExpenseCategoryRow,
  ExpenseRow,
  listExpenseCategories,
  listExpenses,
} from '../../services/ExpenseQueryService';
import { useAuthStore } from '../../store/useAuthStore';

type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'This Year' | 'Custom Range';
type ExpenseTypeFilter = 'All Expense Type' | 'Direct Expense' | 'Indirect Expense';
type FilterTab = 'user' | 'category' | 'type' | 'item' | 'payment';
type SortMode = 'Newest' | 'Oldest' | 'Amount High' | 'Amount Low' | 'Name A-Z';
type ExportType = 'PDF' | 'XLS';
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
  categoryId: string;
  categoryName: string;
  amount: number;
  date: string;
  paymentType: string;
  notes?: string | null;
};
type ItemGroup = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  count: number;
  firstDate: string;
  items: ExpenseItemRecord[];
};
type ChartRow = { label: string; value: number };

const datePresets: DatePreset[] = ['Today', 'This Week', 'This Month', 'Last Month', 'This Year', 'Custom Range'];
const expenseTypeFilters: ExpenseTypeFilter[] = ['All Expense Type', 'Direct Expense', 'Indirect Expense'];
const sortModes: SortMode[] = ['Newest', 'Oldest', 'Amount High', 'Amount Low', 'Name A-Z'];
const PAGE_SIZE = 10;
const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function ExpenseReportScreen({ navigation }: any) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <PlainHeader navigation={navigation} title="Expense Report" />
      <View style={styles.hubBody}>
        <ReportMenuCard
          icon="receipt-outline"
          title="Transaction Report"
          subtitle="Expense transactions with payment method and filters"
          onPress={() => navigation.navigate('ExpenseTransactionReport')}
        />
        <ReportMenuCard
          icon="albums-outline"
          title="Category Report"
          subtitle="Category wise totals and linked expense entries"
          onPress={() => navigation.navigate('ExpenseCategoryReport')}
        />
        <ReportMenuCard
          icon="list-outline"
          title="Item Report"
          subtitle="Item wise expense totals and transaction drilldown"
          onPress={() => navigation.navigate('ExpenseItemReport')}
        />
      </View>
    </SafeAreaView>
  );
}

export function ExpenseTransactionReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [items, setItems] = useState<ExpenseItemRecord[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('user');
  const [userFilter, setUserFilter] = useState('All Users');
  const [categoryFilter, setCategoryFilter] = useState('All Category');
  const [typeFilter, setTypeFilter] = useState<ExpenseTypeFilter>('All Expense Type');
  const [itemFilter, setItemFilter] = useState('All Item');
  const [paymentFilter, setPaymentFilter] = useState('All Payment Type');
  const [draftUser, setDraftUser] = useState(userFilter);
  const [draftCategory, setDraftCategory] = useState(categoryFilter);
  const [draftType, setDraftType] = useState<ExpenseTypeFilter>(typeFilter);
  const [draftItem, setDraftItem] = useState(itemFilter);
  const [draftPayment, setDraftPayment] = useState(paymentFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [reportSearch, setReportSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('Newest');
  const [sortSheetVisible, setSortSheetVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<ExportType | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<ExpenseItemRecord | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setItems([]);
        setCategories([]);
        return;
      }
      loadExpenseReportData(companyId)
        .then(({ items: nextItems, categories: nextCategories }) => {
          setItems(nextItems);
          setCategories(nextCategories);
        })
        .catch(() => {
          setItems([]);
          setCategories([]);
        });
    }, [companyId]),
  );

  const dateRange = useMemo(() => getDateRange(datePreset), [datePreset]);
  const typeByCategory = useMemo(() => new Map(categories.map((category) => [category.id, category.type])), [categories]);
  const categoryOptions = useMemo(() => ['All Category', ...categories.map((category) => category.name)], [categories]);
  const itemOptions = useMemo(() => ['All Item', ...Array.from(new Set(items.map((item) => item.name)))], [items]);
  const paymentOptions = useMemo(() => {
    const detected = Array.from(new Set(items.map((item) => displayPayment(item.paymentType))));
    return ['All Payment Type', ...Array.from(new Set(['Cash', 'Bank', 'Mobile Banking', 'Cheque', 'Card', ...detected]))];
  }, [items]);

  const filteredItems = useMemo(() => {
    const search = reportSearch.trim().toLowerCase();
    return items.filter((item) => {
      const parsedDate = parseBusinessDate(item.date);
      const categoryType = typeByCategory.get(item.categoryId);
      const dateMatches = !parsedDate || (parsedDate >= dateRange.from && parsedDate <= dateRange.to);
      const searchMatches =
        !search ||
        item.name.toLowerCase().includes(search) ||
        item.categoryName.toLowerCase().includes(search) ||
        item.date.toLowerCase().includes(search) ||
        displayPayment(item.paymentType).toLowerCase().includes(search);
      const categoryMatches = categoryFilter === 'All Category' || item.categoryName === categoryFilter;
      const itemMatches = itemFilter === 'All Item' || item.name === itemFilter;
      const typeMatches = typeFilter === 'All Expense Type' || expenseTypeLabel(categoryType) === typeFilter;
      const paymentMatches = paymentFilter === 'All Payment Type' || displayPayment(item.paymentType) === paymentFilter;
      return dateMatches && searchMatches && categoryMatches && itemMatches && typeMatches && paymentMatches;
    });
  }, [categoryFilter, dateRange, itemFilter, items, paymentFilter, reportSearch, typeByCategory, typeFilter]);

  const sortedItems = useMemo(() => sortExpenseItems(filteredItems, sortMode), [filteredItems, sortMode]);
  const pagedItems = useMemo(() => sortedItems.slice(0, page * PAGE_SIZE), [page, sortedItems]);

  const totalExpense = useMemo(() => filteredItems.reduce((sum, item) => sum + item.amount, 0), [filteredItems]);
  const cashExpense = useMemo(
    () => filteredItems.filter((item) => displayPayment(item.paymentType) === 'Cash').reduce((sum, item) => sum + item.amount, 0),
    [filteredItems],
  );
  const categoryAnalytics = useMemo(() => buildCategoryAnalytics(filteredItems), [filteredItems]);
  const partyAnalytics = useMemo(() => buildPartyAnalytics(filteredItems), [filteredItems]);

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, datePreset, itemFilter, paymentFilter, reportSearch, sortMode, typeFilter, userFilter]);
  const bankExpense = useMemo(
    () => filteredItems.filter((item) => displayPayment(item.paymentType) === 'Bank').reduce((sum, item) => sum + item.amount, 0),
    [filteredItems],
  );

  const openFilters = () => {
    setDraftUser(userFilter);
    setDraftCategory(categoryFilter);
    setDraftType(typeFilter);
    setDraftItem(itemFilter);
    setDraftPayment(paymentFilter);
    setSearchQuery('');
    setFilterTab('user');
    setFilterVisible(true);
  };

  const applyFilters = () => {
    setUserFilter(draftUser);
    setCategoryFilter(draftCategory);
    setTypeFilter(draftType);
    setItemFilter(draftItem);
    setPaymentFilter(draftPayment);
    setPage(1);
    setFilterVisible(false);
  };

  const resetFilters = () => {
    setDraftUser('All Users');
    setDraftCategory('All Category');
    setDraftType('All Expense Type');
    setDraftItem('All Item');
    setDraftPayment('All Payment Type');
    setSearchQuery('');
  };

  const exportReport = (type: 'PDF' | 'XLS') => {
    setExporting(type);
    exportReportFile('expense_reports', type === 'PDF' ? 'pdf' : 'excel', {
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
    }).finally(() => setExporting(null));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ReportHeader
        navigation={navigation}
        title="Expense Transaction Report"
        exporting={exporting}
        onPdf={() => exportReport('PDF')}
        onXls={() => exportReport('XLS')}
      />
      <DateFilterRow datePreset={datePreset} dateRange={dateRange} onPress={() => setDateSheetVisible(true)} />
      <View style={styles.filterArea}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle} allowFontScaling={false}>Filters Applied:</Text>
          <TouchableOpacity style={styles.filterButton} activeOpacity={0.75} onPress={openFilters}>
            <Ionicons name="filter-outline" size={20} color="#087EA3" />
            <Text style={styles.filterButtonText} allowFontScaling={false}>Filters</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label={`User - ${userFilter}`} />
          <FilterChip label={`Expense Type - ${typeFilter}`} />
          <FilterChip label={`Category - ${categoryFilter}`} />
          <FilterChip label={`Item - ${itemFilter}`} />
          <FilterChip label={`Payment - ${paymentFilter}`} />
        </ScrollView>
      </View>
      <SearchSortBar
        value={reportSearch}
        onChangeText={setReportSearch}
        placeholder="Search expense transactions"
        sortMode={sortMode}
        onSortPress={() => setSortSheetVisible(true)}
      />

      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryGrid}>
          <SummaryCard label="No of Txns" value={String(filteredItems.length)} />
          <SummaryCard label="Total Expense" value={money(totalExpense)} danger />
          <SummaryCard label="Cash Expense" value={money(cashExpense)} />
          <SummaryCard label="Bank Expense" value={money(bankExpense)} />
        </View>
        <ExpenseChartSummary title="Chart Summary" rows={categoryAnalytics} total={totalExpense} />
        <ExpenseChartSummary title="Party-wise Expense Analytics" rows={partyAnalytics} total={totalExpense} accent="#E35D7A" />

        {sortedItems.length ? (
          pagedItems.map((item) => {
            const expenseType = expenseTypeLabel(typeByCategory.get(item.categoryId));
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.reportCard}
                activeOpacity={0.84}
                onPress={() => setSelectedTransaction(item)}
              >
                <View style={styles.reportTop}>
                  <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{item.categoryName}</Text>
                  <Text style={styles.cardAmountDanger} allowFontScaling={false}>{money(item.amount)}</Text>
                </View>
                <View style={styles.badgeRow}>
                  <Text style={styles.itemNameText} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText} allowFontScaling={false}>{expenseType}</Text>
                  </View>
                </View>
                <View style={styles.metricRowCompact}>
                  <Metric label="Date" value={item.date} />
                  <Metric label="Payment Type" value={displayPayment(item.paymentType)} />
                </View>
              </TouchableOpacity>
            );
          })
        ) : (
          <EmptyReport label="No expense transactions found" />
        )}
        {pagedItems.length < sortedItems.length ? (
          <LoadMoreButton onPress={() => setPage((value) => value + 1)} remaining={sortedItems.length - pagedItems.length} />
        ) : null}
      </ScrollView>

      <DatePresetSheet
        visible={dateSheetVisible}
        current={datePreset}
        onClose={() => setDateSheetVisible(false)}
        onSelect={(preset) => {
          setDatePreset(preset);
          setDateSheetVisible(false);
        }}
      />

      <ExpenseFilterSheet
        visible={filterVisible}
        tab={filterTab}
        setTab={setFilterTab}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        categoryOptions={categoryOptions}
        itemOptions={itemOptions}
        paymentOptions={paymentOptions}
        draftUser={draftUser}
        setDraftUser={setDraftUser}
        draftCategory={draftCategory}
        setDraftCategory={setDraftCategory}
        draftType={draftType}
        setDraftType={setDraftType}
        draftItem={draftItem}
        setDraftItem={setDraftItem}
        draftPayment={draftPayment}
        setDraftPayment={setDraftPayment}
        onClose={() => setFilterVisible(false)}
        onReset={resetFilters}
        onApply={applyFilters}
      />
      <SortSheet
        visible={sortSheetVisible}
        current={sortMode}
        onClose={() => setSortSheetVisible(false)}
        onSelect={(mode) => {
          setSortMode(mode);
          setSortSheetVisible(false);
        }}
      />
      <ExpenseTransactionDetailModal
        visible={!!selectedTransaction}
        item={selectedTransaction}
        expenseType={selectedTransaction ? expenseTypeLabel(typeByCategory.get(selectedTransaction.categoryId)) : ''}
        onClose={() => setSelectedTransaction(null)}
        onOpenDetails={() => {
          if (!selectedTransaction) return;
          const id = selectedTransaction.id;
          setSelectedTransaction(null);
          navigation.navigate('ExpenseItemDetails', { itemId: id });
        }}
      />
    </SafeAreaView>
  );
}

export function ExpenseCategoryReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [categories, setCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [searchText, setSearchText] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('Amount High');
  const [sortSheetVisible, setSortSheetVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<ExportType | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setCategories([]);
        return;
      }
      listExpenseCategories(companyId)
        .then((rows) => setCategories(rows.map(mapExpenseCategory)))
        .catch(() => setCategories([]));
    }, [companyId]),
  );

  const filteredCategories = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    const rows = search
      ? categories.filter((category) => category.name.toLowerCase().includes(search) || expenseTypeLabel(category.type).toLowerCase().includes(search))
      : categories;
    return sortExpenseCategories(rows, sortMode);
  }, [categories, searchText, sortMode]);
  const pagedCategories = useMemo(() => filteredCategories.slice(0, page * PAGE_SIZE), [filteredCategories, page]);
  const total = useMemo(() => filteredCategories.reduce((sum, category) => sum + category.amount, 0), [filteredCategories]);
  const chartRows = useMemo(
    () => filteredCategories.map((category) => ({ label: category.name, value: category.amount })).filter((row) => row.value > 0),
    [filteredCategories],
  );

  useEffect(() => {
    setPage(1);
  }, [searchText, sortMode]);

  const exportReport = (type: 'PDF' | 'XLS') => {
    setExporting(type);
    exportReportFile('expense_reports', type === 'PDF' ? 'pdf' : 'excel').finally(() => setExporting(null));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ReportHeader
        navigation={navigation}
        title="Expense Category Report"
        exporting={exporting}
        onPdf={() => exportReport('PDF')}
        onXls={() => exportReport('XLS')}
      />
      <SearchSortBar
        value={searchText}
        onChangeText={setSearchText}
        placeholder="Search expense category"
        sortMode={sortMode}
        onSortPress={() => setSortSheetVisible(true)}
      />
      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryGrid}>
          <SummaryCard label="Categories" value={String(filteredCategories.length)} />
          <SummaryCard label="Total Expense" value={money(total)} danger />
        </View>
        <ExpenseChartSummary title="Chart Summary" rows={chartRows} total={total} />
        {pagedCategories.length ? (
          pagedCategories.map((category) => (
            <TouchableOpacity
              key={category.id}
              style={styles.reportCardSmall}
              activeOpacity={0.84}
              onPress={() => navigation.navigate('ExpenseCategoryDetails', { categoryId: category.id })}
            >
              <View style={styles.reportTop}>
                <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{category.name}</Text>
                <Text style={styles.cardAmountDanger} allowFontScaling={false}>{money(category.amount)}</Text>
              </View>
              <View style={styles.metricRowCompact}>
                <Metric label="Expense Type" value={expenseTypeLabel(category.type)} />
                <Metric label="Total Transactions" value={String(category.linkedTransactions)} />
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <EmptyReport label="No expense categories found" />
        )}
        {pagedCategories.length < filteredCategories.length ? (
          <LoadMoreButton onPress={() => setPage((value) => value + 1)} remaining={filteredCategories.length - pagedCategories.length} />
        ) : null}
      </ScrollView>
      <SortSheet
        visible={sortSheetVisible}
        current={sortMode}
        onClose={() => setSortSheetVisible(false)}
        onSelect={(mode) => {
          setSortMode(mode);
          setSortSheetVisible(false);
        }}
      />
    </SafeAreaView>
  );
}

export function ExpenseItemReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [items, setItems] = useState<ExpenseItemRecord[]>([]);
  const [categories, setCategories] = useState<ExpenseCategoryRecord[]>([]);
  const [searchText, setSearchText] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('Amount High');
  const [sortSheetVisible, setSortSheetVisible] = useState(false);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<ExportType | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<ItemGroup | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<ExpenseItemRecord | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setItems([]);
        setCategories([]);
        return;
      }
      loadExpenseReportData(companyId)
        .then(({ items: nextItems, categories: nextCategories }) => {
          setItems(nextItems);
          setCategories(nextCategories);
        })
        .catch(() => {
          setItems([]);
          setCategories([]);
        });
    }, [companyId]),
  );

  const typeByCategory = useMemo(() => new Map(categories.map((category) => [category.id, category.type])), [categories]);
  const itemGroups = useMemo(() => buildItemGroups(items), [items]);
  const filteredGroups = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    const rows = search
      ? itemGroups.filter(
          (item) =>
            item.name.toLowerCase().includes(search) ||
            item.categoryName.toLowerCase().includes(search) ||
            expenseTypeLabel(typeByCategory.get(item.categoryId)).toLowerCase().includes(search),
        )
      : itemGroups;
    return sortItemGroups(rows, sortMode);
  }, [itemGroups, searchText, sortMode, typeByCategory]);
  const pagedGroups = useMemo(() => filteredGroups.slice(0, page * PAGE_SIZE), [filteredGroups, page]);
  const total = useMemo(() => filteredGroups.reduce((sum, item) => sum + item.amount, 0), [filteredGroups]);
  const chartRows = useMemo(
    () => filteredGroups.map((item) => ({ label: item.name, value: item.amount })).filter((row) => row.value > 0),
    [filteredGroups],
  );

  useEffect(() => {
    setPage(1);
  }, [searchText, sortMode]);

  const exportReport = (type: 'PDF' | 'XLS') => {
    setExporting(type);
    exportReportFile('expense_reports', type === 'PDF' ? 'pdf' : 'excel').finally(() => setExporting(null));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ReportHeader
        navigation={navigation}
        title="Expense Item Report"
        exporting={exporting}
        onPdf={() => exportReport('PDF')}
        onXls={() => exportReport('XLS')}
      />
      <SearchSortBar
        value={searchText}
        onChangeText={setSearchText}
        placeholder="Search expense item"
        sortMode={sortMode}
        onSortPress={() => setSortSheetVisible(true)}
      />
      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryGrid}>
          <SummaryCard label="Items" value={String(filteredGroups.length)} />
          <SummaryCard label="Total Expense" value={money(total)} danger />
        </View>
        <ExpenseChartSummary title="Chart Summary" rows={chartRows} total={total} />
        {pagedGroups.length ? (
          pagedGroups.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.reportCardSmall}
              activeOpacity={0.84}
              onPress={() => setSelectedGroup(item)}
            >
              <View style={styles.reportTop}>
                <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                <Text style={styles.cardAmountDanger} allowFontScaling={false}>{money(item.amount)}</Text>
              </View>
              <View style={styles.metricRowCompact}>
                <Metric label="Category" value={item.categoryName} />
                <Metric label="Expense Type" value={expenseTypeLabel(typeByCategory.get(item.categoryId))} />
              </View>
              <View style={styles.metricRowCompact}>
                <Metric label="Total Transactions" value={String(item.count)} />
                <Metric label="Last Date" value={item.firstDate} />
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <EmptyReport label="No expense items found" />
        )}
        {pagedGroups.length < filteredGroups.length ? (
          <LoadMoreButton onPress={() => setPage((value) => value + 1)} remaining={filteredGroups.length - pagedGroups.length} />
        ) : null}
      </ScrollView>
      <SortSheet
        visible={sortSheetVisible}
        current={sortMode}
        onClose={() => setSortSheetVisible(false)}
        onSelect={(mode) => {
          setSortMode(mode);
          setSortSheetVisible(false);
        }}
      />
      <ItemTransactionsModal
        visible={!!selectedGroup}
        group={selectedGroup}
        onClose={() => setSelectedGroup(null)}
        onSelectTransaction={(item) => {
          setSelectedGroup(null);
          setSelectedTransaction(item);
        }}
      />
      <ExpenseTransactionDetailModal
        visible={!!selectedTransaction}
        item={selectedTransaction}
        expenseType={selectedTransaction ? expenseTypeLabel(typeByCategory.get(selectedTransaction.categoryId)) : ''}
        onClose={() => setSelectedTransaction(null)}
        onOpenDetails={() => {
          if (!selectedTransaction) return;
          const id = selectedTransaction.id;
          setSelectedTransaction(null);
          navigation.navigate('ExpenseItemDetails', { itemId: id });
        }}
      />
    </SafeAreaView>
  );
}

function PlainHeader({ navigation, title }: { navigation: any; title: string }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#3C4655" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} allowFontScaling={false}>{title}</Text>
    </View>
  );
}

function ReportHeader({
  navigation,
  title,
  exporting,
  onPdf,
  onXls,
}: {
  navigation: any;
  title: string;
  exporting?: ExportType | null;
  onPdf: () => void;
  onXls: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#3C4655" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} disabled={!!exporting} onPress={onPdf}>
        {exporting === 'PDF' ? <ActivityIndicator color={COLORS.white} size="small" /> : <Text style={styles.exportText} allowFontScaling={false}>Pdf</Text>}
      </TouchableOpacity>
      <TouchableOpacity style={styles.xlsButton} activeOpacity={0.75} disabled={!!exporting} onPress={onXls}>
        {exporting === 'XLS' ? <ActivityIndicator color={COLORS.white} size="small" /> : <Text style={styles.exportText} allowFontScaling={false}>xls</Text>}
        <View style={styles.exportDot} />
      </TouchableOpacity>
    </View>
  );
}

function SearchSortBar({
  value,
  onChangeText,
  placeholder,
  sortMode,
  onSortPress,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  sortMode: SortMode;
  onSortPress: () => void;
}) {
  return (
    <View style={styles.searchSortWrap}>
      <View style={styles.reportSearchBox}>
        <Ionicons name="search-outline" size={21} color="#087EA3" />
        <TextInput
          style={styles.reportSearchInput}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#98A1AE"
          allowFontScaling={false}
        />
      </View>
      <TouchableOpacity style={styles.sortButton} activeOpacity={0.78} onPress={onSortPress}>
        <Ionicons name="swap-vertical-outline" size={19} color="#087EA3" />
        <Text style={styles.sortText} numberOfLines={1} allowFontScaling={false}>{sortMode}</Text>
      </TouchableOpacity>
    </View>
  );
}

function DateFilterRow({
  datePreset,
  dateRange,
  onPress,
}: {
  datePreset: DatePreset;
  dateRange: { from: Date; to: Date };
  onPress: () => void;
}) {
  return (
    <View style={styles.dateRow}>
      <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={onPress}>
        <Text style={styles.dateText} allowFontScaling={false}>{datePreset}</Text>
        <Ionicons name="chevron-down" size={21} color="#087EA3" />
      </TouchableOpacity>
      <View style={styles.dateDivider} />
      <Ionicons name="calendar-outline" size={24} color="#087EA3" />
      <Text style={styles.dateRange} numberOfLines={1} allowFontScaling={false}>{formatDate(dateRange.from)} TO {formatDate(dateRange.to)}</Text>
    </View>
  );
}

function ReportMenuCard({ icon, title, subtitle, onPress }: { icon: string; title: string; subtitle: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.menuCard} activeOpacity={0.84} onPress={onPress}>
      <View style={styles.menuIconBox}>
        <Ionicons name={icon as any} size={25} color="#0A83D8" />
      </View>
      <View style={styles.menuCardText}>
        <Text style={styles.menuCardTitle} allowFontScaling={false}>{title}</Text>
        <Text style={styles.menuCardSub} numberOfLines={2} allowFontScaling={false}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color="#8C93A0" />
    </TouchableOpacity>
  );
}

function FilterChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function SummaryCard({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, danger && styles.dangerValue]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel} allowFontScaling={false}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function EmptyReport({ label }: { label: string }) {
  return (
    <View style={styles.emptyCard}>
      <Ionicons name="document-text-outline" size={46} color="#B8C7D6" />
      <Text style={styles.emptyText} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function LoadMoreButton({ remaining, onPress }: { remaining: number; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.loadMoreButton} activeOpacity={0.78} onPress={onPress}>
      <Text style={styles.loadMoreText} allowFontScaling={false}>Load More ({remaining})</Text>
    </TouchableOpacity>
  );
}

function ExpenseChartSummary({
  title,
  rows,
  total,
  accent = '#0A83D8',
}: {
  title: string;
  rows: { label: string; value: number }[];
  total: number;
  accent?: string;
}) {
  const visibleRows = rows.length ? rows.slice(0, 4) : [{ label: 'No data', value: 0 }];

  return (
    <View style={styles.chartCard}>
      <View style={styles.chartHeader}>
        <Text style={styles.chartTitle} allowFontScaling={false}>{title}</Text>
        <Text style={styles.chartTotal} allowFontScaling={false}>{money(total)}</Text>
      </View>
      {visibleRows.map((row) => {
        const percent = total > 0 ? Math.max(6, Math.min(100, (row.value / total) * 100)) : 0;
        return (
          <View key={row.label} style={styles.chartRow}>
            <View style={styles.chartTextRow}>
              <Text style={styles.chartLabel} numberOfLines={1} allowFontScaling={false}>{row.label}</Text>
              <Text style={styles.chartValue} allowFontScaling={false}>{money(row.value)}</Text>
            </View>
            <View style={styles.chartTrack}>
              <View style={[styles.chartFill, { width: `${percent}%`, backgroundColor: row.value > 0 ? accent : '#D5DCE5' }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function SortSheet({
  visible,
  current,
  onClose,
  onSelect,
}: {
  visible: boolean;
  current: SortMode;
  onClose: () => void;
  onSelect: (mode: SortMode) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.dateSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>Sort By</Text>
            {sortModes.map((mode) => (
              <RadioRow key={mode} label={mode} selected={current === mode} onPress={() => onSelect(mode)} />
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function ExpenseTransactionDetailModal({
  visible,
  item,
  expenseType,
  onClose,
  onOpenDetails,
}: {
  visible: boolean;
  item: ExpenseItemRecord | null;
  expenseType: string;
  onClose: () => void;
  onOpenDetails: () => void;
}) {
  if (!item) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.detailSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Expense Details</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={28} color="#8D93A3" />
              </TouchableOpacity>
            </View>
            <View style={styles.detailBody}>
              <DetailRow label="Category" value={item.categoryName} />
              <DetailRow label="Item" value={item.name} />
              <DetailRow label="Expense Type" value={expenseType} />
              <DetailRow label="Date" value={item.date} />
              <DetailRow label="Amount" value={money(item.amount)} danger />
              <DetailRow label="Payment Type" value={displayPayment(item.paymentType)} />
              <DetailRow label="Notes" value={item.notes || 'Add Note'} />
            </View>
            <TouchableOpacity style={styles.openDetailsButton} activeOpacity={0.8} onPress={onOpenDetails}>
              <Text style={styles.openDetailsText} allowFontScaling={false}>Open Full Details</Text>
            </TouchableOpacity>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function ItemTransactionsModal({
  visible,
  group,
  onClose,
  onSelectTransaction,
}: {
  visible: boolean;
  group: ItemGroup | null;
  onClose: () => void;
  onSelectTransaction: (item: ExpenseItemRecord) => void;
}) {
  if (!group) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.detailSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} numberOfLines={1} allowFontScaling={false}>{group.name} Transactions</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={28} color="#8D93A3" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.transactionList} showsVerticalScrollIndicator={false}>
              {group.items.map((item) => (
                <TouchableOpacity key={item.id} style={styles.transactionRow} activeOpacity={0.78} onPress={() => onSelectTransaction(item)}>
                  <View style={styles.transactionMain}>
                    <Text style={styles.transactionTitle} numberOfLines={1} allowFontScaling={false}>{item.categoryName}</Text>
                    <Text style={styles.transactionMeta} allowFontScaling={false}>{item.date} - {displayPayment(item.paymentType)}</Text>
                  </View>
                  <Text style={styles.transactionAmount} allowFontScaling={false}>{money(item.amount)}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function DetailRow({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.detailValue, danger && styles.detailDanger]} numberOfLines={2} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function ExpenseFilterSheet({
  visible,
  tab,
  setTab,
  searchQuery,
  setSearchQuery,
  categoryOptions,
  itemOptions,
  paymentOptions,
  draftUser,
  setDraftUser,
  draftCategory,
  setDraftCategory,
  draftType,
  setDraftType,
  draftItem,
  setDraftItem,
  draftPayment,
  setDraftPayment,
  onClose,
  onReset,
  onApply,
}: {
  visible: boolean;
  tab: FilterTab;
  setTab: (tab: FilterTab) => void;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  categoryOptions: string[];
  itemOptions: string[];
  paymentOptions: string[];
  draftUser: string;
  setDraftUser: (value: string) => void;
  draftCategory: string;
  setDraftCategory: (value: string) => void;
  draftType: ExpenseTypeFilter;
  setDraftType: (value: ExpenseTypeFilter) => void;
  draftItem: string;
  setDraftItem: (value: string) => void;
  draftPayment: string;
  setDraftPayment: (value: string) => void;
  onClose: () => void;
  onReset: () => void;
  onApply: () => void;
}) {
  const query = searchQuery.trim().toLowerCase();
  const filteredCategories = query ? categoryOptions.filter((option) => option.toLowerCase().includes(query)) : categoryOptions;
  const filteredItems = query ? itemOptions.filter((option) => option.toLowerCase().includes(query)) : itemOptions;

  const renderOptions = () => {
    if (tab === 'user') {
      return ['All Users', 'Admin'].map((option) => (
        <RadioRow key={option} label={option} selected={draftUser === option} onPress={() => setDraftUser(option)} />
      ));
    }

    if (tab === 'type') {
      return expenseTypeFilters.map((option) => (
        <RadioRow key={option} label={option} selected={draftType === option} onPress={() => setDraftType(option)} />
      ));
    }

    if (tab === 'payment') {
      return paymentOptions.map((option) => (
        <RadioRow key={option} label={option} selected={draftPayment === option} onPress={() => setDraftPayment(option)} />
      ));
    }

    const options = tab === 'category' ? filteredCategories : filteredItems;
    const selected = tab === 'category' ? draftCategory : draftItem;
    const setter = tab === 'category' ? setDraftCategory : setDraftItem;
    return (
      <>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={19} color="#8D93A3" />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={tab === 'category' ? 'Search category' : 'Search item'}
            placeholderTextColor="#9CA3AF"
            allowFontScaling={false}
          />
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          {options.map((option) => (
            <RadioRow key={option} label={option} selected={selected === option} onPress={() => setter(option)} />
          ))}
        </ScrollView>
      </>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.filterSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Filters</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={28} color="#8D93A3" />
              </TouchableOpacity>
            </View>
            <View style={styles.sheetBody}>
              <View style={styles.sheetTabs}>
                <FilterTabButton label="By User" active={tab === 'user'} onPress={() => setTab('user')} />
                <FilterTabButton label="By Category" active={tab === 'category'} onPress={() => setTab('category')} />
                <FilterTabButton label="By Expense Type" active={tab === 'type'} onPress={() => setTab('type')} />
                <FilterTabButton label="By Item" active={tab === 'item'} onPress={() => setTab('item')} />
                <FilterTabButton label="By Payment Type" active={tab === 'payment'} onPress={() => setTab('payment')} />
              </View>
              <View style={styles.optionPane}>{renderOptions()}</View>
            </View>
            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.resetButton} activeOpacity={0.78} onPress={onReset}>
                <Text style={styles.resetText} allowFontScaling={false}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.applyButton} activeOpacity={0.78} onPress={onApply}>
                <Text style={styles.applyText} allowFontScaling={false}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function FilterTabButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.filterTab, active && styles.filterTabActive]} activeOpacity={0.75} onPress={onPress}>
      <Text style={[styles.filterTabText, active && styles.filterTabTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function RadioRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.radioRow} activeOpacity={0.75} onPress={onPress}>
      <Text style={styles.radioLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={28} color={selected ? '#0788D8' : '#7A8291'} />
    </TouchableOpacity>
  );
}

function DatePresetSheet({
  visible,
  current,
  onClose,
  onSelect,
}: {
  visible: boolean;
  current: DatePreset;
  onClose: () => void;
  onSelect: (preset: DatePreset) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.dateSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>Select Date Range</Text>
            {datePresets.map((preset) => (
              <RadioRow key={preset} label={preset} selected={current === preset} onPress={() => onSelect(preset)} />
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

async function loadExpenseReportData(companyId: string) {
  const [expenseRows, categoryRows] = await Promise.all([
    listExpenses(companyId),
    listExpenseCategories(companyId),
  ]);
  return {
    items: expenseRows.map(mapExpenseItem),
    categories: categoryRows.map(mapExpenseCategory),
  };
}

function mapExpenseCategory(row: ExpenseCategoryRow): ExpenseCategoryRecord {
  return {
    id: row.id,
    name: row.name || 'Uncategorized',
    type: 'indirect',
    amount: Number(row.total_amount ?? 0),
    linkedTransactions: Number(row.expense_count ?? 0),
  };
}

function mapExpenseItem(row: ExpenseRow): ExpenseItemRecord {
  return {
    id: row.id,
    name: row.name || 'Expense',
    categoryId: row.category_id || 'uncategorized',
    categoryName: row.category_name || 'Uncategorized',
    amount: Number(row.amount ?? 0),
    date: formatDisplayDate(row.expense_date),
    paymentType: row.payment_method || 'cash',
    notes: row.notes ?? null,
  };
}

function sortExpenseItems(records: ExpenseItemRecord[], sortMode: SortMode) {
  return [...records].sort((a, b) => {
    if (sortMode === 'Amount High') return b.amount - a.amount;
    if (sortMode === 'Amount Low') return a.amount - b.amount;
    if (sortMode === 'Name A-Z') return a.name.localeCompare(b.name);

    const firstDate = parseBusinessDate(a.date)?.getTime() || 0;
    const secondDate = parseBusinessDate(b.date)?.getTime() || 0;
    return sortMode === 'Oldest' ? firstDate - secondDate : secondDate - firstDate;
  });
}

function sortExpenseCategories(records: ExpenseCategoryRecord[], sortMode: SortMode) {
  return [...records].sort((a, b) => {
    if (sortMode === 'Amount High') return b.amount - a.amount;
    if (sortMode === 'Amount Low') return a.amount - b.amount;
    if (sortMode === 'Name A-Z') return a.name.localeCompare(b.name);
    return b.linkedTransactions - a.linkedTransactions;
  });
}

function buildItemGroups(items: ExpenseItemRecord[]): ItemGroup[] {
  const groupMap = new Map<string, ItemGroup>();

  items.forEach((item) => {
    const key = `${item.categoryId}:${item.name.toLowerCase()}`;
    const existing = groupMap.get(key);
    if (existing) {
      existing.amount += item.amount;
      existing.count += 1;
      existing.items.push(item);
      const existingDate = parseBusinessDate(existing.firstDate)?.getTime() || 0;
      const itemDate = parseBusinessDate(item.date)?.getTime() || 0;
      if (itemDate > existingDate) existing.firstDate = item.date;
      return;
    }

    groupMap.set(key, {
      id: key,
      name: item.name,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      amount: item.amount,
      count: 1,
      firstDate: item.date,
      items: [item],
    });
  });

  return Array.from(groupMap.values());
}

function sortItemGroups(records: ItemGroup[], sortMode: SortMode) {
  return [...records].sort((a, b) => {
    if (sortMode === 'Amount High') return b.amount - a.amount;
    if (sortMode === 'Amount Low') return a.amount - b.amount;
    if (sortMode === 'Name A-Z') return a.name.localeCompare(b.name);

    const firstDate = parseBusinessDate(a.firstDate)?.getTime() || 0;
    const secondDate = parseBusinessDate(b.firstDate)?.getTime() || 0;
    return sortMode === 'Oldest' ? firstDate - secondDate : secondDate - firstDate;
  });
}

function buildCategoryAnalytics(items: ExpenseItemRecord[]): ChartRow[] {
  const totals = new Map<string, number>();
  items.forEach((item) => {
    totals.set(item.categoryName, (totals.get(item.categoryName) || 0) + item.amount);
  });

  return Array.from(totals.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
}

function buildPartyAnalytics(items: ExpenseItemRecord[]): ChartRow[] {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const rows: ChartRow[] = total > 0 ? [{ label: 'General Business', value: total }] : [];
  const paymentTotals = new Map<string, number>();

  items.forEach((item) => {
    const payment = displayPayment(item.paymentType);
    paymentTotals.set(payment, (paymentTotals.get(payment) || 0) + item.amount);
  });

  Array.from(paymentTotals.entries()).forEach(([label, value]) => rows.push({ label, value }));
  return rows.sort((a, b) => b.value - a.value).slice(0, 5);
}

function expenseTypeLabel(type?: ExpenseType) {
  return type === 'direct' ? 'Direct Expense' : 'Indirect Expense';
}

function displayPayment(paymentType: string) {
  const value = (paymentType || 'cash').toLowerCase();
  if (value.includes('bank')) return 'Bank';
  if (value.includes('mobile')) return 'Mobile Banking';
  if (value.includes('cheque')) return 'Cheque';
  if (value.includes('card')) return 'Card';
  return 'Cash';
}

function getDateRange(preset: DatePreset) {
  const today = new Date();
  const start = new Date(today);
  const end = new Date(today);

  if (preset === 'Today') return normalizeRange(start, end);
  if (preset === 'This Week') {
    start.setDate(today.getDate() - today.getDay());
    end.setDate(start.getDate() + 6);
    return normalizeRange(start, end);
  }
  if (preset === 'Last Month') {
    start.setMonth(today.getMonth() - 1, 1);
    end.setMonth(today.getMonth(), 0);
    return normalizeRange(start, end);
  }
  if (preset === 'This Year') {
    start.setMonth(0, 1);
    end.setMonth(11, 31);
    return normalizeRange(start, end);
  }

  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
}

function normalizeRange(from: Date, to: Date) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0);
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999);
  return { from: start, to: end };
}

function formatDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function formatDisplayDate(value?: string | null) {
  if (!value) return formatDate(new Date());
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatDate(parsed);
}

function parseBusinessDate(value: string) {
  if (value.includes('/')) {
    const [rawDay, rawMonth, rawYear] = value.split('/');
    const day = Number(rawDay);
    const month = Number(rawMonth) - 1;
    const yearNumber = Number(rawYear);
    if (!day || month < 0 || !yearNumber) return null;
    const year = yearNumber < 100 ? 2000 + yearNumber : yearNumber;
    return new Date(year, month, day, 12, 0, 0, 0);
  }

  const monthMap: Record<string, number> = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };
  const parts = value.replace(/,/g, '').trim().split(/\s+/);
  const day = Number(parts[0]);
  const month = monthMap[(parts[1] || '').slice(0, 3).toLowerCase()];
  const rawYear = Number(parts[2]);
  if (!day || month === undefined || !rawYear) return null;
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  return new Date(year, month, day, 12, 0, 0, 0);
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 70,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900', marginLeft: 6 },
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  xlsButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  exportDot: { position: 'absolute', top: -4, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: '#F01842' },
  hubBody: { flex: 1, backgroundColor: '#DFF1FF', padding: 16, gap: 14 },
  menuCard: {
    minHeight: 98,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  menuIconBox: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  menuCardText: { flex: 1, minWidth: 0 },
  menuCardTitle: { color: '#273342', fontSize: 17, fontWeight: '900' },
  menuCardSub: { color: '#7A8290', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 6 },
  dateRow: {
    height: 52,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE2E8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  datePreset: { width: 190, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  dateText: { color: '#5A6170', fontSize: 13, fontWeight: '900' },
  dateDivider: { width: 1, height: 31, backgroundColor: '#DDE2E8', marginRight: 20 },
  dateRange: { flex: 1, color: '#384253', fontSize: 13, fontWeight: '800', marginLeft: 16 },
  filterArea: { backgroundColor: COLORS.white, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 16 },
  filterTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterTitle: { color: '#273342', fontSize: 17, fontWeight: '900' },
  filterButton: {
    height: 42,
    minWidth: 128,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E0E5EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  filterButtonText: { color: '#7D8492', fontSize: 14, fontWeight: '900' },
  chipRow: { gap: 14, paddingTop: 18 },
  chip: { maxWidth: 280, height: 38, borderRadius: 19, backgroundColor: '#F2F3F5', paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  searchSortWrap: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#F0F3F6',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reportSearchBox: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F8FBFE',
    borderWidth: 1,
    borderColor: '#E3EAF1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  reportSearchInput: {
    flex: 1,
    color: '#273342',
    fontSize: 13,
    fontWeight: '800',
    paddingHorizontal: 8,
  },
  sortButton: {
    height: 48,
    maxWidth: 126,
    borderRadius: 10,
    backgroundColor: '#EDF7FF',
    borderWidth: 1,
    borderColor: '#D7ECFA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  sortText: { flexShrink: 1, color: '#087EA3', fontSize: 12, fontWeight: '900' },
  screenBlue: { flex: 1, backgroundColor: '#DFF1FF' },
  content: { padding: 16, paddingBottom: 28 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 16 },
  summaryCard: {
    width: '47.8%',
    minHeight: 104,
    borderRadius: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 16,
    justifyContent: 'space-between',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  summaryLabel: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  summaryValue: { color: '#2D3340', fontSize: 16, fontWeight: '900' },
  dangerValue: { color: '#E35D7A' },
  reportCard: {
    minHeight: 156,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  reportCardSmall: {
    minHeight: 132,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  reportTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  partyName: { flex: 1, color: '#273342', fontSize: 17, fontWeight: '900' },
  cardAmountDanger: { color: '#E35D7A', fontSize: 16, fontWeight: '900' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 },
  itemNameText: { flex: 1, color: '#515867', fontSize: 14, fontWeight: '900' },
  typeBadge: { height: 30, borderRadius: 15, backgroundColor: '#FFF3DB', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  typeBadgeText: { color: '#C9891A', fontSize: 11, fontWeight: '900' },
  metricRowCompact: { flexDirection: 'row', gap: 24, marginTop: 20 },
  metric: { flex: 1, minWidth: 0 },
  metricLabel: { color: '#8B91A0', fontSize: 13, fontWeight: '900' },
  metricValue: { color: '#727887', fontSize: 13, fontWeight: '900', marginTop: 9 },
  emptyCard: { minHeight: 220, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.white, marginTop: 16 },
  emptyText: { color: '#8B93A0', fontSize: 14, fontWeight: '900', marginTop: 12 },
  loadMoreButton: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EAF6FF',
    borderWidth: 1,
    borderColor: '#CBE8FB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  loadMoreText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  chartCard: {
    borderRadius: 12,
    backgroundColor: COLORS.white,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  chartHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  chartTitle: { flex: 1, color: '#273342', fontSize: 16, fontWeight: '900' },
  chartTotal: { color: '#11B886', fontSize: 14, fontWeight: '900' },
  chartRow: { marginTop: 10 },
  chartTextRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 7 },
  chartLabel: { flex: 1, color: '#596273', fontSize: 13, fontWeight: '900' },
  chartValue: { color: '#273342', fontSize: 12, fontWeight: '900' },
  chartTrack: { height: 8, borderRadius: 4, backgroundColor: '#EEF2F6', overflow: 'hidden' },
  chartFill: { height: 8, borderRadius: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  detailSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '78%', overflow: 'hidden' },
  detailBody: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 20 },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 42, borderBottomWidth: 1, borderBottomColor: '#EEF1F4' },
  detailLabel: { flex: 1, color: '#858B99', fontSize: 13, fontWeight: '900' },
  detailValue: { flex: 1.3, color: '#273342', fontSize: 13, fontWeight: '900', textAlign: 'right' },
  detailDanger: { color: '#E35D7A' },
  openDetailsButton: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#087EA3',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  openDetailsText: { color: COLORS.white, fontSize: 14, fontWeight: '900' },
  transactionList: { paddingHorizontal: 18, paddingBottom: 18 },
  transactionRow: {
    minHeight: 72,
    borderRadius: 10,
    backgroundColor: '#F8FBFE',
    borderWidth: 1,
    borderColor: '#E5EBF1',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  transactionMain: { flex: 1, minWidth: 0 },
  transactionTitle: { color: '#273342', fontSize: 14, fontWeight: '900' },
  transactionMeta: { color: '#8B91A0', fontSize: 12, fontWeight: '800', marginTop: 5 },
  transactionAmount: { color: '#E35D7A', fontSize: 14, fontWeight: '900' },
  filterSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, minHeight: 590, overflow: 'hidden' },
  sheetHeader: { height: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#E9EDF2' },
  sheetTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900' },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { height: 364, flexDirection: 'row' },
  sheetTabs: { width: 160, backgroundColor: '#F2F3F7' },
  filterTab: { minHeight: 67, paddingHorizontal: 20, justifyContent: 'center' },
  filterTabActive: { backgroundColor: COLORS.white },
  filterTabText: { color: '#858B99', fontSize: 14, fontWeight: '900', lineHeight: 20 },
  filterTabTextActive: { color: '#273342' },
  optionPane: { flex: 1, backgroundColor: COLORS.white, paddingHorizontal: 22, paddingTop: 18 },
  radioRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  radioLabel: { flex: 1, color: '#4D5361', fontSize: 15, fontWeight: '900' },
  searchBox: {
    height: 46,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E4E9EF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  searchInput: { flex: 1, color: '#273342', fontSize: 13, fontWeight: '800', paddingHorizontal: 8 },
  sheetActions: { height: 118, flexDirection: 'row', alignItems: 'center', gap: 28, paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: '#E9EDF2' },
  resetButton: { flex: 1, height: 58, borderRadius: 29, backgroundColor: '#F0F1F6', alignItems: 'center', justifyContent: 'center' },
  applyButton: { flex: 1, height: 58, borderRadius: 29, backgroundColor: '#EF1744', alignItems: 'center', justifyContent: 'center' },
  resetText: { color: '#858B99', fontSize: 15, fontWeight: '900' },
  applyText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  dateSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18 },
});
