import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { listRecentTransactions, RecentTransactionRow } from '../../services/ReportService';
import { exportAndPrintReport } from '../../services/ActionService';

type TransactionKind = 'payment_in' | 'payment_out' | 'sale' | 'purchase' | 'sale_order' | 'purchase_order' | 'credit_note' | 'debit_note' | 'expense';
type TransactionValueKey = 'unused' | 'balance';
type TransactionFilterKey = TransactionKind;
type DashboardFilter = 'all' | 'sale' | 'youll_give' | 'purchase' | 'expense';

type TransactionItem = {
  id: string;
  name: string;
  date: string;
  serial: string;
  type: TransactionKind;
  total: string;
  secondLabelKey: TransactionValueKey;
  secondAmount: string;
};

const filterOptions: TransactionFilterKey[] = [
  'sale',
  'sale_order',
  'credit_note',
  'payment_in',
  'purchase',
  'purchase_order',
  'debit_note',
  'payment_out',
  'expense',
];

const filterFallbackLabels: Record<TransactionFilterKey, string> = {
  sale: 'Sale',
  sale_order: 'Sale Order',
  credit_note: 'Credit Note',
  payment_in: 'Payment-In',
  purchase: 'Purchase',
  purchase_order: 'Purchase Order',
  debit_note: 'Debit Note',
  payment_out: 'Payment-Out',
  expense: 'Expense',
};

const getBadgeColors = (type: TransactionKind) => {
  if (type === 'purchase') {
    return { backgroundColor: '#FDECEA', color: '#B75B52' };
  }
  if (type === 'expense') {
    return { backgroundColor: '#F2E9FF', color: '#8B5CC8' };
  }

  return { backgroundColor: '#D7FAEF', color: '#13A77C' };
};

export default function TransactionsScreen({ dashboardFilter = 'all' }: { dashboardFilter?: DashboardFilter }) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [filterVisible, setFilterVisible] = useState(false);
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const selectedFilterSet = useMemo(() => new Set(selectedFilters), [selectedFilters]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listRecentTransactions(companyId)
        .then((rows) => {
          if (!active) return;
          setTransactions(rows.map(mapTransactionRow));
        })
        .catch((error) => {
          console.warn('Failed to load transactions', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const dashboardFilteredTransactions = useMemo(() => {
    if (dashboardFilter === 'sale') {
      return transactions.filter((transaction) => transaction.type === 'sale');
    }
    if (dashboardFilter === 'purchase') {
      return transactions.filter((transaction) => transaction.type === 'purchase');
    }
    if (dashboardFilter === 'expense') {
      return transactions.filter((transaction) => transaction.type === 'expense');
    }

    if (dashboardFilter === 'youll_give') {
      return transactions.filter((transaction) => transaction.type === 'purchase' || transaction.type === 'payment_out');
    }

    return transactions;
  }, [dashboardFilter, transactions]);

  const visibleTransactions = useMemo(() => {
    return dashboardFilteredTransactions.filter((transaction) => {
      const term = search.trim().toLowerCase();
      const matchesSearch = !term
        || transaction.name.toLowerCase().includes(term)
        || transaction.serial.toLowerCase().includes(term)
        || transaction.type.toLowerCase().includes(term);
      const matchesFilter = !selectedFilters.length || selectedFilterSet.has(transaction.type);
      return matchesSearch && matchesFilter;
    });
  }, [dashboardFilteredTransactions, search, selectedFilterSet, selectedFilters.length]);

  const toggleFilter = (option: string) => {
    setSelectedFilters((current) =>
      current.includes(option) ? current.filter((item) => item !== option) : [...current, option],
    );
  };

  const renderHeader = () => (
    <View style={styles.searchRow}>
      <View style={styles.searchTextWrap}>
        <Ionicons name="search-outline" size={27} color="#087CC1" />
        <TextInput
          style={styles.searchText}
          value={search}
          onChangeText={setSearch}
          placeholder={t('transactions.search')}
          placeholderTextColor="#9D9DA8"
          allowFontScaling={false}
        />
      </View>

      <TouchableOpacity style={styles.filterButton} activeOpacity={0.75} onPress={() => setFilterVisible(true)}>
        <MaterialCommunityIcons name="filter-variant" size={24} color="#6F7480" />
      </TouchableOpacity>
    </View>
  );

  const renderItem = ({ item }: { item: TransactionItem }) => {
    const badgeColors = getBadgeColors(item.type);

    return (
      <View style={styles.transactionRow}>
        <View style={styles.transactionTop}>
          <View style={styles.partyBlock}>
            <Text style={styles.partyName}>{item.name}</Text>
            <View style={[styles.badge, { backgroundColor: badgeColors.backgroundColor }]}>
              <Text style={[styles.badgeText, { color: badgeColors.color }]}>
                {t(`transactions.types.${item.type}`)}
              </Text>
            </View>
          </View>

          <View style={styles.dateBlock}>
            <Text style={styles.dateText}>{item.date}</Text>
            <Text style={styles.serialText}>{item.serial}</Text>
          </View>
        </View>

        <View style={styles.transactionBottom}>
          <View style={styles.amountBlock}>
            <Text style={styles.amountLabel}>{t('transactions.total')}</Text>
            <Text style={styles.amountText} numberOfLines={1}>
              {item.total}
            </Text>
          </View>

          <View style={styles.amountBlock}>
            <Text style={styles.amountLabel}>{t(`transactions.${item.secondLabelKey}`)}</Text>
            <Text style={styles.amountText} numberOfLines={1}>
              {item.secondAmount}
            </Text>
          </View>

          <View style={styles.rowActions}>
            <TouchableOpacity onPress={() => printTransaction(item)}>
              <Ionicons name="print" size={21} color="#A8AAB7" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => shareTransaction(item)}>
              <Ionicons name="arrow-redo" size={25} color="#A8AAB7" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Alert.alert(item.serial, `${item.name}\n${item.total}`)}>
              <Ionicons name="ellipsis-vertical" size={21} color="#B7B8C1" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={visibleTransactions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="receipt-outline" size={34} color="#9AA1AD" />
            <Text style={styles.emptyText} allowFontScaling={false}>{t('transactions.search')}</Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
      />

      <Modal visible={filterVisible} transparent animationType="fade" onRequestClose={() => setFilterVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setFilterVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.filterSheet}>
              <View style={styles.filterHeader}>
                <Text style={styles.filterTitle}>{t('transactions.filter_title')}</Text>
                <TouchableOpacity style={styles.closeButton} onPress={() => setFilterVisible(false)}>
                  <Ionicons name="close" size={25} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {filterOptions.map((option) => {
                  const selected = selectedFilterSet.has(option);
                  const label = t(`transactions.filters.${option}`, {
                    defaultValue: t(`transactions.types.${option}`, { defaultValue: filterFallbackLabels[option] }),
                  });

                  return (
                    <Pressable key={option} style={styles.filterOption} onPress={() => toggleFilter(option)}>
                      <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                        {selected ? <Ionicons name="checkmark" size={15} color={COLORS.white} /> : null}
                      </View>
                      <Text style={styles.optionText}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.clearButton} activeOpacity={0.8} onPress={() => setSelectedFilters([])}>
                  <Text style={styles.clearText}>{t('common.clear')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.applyButton} activeOpacity={0.85} onPress={() => setFilterVisible(false)}>
                  <Text style={styles.applyText}>{t('common.apply')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const mapTransactionRow = (row: RecentTransactionRow): TransactionItem => {
  const type = mapTransactionType(row);
  return {
    id: `${row.kind}-${row.id}`,
    name: row.party_name || row.title || 'Cash',
    date: formatDate(row.date),
    serial: row.title,
    type,
    total: money(Number(row.amount ?? 0)),
    secondLabelKey: row.kind === 'payment' ? 'unused' : 'balance',
    secondAmount: row.kind === 'payment' ? money(Number(row.amount ?? 0)) : money(0),
  };
};

const mapTransactionType = (row: RecentTransactionRow): TransactionKind => {
  if (row.kind === 'payment') return row.direction === 'out' ? 'payment_out' : 'payment_in';
  if (row.type === 'sale_return') return 'credit_note';
  if (row.type === 'purchase_return') return 'debit_note';
  if (row.type === 'sale_order') return 'sale_order';
  if (row.type === 'purchase_order') return 'purchase_order';
  if (row.type === 'purchase') return 'purchase';
  if (row.type === 'expense') return 'expense';
  return 'sale';
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

const shareTransaction = async (item: TransactionItem) => {
  await Share.share({ message: `${item.serial}\n${item.name}\n${item.total}` });
};

const printTransaction = async (item: TransactionItem) => {
  const module = item.type === 'purchase' ? 'purchase_reports' : item.type === 'expense' ? 'cashflow_reports' : 'sales_reports';
  await exportAndPrintReport(module);
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  listContent: {
    paddingBottom: 100,
  },
  searchRow: {
    height: 66,
    paddingHorizontal: 18,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#ECECF0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchTextWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchText: {
    marginLeft: 9,
    color: '#9D9DA8',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0,
    flexShrink: 1,
    flex: 1,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F4F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  transactionRow: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F2',
  },
  transactionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  partyBlock: {
    flex: 1,
    paddingRight: 12,
  },
  partyName: {
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '700',
  },
  dateBlock: {
    alignItems: 'flex-end',
  },
  dateText: {
    color: '#8E8E99',
    fontSize: 13,
  },
  serialText: {
    color: '#8E8E99',
    fontSize: 13,
    marginTop: 5,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 4,
    marginTop: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0,
  },
  transactionBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 18,
  },
  amountBlock: {
    width: '31%',
    paddingRight: 8,
  },
  amountLabel: {
    color: '#898996',
    fontSize: 13,
    marginBottom: 6,
  },
  amountText: {
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '600',
  },
  rowActions: {
    flex: 1,
    minWidth: 94,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 14,
    paddingBottom: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterTitle: {
    color: COLORS.textDark,
    fontSize: 22,
    fontWeight: '700',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionList: {
    marginTop: 18,
  },
  filterOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2.5,
    borderColor: '#98A0AA',
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: COLORS.secondary,
    borderColor: COLORS.secondary,
  },
  optionText: {
    marginLeft: 24,
    color: '#343540',
    fontSize: 19,
    fontWeight: '500',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 20,
  },
  clearButton: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F3F4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: '#B3B4BD',
    fontSize: 16,
    fontWeight: '700',
  },
  applyButton: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#EF1744',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  emptyState: {
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: {
    color: '#7A8290',
    fontSize: 14,
    fontWeight: '800',
  },
});
