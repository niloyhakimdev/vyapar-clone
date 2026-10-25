import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  RefreshControl,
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
import { exportAndShareReport } from '../../services/ActionService';
import { DocumentRow, listDocuments } from '../../services/DocumentService';
import { useAuthStore } from '../../store/useAuthStore';

type FilterTab = 'user' | 'type' | 'party';
type TxnFilter = 'Sale' | 'Credit Note' | 'Sale & Cr. Note';

const datePresets = [
  'Today',
  'Yesterday',
  'This Week',
  'This Month',
  'Last Month',
  'This Quarter',
  'This Year',
  'Custom Range',
];

const txnFilters: TxnFilter[] = ['Sale', 'Credit Note', 'Sale & Cr. Note'];

export default function SalesReportScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [sales, setSales] = useState<DocumentRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [datePreset, setDatePreset] = useState('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>('user');
  const [userFilter, setUserFilter] = useState('All Users');
  const [txnFilter, setTxnFilter] = useState<TxnFilter>('Sale & Cr. Note');
  const [partyFilter, setPartyFilter] = useState('All parties');
  const [draftUser, setDraftUser] = useState(userFilter);
  const [draftTxn, setDraftTxn] = useState<TxnFilter>(txnFilter);
  const [draftParty, setDraftParty] = useState(partyFilter);
  const [partyQuery, setPartyQuery] = useState('');

  // Custom date state
  const [customFrom, setCustomFrom] = useState(new Date());
  const [customTo, setCustomTo] = useState(new Date());

  const loadData = useCallback(() => {
    if (!companyId) return;
    listDocuments(companyId, ['sale', 'sale_return'])
      .then(setSales)
      .catch(() => setSales([]));
  }, [companyId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const onRefresh = useCallback(async () => {
    if (!companyId) return;
    setRefreshing(true);
    await listDocuments(companyId, ['sale', 'sale_return'])
      .then(setSales)
      .catch(() => setSales([]));
    setRefreshing(false);
  }, [companyId]);

  const dateRange = useMemo(() => {
    if (datePreset === 'Custom Range') {
      return normalizeRange(customFrom, customTo);
    }
    return getDateRange(datePreset);
  }, [datePreset, customFrom, customTo]);

  const parties = useMemo(() => {
    const names = Array.from(new Set(sales.map((sale) => sale.party_name || 'Cash Sale')));
    return ['All parties', ...names];
  }, [sales]);

  const partyOptions = useMemo(() => {
    const query = partyQuery.trim().toLowerCase();
    if (!query) return parties;
    return parties.filter((party) => party.toLowerCase().includes(query));
  }, [parties, partyQuery]);

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const date = new Date(sale.invoice_date);
      const typeMatches =
        txnFilter === 'Sale & Cr. Note' ||
        (txnFilter === 'Sale' && sale.type === 'sale') ||
        (txnFilter === 'Credit Note' && sale.type === 'sale_return');
      const partyMatches = partyFilter === 'All parties' || (sale.party_name || 'Cash Sale') === partyFilter;
      const dateMatches = Number.isNaN(date.getTime()) || (date >= dateRange.from && date <= dateRange.to);
      return typeMatches && partyMatches && dateMatches;
    });
  }, [dateRange, partyFilter, sales, txnFilter]);

  const totalSale = useMemo(() => filteredSales.reduce((sum, sale) => sum + sale.total, 0), [filteredSales]);
  const balanceDue = useMemo(() => filteredSales.reduce((sum, sale) => sum + sale.balance_due, 0), [filteredSales]);

  const openFilters = () => {
    setDraftUser(userFilter);
    setDraftTxn(txnFilter);
    setDraftParty(partyFilter);
    setPartyQuery('');
    setFilterTab('user');
    setFilterVisible(true);
  };

  const applyFilters = () => {
    setUserFilter(draftUser);
    setTxnFilter(draftTxn);
    setPartyFilter(draftParty);
    setFilterVisible(false);
  };

  const resetFilters = () => {
    setDraftUser('All Users');
    setDraftTxn('Sale & Cr. Note');
    setDraftParty('All parties');
    setPartyQuery('');
  };

  const exportReport = async (type: 'PDF' | 'XLS') => {
    try {
      await exportAndShareReport('sales_reports', type === 'PDF' ? 'pdf' : 'excel', {
        startDate: dateRange.from.toISOString(),
        endDate: dateRange.to.toISOString(),
      });
    } catch (err: any) {
      Alert.alert('Export Error', err?.message || 'Could not export sale report.');
    }
  };

  const handleOpenCalendar = () => {
    setCalendarModalVisible(true);
  };

  const handleApplyCalendarRange = (from: Date, to: Date) => {
    setCustomFrom(from);
    setCustomTo(to);
    setDatePreset('Custom Range');
    setCalendarModalVisible(false);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* 1. Header Bar */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>Sale Report</Text>
        
        {/* PDF Export Button */}
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.8} onPress={() => exportReport('PDF')}>
          <Text style={styles.exportText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        
        {/* XLS Export Button */}
        <TouchableOpacity style={styles.xlsButton} activeOpacity={0.8} onPress={() => exportReport('XLS')}>
          <Text style={styles.exportText} allowFontScaling={false}>xls</Text>
          <View style={styles.exportDot} />
        </TouchableOpacity>
      </View>

      {/* 2. Date Range Filter Row */}
      <View style={styles.dateRow}>
        <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={() => setDateSheetVisible(true)}>
          <Text style={styles.datePresetText} numberOfLines={1} allowFontScaling={false}>{datePreset}</Text>
          <Ionicons name="chevron-down" size={18} color="#0284C7" />
        </TouchableOpacity>
        <View style={styles.dateDivider} />
        <TouchableOpacity style={styles.dateDisplay} activeOpacity={0.75} onPress={handleOpenCalendar}>
          <Ionicons name="calendar-outline" size={20} color="#0284C7" style={styles.calendarIcon} />
          <Text style={styles.dateRangeText} numberOfLines={1} allowFontScaling={false}>
            {formatDate(dateRange.from)} TO {formatDate(dateRange.to)}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 3. Filters Applied Section */}
      <View style={styles.filterArea}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle} allowFontScaling={false}>Filters Applied:</Text>
          <TouchableOpacity style={styles.filterButton} activeOpacity={0.75} onPress={openFilters}>
            <Ionicons name="filter-outline" size={17} color="#0284C7" />
            <Text style={styles.filterButtonText} allowFontScaling={false}>Filters</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label={`URP User - ${userFilter}`} />
          <FilterChip label={`Txns Type - ${txnFilter}`} />
          {partyFilter !== 'All parties' ? <FilterChip label={`Party - ${partyFilter}`} /> : null}
        </ScrollView>
      </View>

      {/* 4. Content Area (Soft Light Blue Background) */}
      <ScrollView
        style={styles.screenBlue}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#087EA3']} />}
      >
        {/* KPI Summary Cards */}
        <View style={styles.summaryRow}>
          <SummaryCard label="No of Txns" value={String(filteredSales.length)} />
          <SummaryCard label="Total Sale" value={money(totalSale)} />
          <SummaryCard label="Balance Due" value={money(balanceDue)} green />
        </View>

        {/* Transactions List */}
        {filteredSales.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle} allowFontScaling={false}>No sales found</Text>
            <Text style={styles.emptySub} allowFontScaling={false}>No sales match the selected filters or date range.</Text>
          </View>
        ) : (
          filteredSales.map((sale) => (
            <TouchableOpacity
              key={sale.id}
              style={styles.reportCard}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('SaleDetails', { saleId: sale.id })}
            >
              {/* Top Row: Party Name on Left, Sale No & Date on Right */}
              <View style={styles.reportTop}>
                <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>
                  {sale.party_name || 'Cash Sale'}
                </Text>
                <View style={styles.reportMeta}>
                  <Text style={styles.saleNo} allowFontScaling={false}>
                    {sale.type === 'sale_return' ? 'CREDIT NOTE' : 'SALE'} {sale.invoice_no}
                  </Text>
                  <Text style={styles.saleDate} allowFontScaling={false}>
                    {formatShortDate(sale.invoice_date)}
                  </Text>
                </View>
              </View>

              {/* Bottom Row: Amount on Left, Balance on Right */}
              <View style={styles.metricRow}>
                <View style={styles.metricLeft}>
                  <Text style={styles.metricLabel} allowFontScaling={false}>Amount</Text>
                  <Text style={styles.metricValue} allowFontScaling={false}>{money(sale.total)}</Text>
                </View>
                <View style={styles.metricRight}>
                  <Text style={styles.metricLabel} allowFontScaling={false}>Balance</Text>
                  <Text style={styles.metricValue} allowFontScaling={false}>{money(sale.balance_due)}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Date Presets Modal */}
      <DatePresetSheet
        visible={dateSheetVisible}
        current={datePreset}
        onClose={() => setDateSheetVisible(false)}
        onSelect={(preset) => {
          setDateSheetVisible(false);
          if (preset === 'Custom Range') {
            handleOpenCalendar();
          } else {
            setDatePreset(preset);
          }
        }}
      />

      {/* Real Interactive Calendar Range Modal */}
      <CalendarRangeModal
        visible={calendarModalVisible}
        initialFrom={dateRange.from}
        initialTo={dateRange.to}
        onClose={() => setCalendarModalVisible(false)}
        onApply={handleApplyCalendarRange}
      />

      {/* Filter Modal */}
      <Modal visible={filterVisible} transparent animationType="fade" onRequestClose={() => setFilterVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setFilterVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.filterSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>Filters</Text>
                <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={() => setFilterVisible(false)}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View style={styles.sheetBody}>
                <View style={styles.sheetTabs}>
                  <FilterTabButton label="By User" active={filterTab === 'user'} onPress={() => setFilterTab('user')} />
                  <FilterTabButton label="By Txns Type" active={filterTab === 'type'} onPress={() => setFilterTab('type')} />
                  <FilterTabButton label="By Party" active={filterTab === 'party'} onPress={() => setFilterTab('party')} />
                </View>

                <View style={styles.optionPane}>
                  {filterTab === 'user' ? (
                    ['All Users', 'Admin'].map((option) => (
                      <RadioRow key={option} label={option} selected={draftUser === option} onPress={() => setDraftUser(option)} />
                    ))
                  ) : null}

                  {filterTab === 'type' ? (
                    txnFilters.map((option) => (
                      <RadioRow key={option} label={option} selected={draftTxn === option} onPress={() => setDraftTxn(option)} />
                    ))
                  ) : null}

                  {filterTab === 'party' ? (
                    <>
                      <View style={styles.searchBox}>
                        <Ionicons name="search-outline" size={18} color="#94A3B8" />
                        <TextInput
                          style={styles.searchInput}
                          value={partyQuery}
                          onChangeText={setPartyQuery}
                          placeholder="Search party"
                          placeholderTextColor="#94A3B8"
                          allowFontScaling={false}
                        />
                      </View>
                      <ScrollView showsVerticalScrollIndicator={false}>
                        {partyOptions.map((option) => (
                          <RadioRow key={option} label={option} selected={draftParty === option} onPress={() => setDraftParty(option)} />
                        ))}
                      </ScrollView>
                    </>
                  ) : null}
                </View>
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity style={styles.resetButton} activeOpacity={0.8} onPress={resetFilters}>
                  <Text style={styles.resetText} allowFontScaling={false}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.applyButton} activeOpacity={0.8} onPress={applyFilters}>
                  <Text style={styles.applyText} allowFontScaling={false}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

function FilterChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function SummaryCard({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, green && styles.greenValue]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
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
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={24} color={selected ? '#0284C7' : '#94A3B8'} />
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
  current: string;
  onClose: () => void;
  onSelect: (preset: string) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.dateSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Select Date Range</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 380, paddingHorizontal: 16 }}>
              {datePresets.map((preset) => (
                <RadioRow key={preset} label={preset} selected={current === preset} onPress={() => onSelect(preset)} />
              ))}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

interface CalendarRangeModalProps {
  visible: boolean;
  initialFrom: Date;
  initialTo: Date;
  onClose: () => void;
  onApply: (from: Date, to: Date) => void;
}

function CalendarRangeModal({
  visible,
  initialFrom,
  initialTo,
  onClose,
  onApply,
}: CalendarRangeModalProps) {
  const [draftFrom, setDraftFrom] = useState(initialFrom);
  const [draftTo, setDraftTo] = useState(initialTo);
  const [activeField, setActiveField] = useState<'from' | 'to'>('from');
  const [displayYear, setDisplayYear] = useState(initialFrom.getFullYear());
  const [displayMonth, setDisplayMonth] = useState(initialFrom.getMonth());

  useEffect(() => {
    if (visible) {
      setDraftFrom(initialFrom);
      setDraftTo(initialTo);
      setActiveField('from');
      setDisplayYear(initialFrom.getFullYear());
      setDisplayMonth(initialFrom.getMonth());
    }
  }, [visible, initialFrom, initialTo]);

  const handlePrevMonth = () => {
    if (displayMonth === 0) {
      setDisplayMonth(11);
      setDisplayYear((y) => y - 1);
    } else {
      setDisplayMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (displayMonth === 11) {
      setDisplayMonth(0);
      setDisplayYear((y) => y + 1);
    } else {
      setDisplayMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const selected = new Date(displayYear, displayMonth, day);
    if (activeField === 'from') {
      setDraftFrom(selected);
      if (selected > draftTo) {
        setDraftTo(selected);
      }
      setActiveField('to');
    } else {
      if (selected < draftFrom) {
        setDraftFrom(selected);
        setActiveField('to');
      } else {
        setDraftTo(selected);
      }
    }
  };

  const handleQuickPreset = (preset: 'Today' | 'Yesterday' | 'This Week' | 'This Month' | 'Last Month') => {
    const range = getDateRange(preset);
    setDraftFrom(range.from);
    setDraftTo(range.to);
    setDisplayYear(range.from.getFullYear());
    setDisplayMonth(range.from.getMonth());
  };

  const daysInMonth = new Date(displayYear, displayMonth + 1, 0).getDate();
  const firstDayIndex = new Date(displayYear, displayMonth, 1).getDay();
  const totalSlots = Math.ceil((firstDayIndex + daysInMonth) / 7) * 7;

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const weekDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  const daysCount = Math.max(1, Math.round((draftTo.getTime() - draftFrom.getTime()) / (1000 * 60 * 60 * 24)) + 1);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.calendarModalSheet}>
            {/* Header */}
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Select Custom Date Range</Text>
              <TouchableOpacity style={styles.closeButton} activeOpacity={0.75} onPress={onClose}>
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Quick Presets Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.calendarQuickBar}>
              {(['Today', 'Yesterday', 'This Week', 'This Month', 'Last Month'] as const).map((p) => (
                <TouchableOpacity
                  key={p}
                  style={styles.calendarQuickChip}
                  activeOpacity={0.75}
                  onPress={() => handleQuickPreset(p)}
                >
                  <Text style={styles.calendarQuickChipText} allowFontScaling={false}>{p}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* From - To Selector Tabs */}
            <View style={styles.calendarRangeRow}>
              <TouchableOpacity
                style={[styles.rangeTab, activeField === 'from' && styles.rangeTabActive]}
                activeOpacity={0.8}
                onPress={() => setActiveField('from')}
              >
                <Text style={styles.rangeTabLabel} allowFontScaling={false}>START DATE</Text>
                <Text style={[styles.rangeTabDate, activeField === 'from' && styles.rangeTabDateActive]} allowFontScaling={false}>
                  {formatDate(draftFrom)}
                </Text>
              </TouchableOpacity>

              <Ionicons name="arrow-forward" size={18} color="#94A3B8" style={{ marginHorizontal: 8 }} />

              <TouchableOpacity
                style={[styles.rangeTab, activeField === 'to' && styles.rangeTabActive]}
                activeOpacity={0.8}
                onPress={() => setActiveField('to')}
              >
                <Text style={styles.rangeTabLabel} allowFontScaling={false}>END DATE</Text>
                <Text style={[styles.rangeTabDate, activeField === 'to' && styles.rangeTabDateActive]} allowFontScaling={false}>
                  {formatDate(draftTo)}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Month Navigation */}
            <View style={styles.monthNavRow}>
              <TouchableOpacity style={styles.monthNavButton} activeOpacity={0.75} onPress={handlePrevMonth}>
                <Ionicons name="chevron-back" size={22} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.monthYearTitle} allowFontScaling={false}>
                {monthNames[displayMonth]} {displayYear}
              </Text>
              <TouchableOpacity style={styles.monthNavButton} activeOpacity={0.75} onPress={handleNextMonth}>
                <Ionicons name="chevron-forward" size={22} color="#0F172A" />
              </TouchableOpacity>
            </View>

            {/* Weekdays Row */}
            <View style={styles.weekDaysRow}>
              {weekDays.map((wd) => (
                <Text key={wd} style={styles.weekDayText} allowFontScaling={false}>
                  {wd}
                </Text>
              ))}
            </View>

            {/* Calendar Days Grid */}
            <View style={styles.daysGrid}>
              {Array.from({ length: totalSlots }).map((_, index) => {
                if (index < firstDayIndex || index >= firstDayIndex + daysInMonth) {
                  return <View key={`empty-${index}`} style={styles.calendarDaySlot} />;
                }

                const dayNum = index - firstDayIndex + 1;
                const cellDate = new Date(displayYear, displayMonth, dayNum);
                const isStart = isSameDate(cellDate, draftFrom);
                const isEnd = isSameDate(cellDate, draftTo);

                const dFrom = new Date(draftFrom.getFullYear(), draftFrom.getMonth(), draftFrom.getDate()).getTime();
                const dTo = new Date(draftTo.getFullYear(), draftTo.getMonth(), draftTo.getDate()).getTime();
                const dCur = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate()).getTime();
                const isInRange = dCur > dFrom && dCur < dTo;
                const isToday = isSameDate(cellDate, new Date());

                return (
                  <TouchableOpacity
                    key={`day-${dayNum}`}
                    style={styles.calendarDaySlot}
                    activeOpacity={0.7}
                    onPress={() => handleSelectDay(dayNum)}
                  >
                    {/* Range connector bands */}
                    {isInRange && !isStart && !isEnd && <View style={styles.rangeBandFull} />}
                    {isStart && !isEnd && dFrom < dTo && <View style={styles.rangeBandRight} />}
                    {isEnd && !isStart && dFrom < dTo && <View style={styles.rangeBandLeft} />}

                    {/* Day circle */}
                    <View
                      style={[
                        styles.dayCircle,
                        (isStart || isEnd) && styles.dayCircleSelected,
                        isToday && !isStart && !isEnd && styles.dayCircleToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          (isStart || isEnd) && styles.dayTextSelected,
                          isInRange && !isStart && !isEnd && styles.dayTextInRange,
                          isToday && !isStart && !isEnd && styles.dayTextToday,
                        ]}
                        allowFontScaling={false}
                      >
                        {dayNum}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Days Selected Badge & Actions */}
            <View style={styles.calendarFooterRow}>
              <View style={styles.daysBadge}>
                <Ionicons name="calendar" size={14} color="#0284C7" style={{ marginRight: 5 }} />
                <Text style={styles.daysBadgeText} allowFontScaling={false}>
                  {daysCount} {daysCount === 1 ? 'day' : 'days'}
                </Text>
              </View>
              <View style={styles.calendarActionButtons}>
                <TouchableOpacity style={styles.calCancelButton} activeOpacity={0.8} onPress={onClose}>
                  <Text style={styles.calCancelText} allowFontScaling={false}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.calApplyButton}
                  activeOpacity={0.8}
                  onPress={() => onApply(draftFrom, draftTo)}
                >
                  <Text style={styles.calApplyText} allowFontScaling={false}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function isSameDate(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function money(amount: number) {
  return `৳ ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getDateRange(preset: string) {
  const today = new Date();
  const start = new Date(today);
  const end = new Date(today);

  if (preset === 'Today') {
    return normalizeRange(start, end);
  }
  if (preset === 'Yesterday') {
    start.setDate(today.getDate() - 1);
    end.setDate(today.getDate() - 1);
    return normalizeRange(start, end);
  }
  if (preset === 'This Week') {
    const day = today.getDay();
    const diff = today.getDate() - day + (day === 0 ? -6 : 1); // Monday start
    start.setDate(diff);
    end.setDate(start.getDate() + 6);
    return normalizeRange(start, end);
  }
  if (preset === 'Last Month') {
    start.setMonth(today.getMonth() - 1, 1);
    end.setMonth(today.getMonth(), 0);
    return normalizeRange(start, end);
  }
  if (preset === 'This Quarter') {
    const quarter = Math.floor(today.getMonth() / 3);
    start.setMonth(quarter * 3, 1);
    end.setMonth((quarter + 1) * 3, 0);
    return normalizeRange(start, end);
  }
  if (preset === 'This Year') {
    start.setMonth(0, 1);
    end.setMonth(11, 31);
    return normalizeRange(start, end);
  }

  // Default: This Month
  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
}

function normalizeRange(from: Date, to: Date) {
  return {
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, 0, 0, 0),
    to: new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59, 59, 999),
  };
}

function formatDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const year = String(date.getFullYear()).slice(-2);
  return `${day} ${month}, ${year}`;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  header: {
    height: 56,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: '#0F172A',
    fontSize: 19,
    fontWeight: '800',
    marginLeft: 8,
  },
  pdfButton: {
    width: 36,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  xlsButton: {
    width: 36,
    height: 34,
    borderRadius: 6,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '900',
  },
  exportDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
  dateRow: {
    height: 48,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  datePreset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 12,
  },
  datePresetText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  dateDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#CBD5E1',
    marginRight: 12,
  },
  dateDisplay: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  calendarIcon: {
    marginRight: 8,
  },
  dateRangeText: {
    flex: 1,
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  filterArea: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterTitle: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
  },
  filterButton: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  filterButtonText: {
    color: '#0284C7',
    fontSize: 13,
    fontWeight: '700',
  },
  chipRow: {
    gap: 8,
    paddingTop: 10,
  },
  chip: {
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  screenBlue: {
    flex: 1,
    backgroundColor: '#EAF4FC',
  },
  content: {
    padding: 12,
    paddingBottom: 32,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    minHeight: 68,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
    elevation: 1.5,
    shadowColor: '#64748B',
    shadowOpacity: 0.1,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  summaryLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  summaryValue: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '900',
  },
  greenValue: {
    color: '#10B981',
  },
  reportCard: {
    borderRadius: 8,
    backgroundColor: COLORS.white,
    padding: 14,
    marginBottom: 10,
    elevation: 1.5,
    shadowColor: '#64748B',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  reportTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  partyName: {
    flex: 1,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
  },
  reportMeta: {
    alignItems: 'flex-end',
  },
  saleNo: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '800',
  },
  saleDate: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  metricLeft: {
    flex: 1,
  },
  metricRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  metricValue: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  emptyContainer: {
    paddingVertical: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#475569',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 12,
  },
  emptySub: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dateSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingBottom: 24,
  },
  calendarModalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
    paddingTop: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -2 },
  },
  calendarQuickBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  calendarQuickChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  calendarQuickChipText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  calendarRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
    marginTop: 2,
  },
  rangeTab: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  rangeTabActive: {
    borderColor: '#0284C7',
    backgroundColor: '#F0F9FF',
  },
  rangeTabLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  rangeTabDate: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '800',
  },
  rangeTabDateActive: {
    color: '#0284C7',
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  monthNavButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthYearTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  weekDaysRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  weekDayText: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.5,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  calendarDaySlot: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 1,
  },
  rangeBandFull: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    right: 0,
    backgroundColor: '#E0F2FE',
  },
  rangeBandRight: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: '50%',
    right: 0,
    backgroundColor: '#E0F2FE',
  },
  rangeBandLeft: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    right: '50%',
    backgroundColor: '#E0F2FE',
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  dayCircleSelected: {
    backgroundColor: '#0284C7',
    elevation: 2,
    shadowColor: '#0284C7',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  dayCircleToday: {
    borderWidth: 1.5,
    borderColor: '#0284C7',
  },
  dayText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  dayTextSelected: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  dayTextInRange: {
    color: '#0369A1',
    fontWeight: '800',
  },
  dayTextToday: {
    color: '#0284C7',
    fontWeight: '800',
  },
  calendarFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 4,
  },
  daysBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  daysBadgeText: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '800',
  },
  calendarActionButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  calCancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  calCancelText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  calApplyButton: {
    paddingHorizontal: 22,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#0284C7',
    elevation: 2,
  },
  calApplyText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  filterSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    minHeight: 460,
    overflow: 'hidden',
  },
  sheetHeader: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  sheetTitle: {
    flex: 1,
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '800',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    height: 280,
    flexDirection: 'row',
  },
  sheetTabs: {
    width: 130,
    backgroundColor: '#F1F5F9',
  },
  filterTab: {
    minHeight: 56,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  filterTabActive: {
    backgroundColor: COLORS.white,
  },
  filterTabText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  filterTabTextActive: {
    color: '#0284C7',
    fontWeight: '800',
  },
  optionPane: {
    flex: 1,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  radioRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F1F5F9',
  },
  radioLabel: {
    flex: 1,
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
  },
  searchBox: {
    height: 40,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 8,
  },
  sheetActions: {
    height: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  resetButton: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButton: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '800',
  },
  applyText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
