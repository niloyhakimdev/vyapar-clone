import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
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
import { COLORS, SIZES } from '../../constants/theme';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';

type PartyKind = 'customer' | 'supplier';
type PartyFilterKey = 'all' | 'customer' | 'supplier' | 'get' | 'give' | 'zero';

type HomeParty = {
  id: string;
  kind: PartyKind;
  name: string;
  phone: string;
  address: string;
  date: string;
  amount: number;
  type: 'give' | 'get' | 'zero';
};

function formatDate(value: unknown) {
  const date = value ? new Date(String(value)) : null;
  if (!date || Number.isNaN(date.getTime())) return 'Updated recently';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function mapParty(row: DbRow, kind: PartyKind): HomeParty {
  const signedBalance = Number(row.current_balance ?? row.opening_balance ?? 0) || 0;
  const type: HomeParty['type'] =
    signedBalance === 0
      ? 'zero'
      : kind === 'supplier'
      ? signedBalance > 0
        ? 'give'
        : 'get'
      : signedBalance > 0
      ? 'get'
      : 'give';
  return {
    id: String(row.id),
    kind,
    name: String(row.name ?? 'Unnamed Party'),
    phone: String(row.phone ?? ''),
    address: String(row.address ?? ''),
    date: formatDate(row.updated_at),
    amount: Math.abs(signedBalance),
    type,
  };
}

export default function PartiesScreen({ navigation, dashboardFilter = 'all' }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [parties, setParties] = useState<HomeParty[]>([]);
  const [search, setSearch] = useState('');
  const [partyFilter, setPartyFilter] = useState<PartyFilterKey>('all');
  const [filterVisible, setFilterVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      const loadParties = async () => {
        if (!companyId) {
          if (mounted) setParties([]);
          return;
        }
        try {
          const [customers, suppliers] = await Promise.all([
            repositories.customers.list({ where: { company_id: companyId }, orderBy: 'updated_at', order: 'DESC' }),
            repositories.suppliers.list({ where: { company_id: companyId }, orderBy: 'updated_at', order: 'DESC' }),
          ]);
          const rows = [
            ...customers.map((row) => mapParty(row, 'customer')),
            ...suppliers.map((row) => mapParty(row, 'supplier')),
          ].sort((a, b) => a.name.localeCompare(b.name));
          if (mounted) setParties(rows);
        } catch {
          if (mounted) setParties([]);
        }
      };
      void loadParties();
      return () => {
        mounted = false;
      };
    }, [companyId]),
  );

  const filterChips: Array<{ key: PartyFilterKey; label: string }> = useMemo(() => [
    { key: 'all', label: t('common.all') || 'All' },
    { key: 'customer', label: t('party_details.customer') || 'Customers' },
    { key: 'supplier', label: t('party_details.supplier') || 'Suppliers' },
    { key: 'get', label: t('home.you_will_get') || "You'll Get" },
    { key: 'give', label: t('home.you_will_give') || "You'll Give" },
    { key: 'zero', label: t('parties_module.zero_balance') || 'Settled' },
  ], [t]);

  const visibleParties = useMemo(() => {
    const term = search.trim().toLowerCase();
    return parties.filter((party) => {
      const matchesSearch =
        !term ||
        party.name.toLowerCase().includes(term) ||
        party.phone.toLowerCase().includes(term) ||
        party.address.toLowerCase().includes(term);

      let matchesFilter = true;
      if (partyFilter === 'customer') matchesFilter = party.kind === 'customer';
      else if (partyFilter === 'supplier') matchesFilter = party.kind === 'supplier';
      else if (partyFilter === 'give') matchesFilter = party.type === 'give';
      else if (partyFilter === 'get') matchesFilter = party.type === 'get';
      else if (partyFilter === 'zero') matchesFilter = party.type === 'zero';

      if (dashboardFilter === 'youll_give') {
        matchesFilter = matchesFilter && party.type === 'give';
      }

      return matchesSearch && matchesFilter;
    });
  }, [dashboardFilter, parties, partyFilter, search]);

  const openParty = (item: HomeParty) => {
    navigation.navigate('PartyDetailsView', {
      partyId: item.id,
      partyName: item.name,
      partyKind: item.kind,
      party: {
        id: item.id,
        kind: item.kind,
        name: item.name,
        phone: item.phone,
        address: item.address,
        balance: item.amount,
        balanceType: item.type === 'give' ? 'payable' : item.type === 'get' ? 'receivable' : 'zero',
      },
    });
  };

  const renderItem = ({ item }: { item: HomeParty }) => {
    const isGive = item.type === 'give';
    const isZero = item.type === 'zero';
    const color = isZero ? COLORS.textLight : isGive ? COLORS.danger : COLORS.success;
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.82} onPress={() => openParty(item)}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText} allowFontScaling={false}>{item.name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.partyBlock}>
          <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
          <Text style={styles.dateText} numberOfLines={1} allowFontScaling={false}>
            {item.kind === 'customer' ? t('party_details.customer') : t('party_details.supplier')} · {item.phone || item.date}
          </Text>
        </View>
        <View style={styles.amountWrap}>
          <Text style={[styles.amount, { color }]} allowFontScaling={false}>
            {'\u09F3'} {Number(item.amount).toLocaleString('en-US')}
          </Text>
          <Text style={[styles.statusText, { color }]} allowFontScaling={false}>
            {isZero ? t('parties_module.zero_balance') : isGive ? t('home.you_will_give') : t('home.you_will_get')}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderHeader = () => (
    <View style={styles.headerWrap}>
      <View style={styles.searchRow}>
        <View style={styles.searchTextWrap}>
          <Ionicons name="search-outline" size={24} color="#087CC1" />
          <TextInput
            style={styles.searchText}
            value={search}
            onChangeText={setSearch}
            placeholder={t('parties_module.search_customers') || 'Search by name, phone...'}
            placeholderTextColor="#9D9DA8"
            allowFontScaling={false}
          />
        </View>

        <TouchableOpacity
          style={[styles.filterButton, partyFilter !== 'all' && styles.filterButtonActive]}
          activeOpacity={0.75}
          onPress={() => setFilterVisible(true)}
        >
          <MaterialCommunityIcons
            name="filter-variant"
            size={24}
            color={partyFilter !== 'all' ? '#0078B8' : '#6F7480'}
          />
          {partyFilter !== 'all' ? <View style={styles.activeFilterDot} /> : null}
        </TouchableOpacity>

        <TouchableOpacity style={styles.addBtn} activeOpacity={0.78} onPress={() => navigation.navigate('AddParty')}>
          <Ionicons name="add" size={17} color={COLORS.primary} />
          <Text style={styles.addBtnText} allowFontScaling={false}>{t('home.add_new_party')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickFilterRow}
      >
        {filterChips.map((chip) => {
          const active = partyFilter === chip.key;
          return (
            <TouchableOpacity
              key={chip.key}
              style={[styles.quickChip, active && styles.quickChipActive]}
              activeOpacity={0.75}
              onPress={() => setPartyFilter(chip.key)}
            >
              <Text style={[styles.quickChipText, active && styles.quickChipTextActive]} allowFontScaling={false}>
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={visibleParties}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={34} color={COLORS.primary} />
            <Text style={styles.emptyTitle} allowFontScaling={false}>{t('parties_module.no_parties_yet')}</Text>
            <Text style={styles.emptyText} allowFontScaling={false}>{t('parties_module.add_parties_balance_hint')}</Text>
          </View>
        }
      />

      <Modal visible={filterVisible} transparent animationType="fade" onRequestClose={() => setFilterVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.modalOverlay} onPress={() => setFilterVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.filterSheet}>
              <View style={styles.filterHeader}>
                <Text style={styles.filterTitle}>{t('transactions.filter_title') || 'Filter Parties'}</Text>
                <TouchableOpacity style={styles.closeButton} onPress={() => setFilterVisible(false)}>
                  <Ionicons name="close" size={24} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <View style={styles.optionList}>
                {filterChips.map((chip) => {
                  const selected = partyFilter === chip.key;
                  return (
                    <Pressable
                      key={chip.key}
                      style={styles.filterOption}
                      onPress={() => {
                        setPartyFilter(chip.key);
                        setFilterVisible(false);
                      }}
                    >
                      <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
                        {selected ? <Ionicons name="checkmark" size={15} color={COLORS.white} /> : null}
                      </View>
                      <Text style={styles.optionText}>{chip.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.sheetActions}>
                <TouchableOpacity
                  style={styles.clearButton}
                  activeOpacity={0.8}
                  onPress={() => {
                    setPartyFilter('all');
                    setFilterVisible(false);
                  }}
                >
                  <Text style={styles.clearText}>{t('common.clear') || 'Clear'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.applyButton}
                  activeOpacity={0.85}
                  onPress={() => setFilterVisible(false)}
                >
                  <Text style={styles.applyText}>{t('common.apply') || 'Apply'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerWrap: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#ECECF0',
    marginBottom: 10,
  },
  searchRow: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchTextWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchText: {
    marginLeft: 8,
    color: '#343540',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F4F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterButtonActive: {
    backgroundColor: '#EAF6FF',
    borderWidth: 1.5,
    borderColor: '#0078B8',
  },
  activeFilterDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  addBtn: {
    backgroundColor: '#EBF3FF',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: { color: COLORS.primary, fontWeight: 'bold', fontSize: 12 },
  quickFilterRow: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
  },
  quickChipActive: {
    backgroundColor: '#0078B8',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
  },
  quickChipTextActive: {
    color: COLORS.white,
  },
  listContent: { paddingBottom: 100 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 10,
    elevation: 1,
    gap: 10,
  },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: COLORS.primary, fontSize: 17, fontWeight: '900' },
  partyBlock: { flex: 1, minWidth: 0 },
  partyName: { fontSize: 15, fontWeight: 'bold', color: COLORS.textDark, marginBottom: 4 },
  dateText: { fontSize: 12, color: COLORS.textLight, fontWeight: '700' },
  amountWrap: { alignItems: 'flex-end' },
  amount: { fontSize: 15, fontWeight: 'bold', marginBottom: 4 },
  statusText: { fontSize: 12, fontWeight: '600' },
  emptyState: { minHeight: 260, marginHorizontal: 16, borderRadius: 14, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  emptyTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900', marginTop: 12 },
  emptyText: { color: COLORS.textLight, fontSize: 13, fontWeight: '700', textAlign: 'center', lineHeight: 20, marginTop: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 22,
  },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterTitle: {
    color: COLORS.textDark,
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionList: {
    marginTop: 16,
  },
  filterOption: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: '#98A0AA',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#0078B8',
    borderColor: '#0078B8',
  },
  optionText: {
    marginLeft: 16,
    color: '#343540',
    fontSize: 16,
    fontWeight: '600',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 18,
  },
  clearButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F3F4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: '#8A8D9B',
    fontSize: 15,
    fontWeight: '700',
  },
  applyButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0078B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
