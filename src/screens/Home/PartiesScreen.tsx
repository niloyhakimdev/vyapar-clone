import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS, SIZES } from '../../constants/theme';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';

type PartyKind = 'customer' | 'supplier';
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
  const type: HomeParty['type'] = signedBalance === 0 ? 'zero' : signedBalance < 0 || kind === 'supplier' ? 'give' : 'get';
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

  const visibleParties = useMemo(() => {
    if (dashboardFilter === 'youll_give') return parties.filter((party) => party.type === 'give');
    return parties;
  }, [dashboardFilter, parties]);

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

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.addBtn} activeOpacity={0.78} onPress={() => navigation.navigate('AddParty')}>
          <Ionicons name="add" size={17} color={COLORS.primary} />
          <Text style={styles.addBtnText} allowFontScaling={false}>{t('home.add_new_party')}</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={visibleParties}
        keyExtractor={(item) => `${item.kind}-${item.id}`}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={34} color={COLORS.primary} />
            <Text style={styles.emptyTitle} allowFontScaling={false}>{t('parties_module.no_parties_yet')}</Text>
            <Text style={styles.emptyText} allowFontScaling={false}>{t('parties_module.add_parties_balance_hint')}</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  headerRow: { alignItems: 'flex-end', padding: SIZES.padding },
  addBtn: { backgroundColor: '#EBF3FF', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addBtnText: { color: COLORS.primary, fontWeight: 'bold', fontSize: 13 },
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
});
