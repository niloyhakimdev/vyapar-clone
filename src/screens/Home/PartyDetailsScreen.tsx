import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { DbRow } from '../../repositories/BaseRepository';
import { repositories } from '../../repositories/Repositories';
import { useAuthStore } from '../../store/useAuthStore';
import TransactionActionModal from '../../components/TransactionActionModal';
import { exportAndPrintReport, exportAndShareReport, showOfflineOnlyMessage } from '../../services/ActionService';
import { getPartyLedger, type RecentTransactionRow } from '../../services/ReportService';

type TxnKind = 'payment_in' | 'sale' | 'purchase' | 'sale_return' | 'purchase_return' | 'payment_out' | 'sale_order' | 'purchase_order' | 'estimate' | 'delivery_note';
type BalanceKey = 'unused' | 'balance';
type StatusKey = 'paid' | 'partial' | 'unadjusted';

type PartyTransaction = {
  id: string;
  type: TxnKind;
  invoiceNo: string;
  date: string;
  total: string;
  balanceKey: BalanceKey;
  balance: string;
  status: StatusKey;
};

type PartyKind = 'customer' | 'supplier';
type PartyDetailsData = {
  id: string;
  kind: PartyKind;
  name: string;
  phone: string;
  email?: string;
  address: string;
  balance: number;
  balanceType: 'receivable' | 'payable' | 'zero';
};

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function mapStoredParty(row: DbRow, kind: PartyKind): PartyDetailsData {
  const signedBalance = Number(row.current_balance ?? row.opening_balance ?? 0) || 0;
  return {
    id: String(row.id),
    kind,
    name: String(row.name ?? 'Unnamed Party'),
    phone: String(row.phone ?? ''),
    email: row.email ? String(row.email) : undefined,
    address: String(row.address ?? ''),
    balance: Math.abs(signedBalance),
    balanceType: signedBalance === 0 ? 'zero' : signedBalance < 0 || kind === 'supplier' ? 'payable' : 'receivable',
  };
}

const getStatusColor = (status: StatusKey) => {
  if (status === 'paid') return { bg: '#E6F8EF', text: '#15996D' };
  if (status === 'partial') return { bg: '#FFF1D8', text: '#B7791F' };
  return { bg: '#EEF2F8', text: '#667085' };
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normalizeTransactionType(row: RecentTransactionRow): TxnKind {
  if (row.kind === 'payment') return row.direction === 'out' ? 'payment_out' : 'payment_in';
  const supported: TxnKind[] = ['sale', 'purchase', 'sale_return', 'purchase_return', 'sale_order', 'purchase_order', 'estimate', 'delivery_note'];
  return supported.includes(row.type as TxnKind) ? row.type as TxnKind : 'sale';
}

function mapPartyTransactions(rows: RecentTransactionRow[]) {
  let balance = 0;
  const chronological = [...rows].reverse().map((row) => {
    const amount = Number(row.amount ?? 0);
    balance += row.direction === 'out' ? -amount : amount;
    return {
      id: row.id,
      type: normalizeTransactionType(row),
      invoiceNo: row.title || row.type,
      date: formatDate(row.date),
      total: money(amount),
      balanceKey: 'balance',
      balance: money(balance),
      status: row.status === 'paid' ? 'paid' : row.status === 'partial' ? 'partial' : 'unadjusted',
    } satisfies PartyTransaction;
  });
  return chronological.reverse();
}

export default function PartyDetailsScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const routeParty = route?.params?.party as PartyDetailsData | undefined;
  const partyId = route?.params?.partyId ? String(route.params.partyId) : '';
  const routePartyKind = route?.params?.partyKind as PartyKind | undefined;
  const [party, setParty] = useState<PartyDetailsData | null>(routeParty ?? null);
  const [moreVisible, setMoreVisible] = useState(false);
  const [quickActionVisible, setQuickActionVisible] = useState(false);
  const [transactions, setTransactions] = useState<PartyTransaction[]>([]);
  const [transactionQuery, setTransactionQuery] = useState('');
  const isSupplier = party?.kind === 'supplier';

  useEffect(() => {
    let mounted = true;
    const loadParty = async () => {
      if (routeParty) {
        setParty(routeParty);
        return;
      }
      if (!companyId || !partyId) return;
      const kinds: PartyKind[] = routePartyKind ? [routePartyKind] : ['customer', 'supplier'];
      for (const kind of kinds) {
        const repository = kind === 'customer' ? repositories.customers : repositories.suppliers;
        const row = await repository.findById(partyId);
        if (row && String(row.company_id) === companyId && Number(row.is_deleted ?? 0) === 0) {
          if (mounted) setParty(mapStoredParty(row, kind));
          return;
        }
      }
    };
    void loadParty();
    return () => {
      mounted = false;
    };
  }, [companyId, partyId, routeParty, routePartyKind]);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!companyId || !partyId) {
        setTransactions([]);
        return undefined;
      }
      getPartyLedger(companyId, partyId)
        .then((rows) => {
          if (mounted) setTransactions(mapPartyTransactions(rows));
        })
        .catch(() => {
          if (mounted) setTransactions([]);
        });
      return () => {
        mounted = false;
      };
    }, [companyId, partyId]),
  );

  const partyPayload = {
    id: party?.id ?? partyId,
    name: party?.name ?? route?.params?.partyName ?? 'Party',
    balance: party?.balance ?? 0,
    due: party?.balance ?? 0,
  };

  const filteredTransactions = useMemo(() => {
    const query = transactionQuery.trim().toLowerCase();
    if (!query) return transactions;
    return transactions.filter((item) =>
      [item.invoiceNo, item.date, item.total, item.balance, item.type].some((value) => value.toLowerCase().includes(query)),
    );
  }, [transactionQuery, transactions]);

  const openSaleInvoice = () => {
    navigation.navigate('SaleInvoice', {
      customer: partyPayload,
    });
  };

  const openPaymentIn = () => {
    navigation.navigate('PaymentIn', {
      customer: partyPayload,
    });
  };

  const openPaymentOut = () => {
    navigation.navigate('PaymentOut', {
      supplier: partyPayload,
    });
  };

  const openCreditNote = () => {
    navigation.navigate('CreditNote', {
      customer: partyPayload,
    });
  };

  const openSaleOrder = () => {
    navigation.navigate('SaleOrder', {
      documentType: 'sale_order',
      customer: partyPayload,
    });
  };

  const openEstimateQuotation = () => {
    navigation.navigate('EstimateQuotation', {
      customer: partyPayload,
    });
  };

  const openDeliveryNote = () => {
    navigation.navigate('DeliveryNote', {
      customer: partyPayload,
    });
  };

  const openPurchase = () => {
    navigation.navigate('Purchase', {
      supplier: partyPayload,
    });
  };

  const openDebitNote = () => {
    navigation.navigate('DebitNote', {
      supplier: partyPayload,
    });
  };

  const openPurchaseOrder = () => {
    navigation.navigate('PurchaseOrder', {
      supplier: partyPayload,
    });
  };

  const openExpense = () => {
    navigation.navigate('Expense');
  };

  const openPartyTransfer = () => {
    navigation.navigate('PartyTransfer');
  };

  const handleQuickAction = (action: string) => {
    if (action === 'sale_invoice') {
      openSaleInvoice();
    } else if (action === 'payment_in') {
      openPaymentIn();
    } else if (action === 'payment_out') {
      openPaymentOut();
    } else if (action === 'sale_return') {
      openCreditNote();
    } else if (action === 'sale_order') {
      openSaleOrder();
    } else if (action === 'estimate') {
      openEstimateQuotation();
    } else if (action === 'delivery_note') {
      openDeliveryNote();
    } else if (action === 'purchase') {
      openPurchase();
    } else if (action === 'purchase_return') {
      openDebitNote();
    } else if (action === 'purchase_order') {
      openPurchaseOrder();
    } else if (action === 'expense') {
      openExpense();
    } else if (action === 'party_transfer') {
      openPartyTransfer();
    }
  };

  const openStatement = () => {
    navigation.navigate('PartyStatement', { partyId: party?.id ?? partyId, partyName: party?.name ?? route?.params?.partyName });
  };

  const openLedger = () => {
    navigation.navigate('PartyLedger', { partyId: party?.id ?? partyId, partyName: party?.name ?? route?.params?.partyName });
  };

  const openWhatsApp = async () => {
    if (!party?.phone) {
      showOfflineOnlyMessage('Add phone number first');
      return;
    }
    await Linking.openURL(`https://wa.me/${party.phone.replace(/[^\d]/g, '')}`);
  };

  const renderTransaction = ({ item }: { item: PartyTransaction }) => {
    const statusColor = getStatusColor(item.status);

    return (
      <View style={styles.transactionCard}>
        <View style={styles.transactionHeader}>
          <View style={styles.transactionTitleWrap}>
            <Text style={styles.transactionTitle} numberOfLines={1} allowFontScaling={false}>
              {t(`transactions.types.${item.type}`)}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
              <Text style={[styles.statusText, { color: statusColor.text }]} allowFontScaling={false}>
                {t(`party_details.status.${item.status}`)}
              </Text>
            </View>
          </View>

          <View style={styles.invoiceBlock}>
            <Text style={styles.invoiceNo} allowFontScaling={false}>{item.invoiceNo}</Text>
            <Text style={styles.dateText} allowFontScaling={false}>{item.date}</Text>
          </View>
        </View>

        <View style={styles.transactionFooter}>
          <View style={styles.amountCol}>
            <Text style={styles.cardLabel} allowFontScaling={false}>{t('transactions.total')}</Text>
            <Text style={styles.cardAmount} numberOfLines={1} allowFontScaling={false}>{item.total}</Text>
          </View>

          <View style={styles.amountCol}>
            <Text style={styles.cardLabel} allowFontScaling={false}>{t(`transactions.${item.balanceKey}`)}</Text>
            <Text style={styles.cardAmount} numberOfLines={1} allowFontScaling={false}>{item.balance}</Text>
          </View>

          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.iconTap} onPress={() => { void exportAndPrintReport('party_ledgers'); }}>
              <Ionicons name="print-outline" size={20} color="#8E94A3" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconTap} onPress={() => { void exportAndShareReport('party_ledgers', 'pdf'); }}>
              <Ionicons name="arrow-redo-outline" size={21} color="#8E94A3" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconTap} onPress={() => setMoreVisible(true)}>
              <Ionicons name="ellipsis-vertical" size={20} color="#8E94A3" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {t('party_details.title')}
        </Text>
        <TouchableOpacity
          style={styles.headerIcon}
          onPress={() =>
            navigation.navigate('AddParty', {
              mode: 'edit',
              party: {
                id: party?.id,
                kind: party?.kind,
                name: party?.name ?? 'Party',
                phone: party?.phone ?? '',
                openingBalance: String(party?.balance ?? 0),
                balanceType: party?.balanceType === 'payable' ? 'payable' : 'receivable',
                billingAddress: party?.address ?? '',
                email: party?.email ?? '',
              },
            })
          }
        >
          <Ionicons name="pencil-outline" size={22} color="#667085" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} onPress={() => setMoreVisible(true)}>
          <Ionicons name="ellipsis-vertical" size={22} color="#667085" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        renderItem={renderTransaction}
        ListEmptyComponent={
          <View style={styles.emptyTransactions}>
            <Ionicons name="document-text-outline" size={30} color="#087EA3" />
            <Text style={styles.emptyTransactionsTitle} allowFontScaling={false}>No transactions yet</Text>
            <Text style={styles.emptyTransactionsText} allowFontScaling={false}>Sales, purchases, and payments for this party will appear here.</Text>
          </View>
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <View style={styles.summaryCard}>
              <View style={styles.summaryTop}>
                <View style={styles.partyInfo}>
                  <Text style={styles.partyName} numberOfLines={1} allowFontScaling={false}>{party?.name ?? route?.params?.partyName ?? 'Party'}</Text>
                  <TouchableOpacity>
                    <Text style={styles.addPhone} allowFontScaling={false}>{party?.phone || t('party_details.add_phone')}</Text>
                  </TouchableOpacity>
                  <View style={styles.partyTypeBadge}>
                    <Text style={styles.partyTypeText} allowFontScaling={false}>{isSupplier ? t('party_details.supplier') : t('party_details.customer')}</Text>
                  </View>
                </View>

                <View style={styles.balanceInfo}>
                  <View style={styles.payableRow}>
                    <View style={styles.payableIcon}>
                      <Ionicons name="arrow-up" size={13} color="#D13D65" />
                    </View>
                    <Text style={styles.payableText} numberOfLines={1} allowFontScaling={false}>
                      {party?.balanceType === 'receivable' ? t('party_details.receivable') : t('party_details.payable')}: {money(party?.balance ?? 0)}
                    </Text>
                  </View>
                  <Text style={styles.creditLimit} allowFontScaling={false}>
                    {t('party_details.no_credit_limit')}
                  </Text>
                </View>
              </View>

              <View style={styles.summaryActions}>
                <TouchableOpacity style={[styles.summaryButton, styles.disabledButton]} activeOpacity={0.75} onPress={() => showOfflineOnlyMessage('Payment reminder')}>
                  <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#B9BEC9" />
                  <Text style={styles.disabledButtonText} numberOfLines={1} allowFontScaling={false}>
                    {t('party_details.send_reminder')}
                  </Text>
                </TouchableOpacity>

                <View style={styles.summaryDivider} />

                <TouchableOpacity style={styles.summaryButton} activeOpacity={0.75} onPress={openStatement}>
                  <MaterialCommunityIcons name="file-send-outline" size={18} color="#0078B8" />
                  <Text style={styles.statementButtonText} numberOfLines={1} allowFontScaling={false}>
                    {t('party_details.send_statement')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.searchCard}>
              <Ionicons name="search-outline" size={25} color="#0078B8" />
              <TextInput
                style={styles.searchInput}
                value={transactionQuery}
                onChangeText={setTransactionQuery}
                placeholder={t('party_details.search_transactions')}
                placeholderTextColor="#9EA3AD"
                allowFontScaling={false}
              />
              <View style={styles.searchDivider} />
              <TouchableOpacity style={styles.filterButton} onPress={() => setTransactionQuery('')}>
                <Ionicons name="filter-outline" size={23} color="#0078B8" />
              </TouchableOpacity>
            </View>
          </>
        }
      />

      <View style={styles.bottomBar}>
        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.primary }]} onPress={isSupplier ? openPaymentOut : openPaymentIn}>
          <Text style={styles.btnText} numberOfLines={1} allowFontScaling={false}>
            {isSupplier ? t('party_details.pay_supplier') : t('home.take_payment')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.centerBtn} activeOpacity={0.85} onPress={() => setQuickActionVisible(true)}>
          <Ionicons name="add" size={32} color={COLORS.primary} />
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.secondary }]} onPress={isSupplier ? openPurchase : openSaleInvoice}>
          <Text style={styles.btnText} numberOfLines={1} allowFontScaling={false}>
            {isSupplier ? t('party_details.add_purchase') : t('home.add_sale')}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal visible={moreVisible} transparent animationType="fade" onRequestClose={() => setMoreVisible(false)}>
        <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={() => setMoreVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.moreSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>{t('party_details.more_actions')}</Text>
                <TouchableOpacity style={styles.sheetClose} onPress={() => setMoreVisible(false)}>
                  <Ionicons name="close" size={27} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.moreAction} onPress={() => { void openWhatsApp(); }}>
                <Ionicons name="logo-whatsapp" size={24} color="#19B978" />
                <Text style={styles.moreActionText} allowFontScaling={false}>{t('party_details.chat_whatsapp')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.moreAction} onPress={() => { void exportAndShareReport('party_ledgers', 'pdf'); }}>
                <MaterialCommunityIcons name="file-pdf-box" size={27} color="#E44848" />
                <Text style={styles.moreActionText} allowFontScaling={false}>{t('party_details.send_pdf')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.moreAction} onPress={openLedger}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={25} color="#424854" />
                <Text style={styles.moreActionText} allowFontScaling={false}>{t('party_details.party_statement')}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      <TransactionActionModal visible={quickActionVisible} onClose={() => setQuickActionVisible(false)} onAction={handleQuickAction} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#EAF6FF',
  },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#DDECF7',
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
    fontWeight: '700',
    marginLeft: 4,
  },
  content: {
    padding: 10,
    paddingBottom: 118,
  },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D7E7F2',
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    overflow: 'hidden',
  },
  summaryTop: {
    flexDirection: 'row',
    padding: 16,
  },
  partyInfo: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  partyName: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
  },
  addPhone: {
    color: '#0078B8',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  partyTypeBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#EEF7FF',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginTop: 10,
  },
  partyTypeText: {
    color: '#2379B8',
    fontSize: 11,
    fontWeight: '700',
  },
  balanceInfo: {
    flex: 1.15,
    alignItems: 'flex-end',
  },
  payableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
  },
  payableIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FDECF3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },
  payableText: {
    color: '#C93663',
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  creditLimit: {
    color: COLORS.textDark,
    fontSize: 12,
    marginTop: 8,
  },
  summaryActions: {
    minHeight: 58,
    borderTopWidth: 1,
    borderTopColor: '#EFF3F6',
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryButton: {
    flex: 1,
    minWidth: 0,
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  disabledButton: {
    opacity: 0.8,
  },
  disabledButtonText: {
    color: '#B9BEC9',
    fontSize: 14,
    fontWeight: '700',
  },
  statementButtonText: {
    color: '#0078B8',
    fontSize: 14,
    fontWeight: '700',
  },
  summaryDivider: {
    width: 1,
    height: 34,
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#BFC8D2',
  },
  searchCard: {
    height: 56,
    marginTop: 12,
    marginBottom: 10,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2EDF5',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    elevation: 1,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 14,
    paddingHorizontal: 10,
  },
  searchDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E5EAF0',
  },
  filterButton: {
    width: 52,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTransactions: {
    minHeight: 220,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E0ECF5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyTransactionsTitle: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 10,
  },
  emptyTransactionsText: {
    color: '#7D8492',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 6,
  },
  transactionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E0ECF5',
    padding: 14,
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.12,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  transactionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  transactionTitleWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  transactionTitle: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  statusBadge: {
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  invoiceBlock: {
    alignItems: 'flex-end',
  },
  invoiceNo: {
    color: '#7D8492',
    fontSize: 12,
    fontWeight: '700',
  },
  dateText: {
    color: '#7D8492',
    fontSize: 12,
    marginTop: 8,
  },
  transactionFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 30,
  },
  amountCol: {
    width: '31%',
    paddingRight: 8,
  },
  cardLabel: {
    color: '#8A8F9A',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  cardAmount: {
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '700',
  },
  cardActions: {
    flex: 1,
    minWidth: 96,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
  },
  iconTap: {
    width: 26,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actionBtn: {
    flex: 1,
    maxWidth: '38%',
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  centerBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  btnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: 'bold',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  moreSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: 22,
    paddingBottom: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F4',
  },
  sheetTitle: {
    color: COLORS.textDark,
    fontSize: 19,
    fontWeight: '800',
  },
  sheetClose: {
    width: 38,
    height: 38,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  moreAction: {
    height: 62,
    paddingHorizontal: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F3',
  },
  moreActionText: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '700',
  },
});
