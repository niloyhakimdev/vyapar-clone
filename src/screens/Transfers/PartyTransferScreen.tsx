import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { queryAll, runInTransaction } from '../../database/sqlite';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';
import { createId } from '../../utils/id';
import { nowIso } from '../../utils/dates';

type Direction = 'received' | 'paid';

type Party = {
  id: string;
  name: string;
  type: 'customer' | 'supplier';
  balance: number;
};

type TransferHistoryRow = {
  id: string;
  from: string;
  to: string;
  amount: number;
  date: string;
};

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function formatInputDate(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

function parseInputDate(value: string) {
  const [rawDay, rawMonth, rawYear] = value.split('/');
  const day = Number(rawDay);
  const month = Number(rawMonth) - 1;
  const year = Number(rawYear);
  const parsed = day && month >= 0 && year ? new Date(year, month, day, 12, 0, 0, 0) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function mapParty(row: DbRow, type: Party['type']): Party {
  return {
    id: String(row.id),
    name: String(row.name ?? 'Party'),
    type,
    balance: Math.abs(Number(row.current_balance ?? row.opening_balance ?? 0)),
  };
}

function parseHistory(row: { id: string; metadata?: string | null; created_at: string }): TransferHistoryRow | null {
  try {
    const metadata = JSON.parse(row.metadata || '{}') as Record<string, unknown>;
    return {
      id: row.id,
      from: String(metadata.fromName ?? ''),
      to: String(metadata.toName ?? ''),
      amount: Number(metadata.amount ?? 0),
      date: formatInputDate(new Date(row.created_at)),
    };
  } catch {
    return null;
  }
}

export default function PartyTransferScreen({ navigation }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);

  const [transferDate, setTransferDate] = useState(formatInputDate(new Date()));
  const [parties, setParties] = useState<Party[]>([]);
  const [transferHistory, setTransferHistory] = useState<TransferHistoryRow[]>([]);
  const [firstParty, setFirstParty] = useState<Party | null>(null);
  const [secondParty, setSecondParty] = useState<Party | null>(null);
  const [firstQuery, setFirstQuery] = useState('');
  const [secondQuery, setSecondQuery] = useState('');
  const [firstDirection, setFirstDirection] = useState<Direction>('paid');
  const [secondDirection, setSecondDirection] = useState<Direction>('received');
  const [firstAmount, setFirstAmount] = useState('0');
  const [secondAmount, setSecondAmount] = useState('0');
  const [activeDropdown, setActiveDropdown] = useState<'first' | 'second' | null>(null);
  const [notes, setNotes] = useState('');

  const loadTransferData = useCallback(async () => {
    if (!companyId) {
      setParties([]);
      setTransferHistory([]);
      return;
    }
    const [customers, suppliers, historyRows] = await Promise.all([
      repositories.customers.list({ where: { company_id: companyId, status: 'active' }, orderBy: 'name', order: 'ASC' }),
      repositories.suppliers.list({ where: { company_id: companyId, status: 'active' }, orderBy: 'name', order: 'ASC' }),
      queryAll<{ id: string; metadata?: string | null; created_at: string }>(
        "SELECT id, metadata, created_at FROM activity_logs WHERE company_id = ? AND entity_type = 'party_transfer' ORDER BY created_at DESC LIMIT 25",
        [companyId],
      ),
    ]);
    const nextParties = [
      ...customers.map((row) => mapParty(row, 'customer')),
      ...suppliers.map((row) => mapParty(row, 'supplier')),
    ];
    setParties(nextParties);
    setTransferHistory(historyRows.map(parseHistory).filter(Boolean) as TransferHistoryRow[]);
    if (!firstParty && nextParties[0]) {
      setFirstParty(nextParties[0]);
      setFirstQuery(nextParties[0].name);
    }
    if (!secondParty && nextParties[1]) {
      setSecondParty(nextParties[1]);
      setSecondQuery(nextParties[1].name);
    }
  }, [companyId, firstParty, secondParty]);

  useFocusEffect(
    useCallback(() => {
      void loadTransferData();
    }, [loadTransferData]),
  );

  const filteredParties = useMemo(() => {
    const query = (activeDropdown === 'first' ? firstQuery : secondQuery).trim().toLowerCase();
    if (!query) return parties;
    return parties.filter((party) => party.name.toLowerCase().includes(query) || party.type.includes(query));
  }, [activeDropdown, firstQuery, secondQuery]);

  const firstAmountNumber = parseFloat(firstAmount) || 0;
  const secondAmountNumber = parseFloat(secondAmount) || 0;
  const paidAmount = firstDirection === 'paid' ? firstAmountNumber : secondAmountNumber;
  const receivedAmount = firstDirection === 'received' ? firstAmountNumber : secondAmountNumber;

  const validationMessage = useMemo(() => {
    if (!firstParty || !secondParty || !firstQuery.trim() || !secondQuery.trim()) return t('party_transfer.validation.parties_required');
    if (firstParty.id === secondParty.id) return t('party_transfer.validation.same_party');
    if (firstAmountNumber <= 0 || secondAmountNumber <= 0) return t('party_transfer.validation.amount_required');
    if (firstDirection === secondDirection) return t('party_transfer.validation.opposite_required');
    if (Math.abs(paidAmount - receivedAmount) > 0.009) return t('party_transfer.validation.amounts_match');
    return '';
  }, [firstAmountNumber, firstDirection, firstParty, firstQuery, paidAmount, receivedAmount, secondAmountNumber, secondDirection, secondParty, secondQuery, t]);

  const setFirstType = (direction: Direction) => {
    setFirstDirection(direction);
    setSecondDirection(direction === 'paid' ? 'received' : 'paid');
  };

  const setSecondType = (direction: Direction) => {
    setSecondDirection(direction);
    setFirstDirection(direction === 'paid' ? 'received' : 'paid');
  };

  const selectParty = (side: 'first' | 'second', party: Party) => {
    if (side === 'first') {
      setFirstParty(party);
      setFirstQuery(party.name);
    } else {
      setSecondParty(party);
      setSecondQuery(party.name);
    }
    setActiveDropdown(null);
  };

  const resetEntry = () => {
    setTransferDate(formatInputDate(new Date()));
    setFirstAmount('0');
    setSecondAmount('0');
    setNotes('');
  };

  const saveTransfer = async (keepOpen: boolean) => {
    if (validationMessage) {
      Alert.alert('Party transfer', validationMessage);
      return;
    }
    if (!companyId || !firstParty || !secondParty) return;
    const amount = paidAmount;
    const now = nowIso();
    const transferId = createId('party_transfer');
    const fromParty = firstDirection === 'paid' ? firstParty : secondParty;
    const toParty = firstDirection === 'received' ? firstParty : secondParty;
    const dateIso = parseInputDate(transferDate).toISOString();

    try {
      await runInTransaction(async (db) => {
        const updates: Array<{ party: Party; direction: Direction }> = [
          { party: firstParty, direction: firstDirection },
          { party: secondParty, direction: secondDirection },
        ];
        for (const item of updates) {
          const table = item.party.type === 'customer' ? 'customers' : 'suppliers';
          const delta = item.direction === 'received' ? amount : -amount;
          await db.runAsync(
            `UPDATE ${table} SET current_balance = current_balance + ?, updated_at = ?, version = version + 1 WHERE company_id = ? AND id = ?`,
            delta,
            now,
            companyId,
            item.party.id,
          );
        }
        await db.runAsync(
          `INSERT INTO activity_logs (id, company_id, user_id, entity_type, entity_id, action, message, metadata, created_at)
           VALUES (?, ?, ?, 'party_transfer', ?, 'create', ?, ?, ?)`,
          createId('activity'),
          companyId,
          userId ?? null,
          transferId,
          `Transferred ${amount} from ${fromParty.name} to ${toParty.name}.`,
          JSON.stringify({
            transferId,
            fromId: fromParty.id,
            fromName: fromParty.name,
            toId: toParty.id,
            toName: toParty.name,
            amount,
            transferDate: dateIso,
            notes,
          }),
          now,
        );
      });
      await loadTransferData();
      resetEntry();
      if (!keepOpen) navigation.goBack();
    } catch (error) {
      Alert.alert('Party transfer', error instanceof Error ? error.message : 'Could not save transfer.');
    }
  };

  const renderPartyDropdown = (side: 'first' | 'second') => {
    if (activeDropdown !== side) return null;

    return (
      <View style={styles.partyDropdown}>
        <View style={styles.dropdownHeader}>
          <Text style={styles.dropdownTitle} allowFontScaling={false}>{t('party_transfer.saved_parties')}</Text>
          <TouchableOpacity activeOpacity={0.75} onPress={() => navigation.navigate('AddParty')}>
            <Text style={styles.addPartyText} allowFontScaling={false}>{t('party_transfer.add_new_party')}</Text>
          </TouchableOpacity>
        </View>

        {filteredParties.map((party) => (
          <TouchableOpacity key={party.id} style={styles.partyRow} activeOpacity={0.75} onPress={() => selectParty(side, party)}>
            <View style={styles.partyRowInfo}>
              <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{party.name}</Text>
              <Text style={styles.partyMeta} allowFontScaling={false}>
                {t(`party_transfer.${party.type}`)} · {money(party.balance)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#9BA1AA" />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  const renderDirectionToggle = (direction: Direction, onSelect: (value: Direction) => void) => (
    <View style={styles.toggleWrap}>
      <TouchableOpacity
        style={[styles.toggleOption, direction === 'received' && styles.receivedOption]}
        activeOpacity={0.8}
        onPress={() => onSelect('received')}
      >
        <Text style={[styles.toggleText, direction === 'received' && styles.activeToggleText]} allowFontScaling={false}>
          {t('party_transfer.received')}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.toggleOption, direction === 'paid' && styles.paidOption]}
        activeOpacity={0.8}
        onPress={() => onSelect('paid')}
      >
        <Text style={[styles.toggleText, direction === 'paid' && styles.activeToggleText]} allowFontScaling={false}>
          {t('party_transfer.paid')}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderTransferBlock = (
    side: 'first' | 'second',
    query: string,
    onQueryChange: (text: string) => void,
    direction: Direction,
    onDirectionChange: (value: Direction) => void,
    amount: string,
    onAmountChange: (text: string) => void,
  ) => (
    <View style={[styles.transferBlock, side === 'first' ? styles.firstBlock : styles.secondBlock]}>
      <View style={styles.partyFieldWrap}>
        <Text style={styles.floatingLabel} allowFontScaling={false}>{t('party_transfer.party_required')}</Text>
        <TextInput
          style={[styles.partyInput, activeDropdown === side && styles.activeInput]}
          value={query}
          onChangeText={(text) => {
            onQueryChange(text);
            setActiveDropdown(side);
            if (side === 'first') {
              setFirstParty(null);
            } else {
              setSecondParty(null);
            }
          }}
          onFocus={() => setActiveDropdown(side)}
          placeholder={t('party_transfer.party_required')}
          placeholderTextColor="#8E94A3"
          allowFontScaling={false}
        />
        <TouchableOpacity style={styles.chevronButton} activeOpacity={0.75} onPress={() => setActiveDropdown(activeDropdown === side ? null : side)}>
          <Ionicons name="chevron-down" size={23} color="#8B929E" />
        </TouchableOpacity>
        {renderPartyDropdown(side)}
      </View>

      <View style={styles.transferRow}>
        {renderDirectionToggle(direction, onDirectionChange)}

        <View style={styles.amountWrap}>
          <Text style={[styles.floatingLabel, styles.amountFloatingLabel]} allowFontScaling={false}>{t('party_transfer.amount')}</Text>
          <TextInput
            style={[styles.amountInput, amount.length > 0 && styles.amountInputActive]}
            value={amount}
            onChangeText={onAmountChange}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor="#8E94A3"
            returnKeyType="done"
            allowFontScaling={false}
          />
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.keyboardView} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
            {t('party_transfer.title')}
          </Text>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.dateBar}>
            <Text style={styles.dateLabel} allowFontScaling={false}>{t('party_transfer.date')}:</Text>
            <TextInput
              style={styles.dateInput}
              value={transferDate}
              onChangeText={setTransferDate}
              allowFontScaling={false}
            />
            <Ionicons name="chevron-down" size={18} color="#8E94A3" />
            <View style={styles.dateDivider} />
            <Ionicons name="calendar-outline" size={21} color="#8E94A3" />
          </View>

          {renderTransferBlock('first', firstQuery, setFirstQuery, firstDirection, setFirstType, firstAmount, setFirstAmount)}
          {renderTransferBlock('second', secondQuery, setSecondQuery, secondDirection, setSecondType, secondAmount, setSecondAmount)}

          <View style={[styles.validationBox, validationMessage ? styles.validationError : styles.validationSuccess]}>
            <Ionicons name={validationMessage ? 'alert-circle-outline' : 'checkmark-circle-outline'} size={19} color={validationMessage ? '#E65A45' : '#16A373'} />
            <Text style={[styles.validationText, validationMessage ? styles.validationTextError : styles.validationTextSuccess]} allowFontScaling={false}>
              {validationMessage || t('party_transfer.validation.ready', { amount: money(paidAmount) })}
            </Text>
          </View>

          <View style={styles.attachmentSection}>
            <View style={styles.noteImageRow}>
              <View style={styles.noteBox}>
                <TextInput
                  style={styles.noteInput}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder={t('party_transfer.add_note_placeholder')}
                  placeholderTextColor="#777D88"
                  multiline
                  textAlignVertical="top"
                  allowFontScaling={false}
                />
              </View>

              <TouchableOpacity
                style={styles.imageBox}
                activeOpacity={0.75}
                onPress={() => Alert.alert('Offline attachment', 'Image attachments are not saved yet in this offline build. The party transfer itself will still be saved locally.')}
              >
                <Ionicons name="add-circle" size={20} color="#0A83D8" style={styles.imagePlus} />
                <Ionicons name="image-outline" size={42} color="#B9BDC8" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.historySection}>
            <Text style={styles.historyTitle} allowFontScaling={false}>Transfer History</Text>
            {transferHistory.length ? transferHistory.map((transfer) => (
              <View key={transfer.id} style={styles.historyCard}>
                <View style={styles.historyNames}>
                  <Text style={styles.historyName} numberOfLines={1} allowFontScaling={false}>{transfer.from}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#8A91A0" />
                  <Text style={styles.historyName} numberOfLines={1} allowFontScaling={false}>{transfer.to}</Text>
                </View>
                <View style={styles.historyRight}>
                  <Text style={styles.historyAmount} allowFontScaling={false}>{money(transfer.amount)}</Text>
                  <Text style={styles.historyDate} allowFontScaling={false}>{transfer.date}</Text>
                </View>
              </View>
            )) : (
              <View style={styles.emptyHistory}>
                <Text style={styles.emptyHistoryText} allowFontScaling={false}>No saved party transfers yet.</Text>
              </View>
            )}
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity style={styles.saveNewButton} activeOpacity={0.8} onPress={() => { void saveTransfer(true); }}>
            <Text style={styles.saveNewText} allowFontScaling={false}>{t('party_transfer.save_new')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.saveButton, !!validationMessage && styles.saveButtonDisabled]} activeOpacity={0.8} onPress={() => { void saveTransfer(false); }}>
            <Text style={styles.saveText} allowFontScaling={false}>{t('common.save')}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
  content: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  contentInner: {
    paddingBottom: 92,
  },
  dateBar: {
    height: 54,
    backgroundColor: '#F7F7F8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECEF',
  },
  dateLabel: {
    color: '#8E94A3',
    fontSize: 15,
    fontWeight: '800',
    marginRight: 8,
  },
  dateInput: {
    color: '#636A78',
    fontSize: 16,
    fontWeight: '800',
    padding: 0,
    minWidth: 116,
  },
  dateDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E1E4E8',
    marginLeft: 22,
    marginRight: 18,
  },
  transferBlock: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 30,
    paddingTop: 38,
    paddingBottom: 26,
    zIndex: 2,
  },
  firstBlock: {
    zIndex: 5,
  },
  secondBlock: {
    marginTop: 12,
    zIndex: 3,
  },
  partyFieldWrap: {
    position: 'relative',
    zIndex: 6,
  },
  floatingLabel: {
    position: 'absolute',
    top: -10,
    left: 20,
    zIndex: 2,
    backgroundColor: COLORS.white,
    paddingHorizontal: 5,
    color: '#6F7582',
    fontSize: 13,
    fontWeight: '800',
  },
  partyInput: {
    height: 56,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    paddingLeft: 22,
    paddingRight: 54,
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '800',
    backgroundColor: COLORS.white,
  },
  activeInput: {
    borderColor: '#087EA3',
    borderWidth: 2,
  },
  chevronButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 54,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partyDropdown: {
    position: 'absolute',
    top: 58,
    left: 0,
    right: 0,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E5EA',
    shadowColor: '#000',
    shadowOpacity: 0.13,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    overflow: 'hidden',
    zIndex: 20,
  },
  dropdownHeader: {
    minHeight: 46,
    backgroundColor: '#F3F6F8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  dropdownTitle: {
    flex: 1,
    color: '#6E7480',
    fontSize: 13,
    fontWeight: '800',
  },
  addPartyText: {
    color: '#087EA3',
    fontSize: 13,
    fontWeight: '800',
  },
  partyRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: '#EFF2F5',
  },
  partyRowInfo: {
    flex: 1,
    minWidth: 0,
  },
  partyName: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
  },
  partyMeta: {
    color: '#8A91A0',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
  transferRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    marginTop: 34,
  },
  toggleWrap: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EEEFF1',
    flexDirection: 'row',
    padding: 3,
  },
  toggleOption: {
    flex: 1,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receivedOption: {
    backgroundColor: '#12B886',
  },
  paidOption: {
    backgroundColor: '#F05A45',
  },
  toggleText: {
    color: '#9BA1AA',
    fontSize: 14,
    fontWeight: '800',
  },
  activeToggleText: {
    color: COLORS.white,
  },
  amountWrap: {
    width: 150,
    position: 'relative',
  },
  amountFloatingLabel: {
    left: 16,
  },
  amountInput: {
    height: 58,
    borderWidth: 1,
    borderColor: '#9BA1AA',
    borderRadius: 6,
    paddingHorizontal: 16,
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '800',
    backgroundColor: COLORS.white,
  },
  amountInputActive: {
    borderColor: '#087EA3',
    borderWidth: 2,
  },
  validationBox: {
    marginHorizontal: 30,
    marginTop: 14,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  validationError: {
    backgroundColor: '#FFF0ED',
    borderWidth: 1,
    borderColor: '#FFD3CA',
  },
  validationSuccess: {
    backgroundColor: '#EAF8F1',
    borderWidth: 1,
    borderColor: '#C4EEDB',
  },
  validationText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  validationTextError: {
    color: '#D94832',
  },
  validationTextSuccess: {
    color: '#128A64',
  },
  attachmentSection: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    paddingHorizontal: 30,
    paddingVertical: 30,
  },
  noteImageRow: {
    flexDirection: 'row',
    gap: 30,
  },
  noteBox: {
    flex: 1,
    minHeight: 118,
    borderWidth: 1,
    borderColor: '#B3B7C0',
    borderRadius: 7,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  noteInput: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '700',
    padding: 0,
  },
  imageBox: {
    width: 110,
    minHeight: 118,
    borderWidth: 1,
    borderColor: '#B3B7C0',
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlus: {
    position: 'absolute',
    top: 34,
    left: 36,
    zIndex: 2,
  },
  historySection: {
    marginTop: 14,
    backgroundColor: COLORS.white,
    paddingHorizontal: 30,
    paddingVertical: 24,
  },
  historyTitle: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 12,
  },
  historyCard: {
    minHeight: 64,
    borderRadius: 10,
    backgroundColor: '#F6F8FA',
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  historyNames: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyName: {
    maxWidth: 92,
    color: COLORS.textDark,
    fontSize: 13,
    fontWeight: '900',
  },
  historyRight: {
    alignItems: 'flex-end',
  },
  emptyHistory: {
    minHeight: 56,
    borderRadius: 10,
    backgroundColor: '#F6F8FA',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  emptyHistoryText: {
    color: '#8A91A0',
    fontSize: 12,
    fontWeight: '800',
  },
  historyAmount: {
    color: '#087EA3',
    fontSize: 13,
    fontWeight: '900',
  },
  historyDate: {
    color: '#8A91A0',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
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
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '800',
  },
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A83D8',
  },
  saveButtonDisabled: {
    backgroundColor: '#8DBDE5',
  },
  saveText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '800',
  },
});
