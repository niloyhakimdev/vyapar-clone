import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Linking, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';
import { calculatePartyLedgerEntry, getPartyLedger, type RecentTransactionRow } from '../../services/ReportService';
import {
  BalanceType,
  compactMoney,
  money,
  PartyKind,
  PartyModuleRecord,
  summarizeParties,
  type StatementRecord,
} from './partyModuleData';

type DirectoryFilter = 'all' | 'active' | 'due';
type BalanceFilter = 'all' | 'receivable' | 'payable' | 'zero';

const balanceColors: Record<BalanceType, { bg: string; text: string; icon: keyof typeof Ionicons.glyphMap }> = {
  receivable: { bg: '#EAF8F1', text: '#14A46B', icon: 'arrow-down-outline' },
  payable: { bg: '#FFF0EA', text: '#E1624F', icon: 'arrow-up-outline' },
  zero: { bg: '#EEF2F6', text: '#667085', icon: 'remove' },
};

function textValue(value: unknown, fallback = '') {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text || fallback;
}

function formatStoredDate(value: unknown) {
  if (!value) return 'Updated recently';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return 'Updated recently';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function currentMonthLabel() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' };
  return `${start.toLocaleDateString('en-GB', options)} - ${end.toLocaleDateString('en-GB', options)}`;
}

function mapLedgerRows(
  rows: RecentTransactionRow[],
  kind: PartyKind = 'customer',
  openingBalance = 0,
) {
  let balance = openingBalance;
  const chronological = [...rows].reverse().map((row) => {
    const { debit, credit, delta } = calculatePartyLedgerEntry(row, kind);
    balance += delta;
    return {
      id: `${row.kind}-${row.id}`,
      date: formatStoredDate(row.date),
      partyName: row.party_name || '',
      transactionNo: row.title || row.type,
      type: row.type,
      debit,
      credit,
      balance,
    } satisfies StatementRecord;
  });
  return chronological.reverse();
}

function mapStoredParty(row: DbRow, kind: PartyKind): PartyModuleRecord {
  const signedBalance = Number(row.current_balance ?? row.opening_balance ?? 0) || 0;
  const balanceType: BalanceType =
    signedBalance === 0 ? 'zero' : signedBalance < 0 || kind === 'supplier' ? 'payable' : 'receivable';
  const updatedDate = formatStoredDate(row.updated_at);

  return {
    id: String(row.id),
    name: textValue(row.name, 'Unnamed Party'),
    kind,
    phone: textValue(row.phone),
    email: row.email ? String(row.email) : undefined,
    address: textValue(row.address, 'Address not set'),
    balance: Math.abs(signedBalance),
    balanceType,
    lastTransactionDate: updatedDate,
    lastPurchaseDate: kind === 'supplier' ? updatedDate : undefined,
    active: textValue(row.status, 'active') !== 'inactive',
    creditLimit: Number(row.credit_limit ?? 0) || 0,
  };
}

function Header({
  title,
  navigation,
  rightIcon,
  onRightPress,
}: {
  title: string;
  navigation: any;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightPress?: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#3C4655" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      {rightIcon ? (
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onRightPress}>
          <Ionicons name={rightIcon} size={23} color="#667085" />
        </TouchableOpacity>
      ) : (
        <View style={styles.headerIcon} />
      )}
    </View>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'red' | 'blue' }) {
  const color = tone === 'green' ? COLORS.success : tone === 'red' ? '#E1624F' : COLORS.primary;

  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, { color }]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} activeOpacity={0.75} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function ActionChip({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.actionChip} activeOpacity={0.75} onPress={onPress}>
      <Ionicons name={icon} size={15} color="#087EA3" />
      <Text style={styles.actionChipText} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function EmptyState({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons name="people-outline" size={28} color="#087EA3" />
      </View>
      <Text style={styles.emptyTitle} allowFontScaling={false}>{title}</Text>
      <Text style={styles.emptyMessage} allowFontScaling={false}>{message}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.emptyButton} activeOpacity={0.78} onPress={onAction}>
          <Text style={styles.emptyButtonText} allowFontScaling={false}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function useStoredParties(kind: PartyKind, refreshKey = 0) {
  const companyId = useAuthStore((state) => state.companyId);
  const [storedParties, setStoredParties] = useState<PartyModuleRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;

      const loadParties = async () => {
        if (!companyId) {
          if (mounted) setStoredParties([]);
          return;
        }

        try {
          const repository = kind === 'customer' ? repositories.customers : repositories.suppliers;
          const records = await repository.list({
            where: { company_id: companyId },
            orderBy: 'updated_at',
            order: 'DESC',
          });
          if (mounted) setStoredParties(records.map((record) => mapStoredParty(record, kind)));
        } catch (error) {
          if (mounted) setStoredParties([]);
        }
      };

      void loadParties();
      return () => {
        mounted = false;
      };
    }, [companyId, kind, refreshKey]),
  );

  return storedParties;
}

function PartyDirectoryScreen({ navigation, kind }: { navigation: any; kind: PartyKind }) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const [refreshKey, setRefreshKey] = useState(0);
  const storedParties = useStoredParties(kind, refreshKey);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DirectoryFilter>('all');

  const parties = useMemo(() => storedParties, [storedParties]);
  const summary = useMemo(() => summarizeParties(parties), [parties]);
  const title = kind === 'customer' ? t('parties_module.customers') : t('parties_module.suppliers');

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return parties.filter((party) => {
      const matchesSearch =
        !text ||
        party.name.toLowerCase().includes(text) ||
        party.phone.toLowerCase().includes(text) ||
        party.address.toLowerCase().includes(text) ||
        party.email?.toLowerCase().includes(text);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'active' && party.active) ||
        (filter === 'due' && party.balance > 0);
      return matchesSearch && matchesFilter;
    });
  }, [filter, parties, query]);

  const openEdit = (party: PartyModuleRecord) => {
    navigation.navigate('AddParty', {
      mode: 'edit',
      party: {
        id: party.id,
        kind: party.kind,
        name: party.name,
        phone: party.phone,
        openingBalance: String(party.balance),
        balanceType: party.balanceType === 'receivable' ? 'receivable' : 'payable',
        billingAddress: party.address,
        email: party.email,
        creditLimit: party.creditLimit,
      },
    });
  };

  const openDetails = (party: PartyModuleRecord) => {
    navigation.navigate('PartyDetailsView', { partyId: party.id, partyName: party.name, partyKind: party.kind, party });
  };

  const callParty = async (party: PartyModuleRecord) => {
    if (!party.phone) {
      Alert.alert(t('party_details.add_phone'), party.name);
      return;
    }
    await Linking.openURL(`tel:${party.phone}`);
  };

  const shareParty = async (party: PartyModuleRecord) => {
    await Share.share({
      title: party.name,
      message: `${party.name}\n${party.phone || ''}\nBalance: ${money(party.balance)}`,
    });
  };

  const addParty = () => navigation.navigate('AddParty', { partyKind: kind });

  const deleteParty = async (party: PartyModuleRecord) => {
    try {
      const repository = party.kind === 'customer' ? repositories.customers : repositories.suppliers;
      await repository.softDelete(party.id);
      if (companyId) {
        await repositories.activityLogs.record({
          companyId,
          entityType: party.kind === 'customer' ? 'customers' : 'suppliers',
          entityId: party.id,
          action: 'delete',
          message: `Deleted party ${party.name}.`,
        });
      }
      setRefreshKey((value) => value + 1);
    } catch {
      Alert.alert(t('party.validation_title'), t('party.save_failed'));
    }
  };

  const confirmDelete = (party: PartyModuleRecord) => {
    Alert.alert(t('party.delete_confirm_title'), t('party.delete_confirm_body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('party.delete_party'), style: 'destructive', onPress: () => { void deleteParty(party); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        title={title}
        navigation={navigation}
        rightIcon="search-outline"
        onRightPress={() => {
          if (query.trim()) {
            setQuery('');
            return;
          }
          Alert.alert('Search parties', 'Use the search box below to filter saved local parties.');
        }}
      />
      <View style={styles.screen}>
        <View style={styles.summaryRow}>
          <SummaryCard label={kind === 'customer' ? t('parties_module.total_customers') : t('parties_module.total_suppliers')} value={String(summary.total)} />
          <SummaryCard
            label={kind === 'customer' ? t('parties_module.total_receivable') : t('parties_module.total_payable')}
            value={kind === 'customer' ? compactMoney(summary.receivable) : compactMoney(summary.payable)}
            tone={kind === 'customer' ? 'green' : 'red'}
          />
          <SummaryCard label={kind === 'customer' ? t('parties_module.active_customers') : t('parties_module.active_suppliers')} value={String(summary.active)} tone="blue" />
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={25} color="#087EA3" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={kind === 'customer' ? t('parties_module.search_customers') : t('parties_module.search_suppliers')}
            placeholderTextColor="#9AA1AD"
            allowFontScaling={false}
          />
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setFilter((f) => f === 'all' ? 'active' : f === 'active' ? 'due' : 'all')}
          >
            <Ionicons name="filter-outline" size={22} color={filter !== 'all' ? '#087EA3' : '#7A8391'} />
          </TouchableOpacity>
        </View>

        <View style={styles.chipRow}>
          <Chip label={t('parties_module.all')} active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label={t('parties_module.active')} active={filter === 'active'} onPress={() => setFilter('active')} />
          <Chip
            label={kind === 'customer' ? t('parties_module.due_customers') : t('parties_module.due_suppliers')}
            active={filter === 'due'}
            onPress={() => setFilter('due')}
          />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {filtered.length ? filtered.map((party) => {
            const colors = balanceColors[party.balanceType];
            return (
              <TouchableOpacity key={party.id} style={styles.partyCard} activeOpacity={0.82} onPress={() => openDetails(party)}>
                <View style={styles.partyTopRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText} allowFontScaling={false}>{party.name.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={styles.partyMain}>
                    <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{party.name}</Text>
                    <Text style={styles.partyMeta} numberOfLines={1} allowFontScaling={false}>
                      {party.phone || t('party_details.add_phone')}
                      {party.creditLimit && party.creditLimit > 0 ? ` • ${t('party.credit_limit')}: ${money(party.creditLimit)}` : ''}
                    </Text>
                  </View>
                  <View style={[styles.balanceBadge, { backgroundColor: colors.bg }]}>
                    <Ionicons name={colors.icon} size={13} color={colors.text} />
                    <Text style={[styles.balanceBadgeText, { color: colors.text }]} allowFontScaling={false}>
                      {party.balanceType === 'receivable' ? t('parties_module.receivable') : party.balanceType === 'payable' ? t('parties_module.payable') : t('parties_module.zero_balance')}
                    </Text>
                  </View>
                </View>

                <View style={styles.partyInfoGrid}>
                  <View style={styles.infoBlock}>
                    <Text style={styles.infoLabel} allowFontScaling={false}>{t('parties_module.address')}</Text>
                    <Text style={styles.infoValue} numberOfLines={1} allowFontScaling={false}>{party.address}</Text>
                  </View>
                  <View style={styles.infoBlock}>
                    <Text style={styles.infoLabel} allowFontScaling={false}>{kind === 'customer' ? t('parties_module.total_due') : t('parties_module.payable_balance')}</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]} allowFontScaling={false}>{money(party.balance)}</Text>
                  </View>
                  <View style={styles.infoBlock}>
                    <Text style={styles.infoLabel} allowFontScaling={false}>{kind === 'customer' ? t('parties_module.last_transaction') : t('parties_module.last_purchase')}</Text>
                    <Text style={styles.infoValue} numberOfLines={1} allowFontScaling={false}>{party.lastPurchaseDate || party.lastTransactionDate}</Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <ActionChip icon="create-outline" label={t('parties_module.edit')} onPress={() => openEdit(party)} />
                  <ActionChip icon="document-text-outline" label={t('parties_module.statement')} onPress={() => navigation.navigate('PartyStatement', { partyId: party.id, partyName: party.name })} />
                  <ActionChip icon="book-outline" label={t('parties_module.ledger')} onPress={() => navigation.navigate('PartyLedger', { partyId: party.id, partyName: party.name })} />
                  <ActionChip icon="call-outline" label={t('parties_module.call')} onPress={() => { void callParty(party); }} />
                  <ActionChip icon="share-social-outline" label={t('parties_module.share')} onPress={() => { void shareParty(party); }} />
                  <ActionChip icon="trash-outline" label={t('parties_module.delete')} onPress={() => confirmDelete(party)} />
                </View>
              </TouchableOpacity>
            );
          }) : (
            <EmptyState
              title={query.trim() ? t('parties_module.no_parties_found') : kind === 'customer' ? t('parties_module.no_customers_yet') : t('parties_module.no_suppliers_yet')}
              message={query.trim() ? t('parties_module.try_different_search') : kind === 'customer' ? t('parties_module.add_first_customer_hint') : t('parties_module.add_first_supplier_hint')}
              actionLabel={query.trim() ? undefined : kind === 'customer' ? t('parties_module.add_customer') : t('parties_module.add_supplier')}
              onAction={query.trim() ? undefined : addParty}
            />
          )}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.84} onPress={addParty}>
          <Ionicons name="add" size={26} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>
            {kind === 'customer' ? t('parties_module.add_customer') : t('parties_module.add_supplier')}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function ExportRow() {
  const { t } = useTranslation();
  const exportButtons: Array<[keyof typeof Ionicons.glyphMap, string, () => void]> = [
    ['document-text-outline', t('parties_module.export_pdf'), () => { void exportReport('party_ledgers', 'pdf'); }],
    ['grid-outline', t('parties_module.export_excel'), () => { void exportReport('party_ledgers', 'excel'); }],
    ['share-social-outline', t('parties_module.share'), () => { void exportAndShareReport('party_ledgers', 'pdf'); }],
    ['print-outline', t('parties_module.print'), () => { void exportAndPrintReport('party_ledgers'); }],
  ];
  return (
    <View style={styles.exportRow}>
      {exportButtons.map(([icon, label, onPress]) => (
        <TouchableOpacity key={label} style={styles.exportButton} activeOpacity={0.75} onPress={onPress}>
          <Ionicons name={icon} size={18} color="#087EA3" />
          <Text style={styles.exportText} allowFontScaling={false}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function ReportFilterBar({ partyName }: { partyName?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.reportFilters}>
      <View style={styles.filterField}>
        <Text style={styles.filterLabel} allowFontScaling={false}>{t('parties_module.customer_supplier')}</Text>
        <Text style={styles.filterValue} numberOfLines={1} allowFontScaling={false}>{partyName || 'All parties'}</Text>
      </View>
      <View style={styles.filterField}>
        <Text style={styles.filterLabel} allowFontScaling={false}>{t('parties_module.date_range')}</Text>
        <Text style={styles.filterValue} allowFontScaling={false}>{currentMonthLabel()}</Text>
      </View>
      <View style={styles.filterField}>
        <Text style={styles.filterLabel} allowFontScaling={false}>{t('parties_module.transaction_type')}</Text>
        <Text style={styles.filterValue} allowFontScaling={false}>All</Text>
      </View>
    </View>
  );
}

export function CustomersScreen({ navigation }: any) {
  return <PartyDirectoryScreen navigation={navigation} kind="customer" />;
}

export function SuppliersScreen({ navigation }: any) {
  return <PartyDirectoryScreen navigation={navigation} kind="supplier" />;
}

export function PartyStatementScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const partyId = route?.params?.partyId ? String(route.params.partyId) : '';
  const partyName = route?.params?.partyName as string | undefined;
  const routePartyKind = route?.params?.partyKind as PartyKind | undefined;
  const [rows, setRows] = useState<StatementRecord[]>([]);
  const [openingBalance, setOpeningBalance] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!companyId || !partyId) {
        setRows([]);
        return undefined;
      }

      const load = async () => {
        try {
          let kind: PartyKind = routePartyKind || 'customer';
          let initialOpening = 0;

          const kinds: PartyKind[] = routePartyKind ? [routePartyKind] : ['customer', 'supplier'];
          for (const k of kinds) {
            const repo = k === 'customer' ? repositories.customers : repositories.suppliers;
            const partyRow = await repo.findById(partyId);
            if (partyRow && String(partyRow.company_id) === companyId && Number(partyRow.is_deleted ?? 0) === 0) {
              kind = k;
              initialOpening = Number(partyRow.opening_balance ?? 0);
              break;
            }
          }

          if (mounted) setOpeningBalance(initialOpening);

          const ledgerRows = await getPartyLedger(companyId, partyId);
          if (mounted) {
            setRows(mapLedgerRows(ledgerRows, kind, initialOpening));
          }
        } catch (error) {
          console.warn('Failed to load party statement', error);
          if (mounted) setRows([]);
        }
      };

      void load();

      return () => {
        mounted = false;
      };
    }, [companyId, partyId, routePartyKind]),
  );

  const closing = rows.length ? rows[0].balance : openingBalance;
  const opening = openingBalance;

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t('parties_module.party_statement')} navigation={navigation} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.reportContent} showsVerticalScrollIndicator={false}>
        <ReportFilterBar partyName={partyName} />
        <ExportRow />
        <View style={styles.statementSummary}>
          <SummaryCard label={t('parties_module.opening_balance')} value={money(opening)} tone="blue" />
          <SummaryCard label={t('parties_module.closing_balance')} value={money(closing)} tone={closing >= 0 ? 'green' : 'red'} />
        </View>
        <View style={styles.reportCard}>
          {rows.length ? rows.map((row) => (
            <View key={row.id} style={styles.statementRow}>
              <View style={styles.statementLeft}>
                <Text style={styles.statementTitle} numberOfLines={1} allowFontScaling={false}>{row.type}</Text>
                <Text style={styles.statementMeta} allowFontScaling={false}>{row.date} · {row.transactionNo}</Text>
              </View>
              <View style={styles.statementRight}>
                <Text style={styles.debitCredit} allowFontScaling={false}>{row.debit > 0 ? money(row.debit) : money(row.credit)}</Text>
                <Text style={styles.statementBalance} allowFontScaling={false}>{t('parties_module.balance')}: {money(row.balance)}</Text>
              </View>
            </View>
          )) : (
            <EmptyState title={t('parties_module.no_statement_yet')} message={t('parties_module.no_statement_hint')} />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function PartyLedgerScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const partyId = route?.params?.partyId ? String(route.params.partyId) : '';
  const partyName = route?.params?.partyName as string | undefined;
  const routePartyKind = route?.params?.partyKind as PartyKind | undefined;
  const [rows, setRows] = useState<StatementRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!companyId || !partyId) {
        setRows([]);
        return undefined;
      }

      const load = async () => {
        try {
          let kind: PartyKind = routePartyKind || 'customer';
          let initialOpening = 0;

          const kinds: PartyKind[] = routePartyKind ? [routePartyKind] : ['customer', 'supplier'];
          for (const k of kinds) {
            const repo = k === 'customer' ? repositories.customers : repositories.suppliers;
            const partyRow = await repo.findById(partyId);
            if (partyRow && String(partyRow.company_id) === companyId && Number(partyRow.is_deleted ?? 0) === 0) {
              kind = k;
              initialOpening = Number(partyRow.opening_balance ?? 0);
              break;
            }
          }

          const ledgerRows = await getPartyLedger(companyId, partyId);
          if (mounted) {
            setRows(mapLedgerRows(ledgerRows, kind, initialOpening));
          }
        } catch (error) {
          console.warn('Failed to load party ledger', error);
          if (mounted) setRows([]);
        }
      };

      void load();

      return () => {
        mounted = false;
      };
    }, [companyId, partyId, routePartyKind]),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t('parties_module.party_ledger')} navigation={navigation} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.reportContent} showsVerticalScrollIndicator={false}>
        <ReportFilterBar partyName={partyName} />
        <ExportRow />
        <View style={styles.tableCard}>
          <View style={[styles.tableRow, styles.tableHeader]}>
            <Text style={[styles.tableCell, styles.dateCell]} allowFontScaling={false}>{t('parties_module.date')}</Text>
            <Text style={styles.tableCell} allowFontScaling={false}>{t('parties_module.type')}</Text>
            <Text style={styles.tableCell} allowFontScaling={false}>{t('parties_module.debit')}</Text>
            <Text style={styles.tableCell} allowFontScaling={false}>{t('parties_module.credit')}</Text>
            <Text style={styles.tableCell} allowFontScaling={false}>{t('parties_module.balance')}</Text>
          </View>
          {rows.length ? rows.map((row) => (
            <View key={row.id} style={styles.tableRow}>
              <Text style={[styles.tableCell, styles.dateCell]} numberOfLines={2} allowFontScaling={false}>{row.date}</Text>
              <Text style={styles.tableCell} numberOfLines={2} allowFontScaling={false}>{row.transactionNo}</Text>
              <Text style={styles.tableCell} allowFontScaling={false}>{row.debit ? compactMoney(row.debit) : '-'}</Text>
              <Text style={styles.tableCell} allowFontScaling={false}>{row.credit ? compactMoney(row.credit) : '-'}</Text>
              <Text style={styles.tableCell} allowFontScaling={false}>{compactMoney(row.balance)}</Text>
            </View>
          )) : (
            <EmptyState title={t('parties_module.no_ledger_yet')} message={t('parties_module.no_statement_hint')} />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function PartyBalanceScreen({ navigation }: any) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<BalanceFilter>('all');
  const customers = useStoredParties('customer');
  const suppliers = useStoredParties('supplier');
  const parties = useMemo(() => [...customers, ...suppliers], [customers, suppliers]);
  const summary = summarizeParties(parties);

  const filtered = parties.filter((party) => {
    if (filter === 'all') return true;
    if (filter === 'zero') return party.balance <= 0 || party.balanceType === 'zero';
    return party.balanceType === filter;
  });

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title={t('parties_module.party_balance')} navigation={navigation} />
      <View style={styles.screen}>
        <View style={styles.summaryRow}>
          <SummaryCard label={t('parties_module.total_receivable')} value={money(summary.receivable)} tone="green" />
          <SummaryCard label={t('parties_module.total_payable')} value={money(summary.payable)} tone="red" />
          <SummaryCard label={t('parties_module.net_balance')} value={money(summary.net)} tone="blue" />
        </View>
        <View style={styles.chipRow}>
          <Chip label={t('parties_module.all')} active={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label={t('parties_module.receivable')} active={filter === 'receivable'} onPress={() => setFilter('receivable')} />
          <Chip label={t('parties_module.payable')} active={filter === 'payable'} onPress={() => setFilter('payable')} />
          <Chip label={t('parties_module.zero_balance')} active={filter === 'zero'} onPress={() => setFilter('zero')} />
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {filtered.length ? filtered.map((party) => {
            const colors = balanceColors[party.balanceType];
            return (
              <TouchableOpacity key={party.id} style={styles.balanceCard} activeOpacity={0.82} onPress={() => navigation.navigate('PartyDetailsView', { partyId: party.id, partyName: party.name, partyKind: party.kind, party })}>
                <View>
                  <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{party.name}</Text>
                  <Text style={styles.partyMeta} allowFontScaling={false}>{t('parties_module.last_updated')}: {party.lastTransactionDate}</Text>
                </View>
                <View style={styles.balanceRight}>
                  <Text style={[styles.balanceAmount, { color: colors.text }]} allowFontScaling={false}>{money(party.balance)}</Text>
                  <Text style={[styles.balanceTypeText, { color: colors.text }]} allowFontScaling={false}>
                    {party.balanceType === 'receivable' ? t('parties_module.receivable') : party.balanceType === 'payable' ? t('parties_module.payable') : t('parties_module.zero_balance')}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }) : (
            <EmptyState
              title={t('parties_module.no_parties_yet')}
              message={t('parties_module.add_parties_balance_hint')}
            />
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: '#E7EDF3', backgroundColor: COLORS.white },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#273342', fontSize: 21, fontWeight: '900', marginLeft: 8 },
  screen: { flex: 1, backgroundColor: '#E5F4FF' },
  summaryRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 14 },
  summaryCard: { flex: 1, minHeight: 78, borderRadius: 12, backgroundColor: COLORS.white, padding: 12, justifyContent: 'center', elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  summaryLabel: { color: '#8A91A0', fontSize: 11, fontWeight: '800', marginBottom: 8 },
  summaryValue: { color: '#273342', fontSize: 15, fontWeight: '900' },
  searchBox: { height: 58, borderRadius: 11, backgroundColor: COLORS.white, marginHorizontal: 14, marginTop: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, elevation: 1 },
  searchInput: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingHorizontal: 12 },
  chipRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 12, flexWrap: 'wrap' },
  chip: { height: 38, borderRadius: 19, paddingHorizontal: 15, borderWidth: 1.5, borderColor: '#D8D9E0', backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  chipActive: { borderColor: '#E91E4D', backgroundColor: '#FFF1F5' },
  chipText: { color: '#687080', fontSize: 12, fontWeight: '900' },
  chipTextActive: { color: '#E91E4D' },
  content: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 108 },
  emptyState: { minHeight: 280, borderRadius: 14, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28 },
  emptyIcon: { width: 58, height: 58, borderRadius: 19, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { color: '#273342', fontSize: 17, fontWeight: '900', textAlign: 'center' },
  emptyMessage: { color: '#7D8793', fontSize: 13, fontWeight: '800', textAlign: 'center', lineHeight: 20, marginTop: 8 },
  emptyButton: { height: 42, borderRadius: 21, backgroundColor: '#EF1744', paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', marginTop: 18 },
  emptyButtonText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
  partyCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 14, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  partyTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#087EA3', fontSize: 18, fontWeight: '900' },
  partyMain: { flex: 1, minWidth: 0 },
  partyName: { color: '#273342', fontSize: 15, fontWeight: '900' },
  partyMeta: { color: '#8A91A0', fontSize: 12, fontWeight: '700', marginTop: 5 },
  balanceBadge: { minHeight: 30, borderRadius: 15, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 4 },
  balanceBadgeText: { fontSize: 10, fontWeight: '900' },
  partyInfoGrid: { flexDirection: 'row', gap: 10, marginTop: 16 },
  infoBlock: { flex: 1, minWidth: 0 },
  infoLabel: { color: '#98A0AD', fontSize: 10, fontWeight: '800', marginBottom: 5 },
  infoValue: { color: '#273342', fontSize: 12, fontWeight: '900' },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 15, flexWrap: 'wrap' },
  actionChip: { minHeight: 32, borderRadius: 16, backgroundColor: '#F1F8FF', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionChipText: { color: '#087EA3', fontSize: 11, fontWeight: '900' },
  fab: { position: 'absolute', alignSelf: 'center', bottom: 22, height: 58, borderRadius: 29, backgroundColor: '#EF1744', paddingHorizontal: 31, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 5 },
  fabText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  reportContent: { padding: 14, paddingBottom: 32 },
  reportFilters: { backgroundColor: COLORS.white, borderRadius: 12, padding: 14, gap: 10, elevation: 1 },
  filterField: { minHeight: 48, borderRadius: 8, backgroundColor: '#F7F9FC', paddingHorizontal: 12, justifyContent: 'center' },
  filterLabel: { color: '#8A91A0', fontSize: 10, fontWeight: '800', marginBottom: 4 },
  filterValue: { color: '#273342', fontSize: 13, fontWeight: '900' },
  exportRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  exportButton: { flexGrow: 1, minWidth: '22%', height: 42, borderRadius: 21, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  exportText: { color: '#087EA3', fontSize: 11, fontWeight: '900' },
  statementSummary: { flexDirection: 'row', gap: 10, marginTop: 12 },
  reportCard: { backgroundColor: COLORS.white, borderRadius: 12, marginTop: 12, overflow: 'hidden' },
  statementRow: { minHeight: 72, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#EEF2F6' },
  statementLeft: { flex: 1, minWidth: 0 },
  statementTitle: { color: '#273342', fontSize: 14, fontWeight: '900' },
  statementMeta: { color: '#8A91A0', fontSize: 11, fontWeight: '700', marginTop: 6 },
  statementRight: { alignItems: 'flex-end', justifyContent: 'center' },
  debitCredit: { color: '#273342', fontSize: 13, fontWeight: '900' },
  statementBalance: { color: '#8A91A0', fontSize: 11, fontWeight: '800', marginTop: 6 },
  tableCard: { backgroundColor: COLORS.white, borderRadius: 12, marginTop: 12, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', minHeight: 56, borderBottomWidth: 1, borderBottomColor: '#EEF2F6', alignItems: 'center' },
  tableHeader: { backgroundColor: '#F6F8FA' },
  tableCell: { flex: 1, color: '#273342', fontSize: 10, fontWeight: '800', paddingHorizontal: 5, textAlign: 'center' },
  dateCell: { flex: 1.25 },
  balanceCard: { minHeight: 76, borderRadius: 12, backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', elevation: 1 },
  balanceRight: { alignItems: 'flex-end' },
  balanceAmount: { fontSize: 15, fontWeight: '900' },
  balanceTypeText: { fontSize: 11, fontWeight: '900', marginTop: 5 },
});
