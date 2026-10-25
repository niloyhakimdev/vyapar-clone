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
import { calculatePartyLedgerEntry, getPartyLedger, reconcilePartyBalance, type RecentTransactionRow } from '../../services/ReportService';

type TxnKind = 'payment_in' | 'sale' | 'purchase' | 'sale_return' | 'purchase_return' | 'payment_out' | 'sale_order' | 'purchase_order' | 'estimate' | 'delivery_note';
type BalanceKey = 'unused' | 'balance';
type StatusKey = 'paid' | 'partial' | 'unadjusted';

type PartyTransaction = {
  id: string;
  rawId: string;
  kind: 'invoice' | 'payment' | 'expense' | 'cash';
  type: TxnKind;
  invoiceNo: string;
  date: string;
  total: string;
  balanceKey: BalanceKey;
  balance: string;
  status: StatusKey;
  paidAmount?: string;
  balanceDue?: string;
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
  creditLimit?: number;
};

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function mapStoredParty(row: DbRow, kind: PartyKind): PartyDetailsData {
  const signedBalance = Number(row.current_balance ?? row.opening_balance ?? 0) || 0;
  const balanceType =
    signedBalance === 0
      ? 'zero'
      : kind === 'supplier'
      ? signedBalance > 0
        ? 'payable'
        : 'receivable'
      : signedBalance > 0
      ? 'receivable'
      : 'payable';
  return {
    id: String(row.id),
    kind,
    name: String(row.name ?? 'Unnamed Party'),
    phone: String(row.phone ?? ''),
    email: row.email ? String(row.email) : undefined,
    address: String(row.address ?? ''),
    balance: Math.abs(signedBalance),
    balanceType,
    creditLimit: Number(row.credit_limit ?? 0) || 0,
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

function mapPartyTransactions(
  rows: RecentTransactionRow[],
  kind: PartyKind = 'customer',
  openingBalance = 0,
) {
  let runningBalance = openingBalance;
  const chronological = [...rows].reverse().map((row) => {
    const amount = Number(row.amount ?? 0);
    const { delta } = calculatePartyLedgerEntry(row, kind);
    runningBalance += delta;
    return {
      id: `${row.kind}-${row.id}`,
      rawId: row.id,
      kind: row.kind,
      type: normalizeTransactionType(row),
      invoiceNo: row.title || row.type,
      date: formatDate(row.date),
      total: money(amount),
      paidAmount: row.paid_amount && Number(row.paid_amount) > 0 ? money(Number(row.paid_amount)) : undefined,
      balanceDue: row.balance_due !== undefined ? money(Number(row.balance_due)) : undefined,
      balanceKey: 'balance',
      balance: money(Math.abs(runningBalance)),
      status: (row.status === 'paid' ? 'paid' : row.status === 'partial' ? 'partial' : 'unadjusted') as StatusKey,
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
  type PartyTxnFilterKey = 'all' | 'sale' | 'purchase' | 'payment' | 'return' | 'due';
  const [partyTxnFilter, setPartyTxnFilter] = useState<PartyTxnFilterKey>('all');
  const [txnFilterModalVisible, setTxnFilterModalVisible] = useState(false);
  const isSupplier = party?.kind === 'supplier';

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!companyId || !partyId) {
        setTransactions([]);
        return undefined;
      }

      const loadData = async () => {
        try {
          await reconcilePartyBalance(companyId, partyId);

          const kinds: PartyKind[] = routePartyKind
            ? [routePartyKind, routePartyKind === 'customer' ? 'supplier' : 'customer']
            : ['customer', 'supplier'];
          let freshParty: PartyDetailsData | null = null;
          let actualKind: PartyKind = routePartyKind || 'customer';
          let initialOpeningBalance = 0;

          for (const kind of kinds) {
            const repository = kind === 'customer' ? repositories.customers : repositories.suppliers;
            const row = await repository.findById(partyId);
            if (row && String(row.company_id) === companyId && Number(row.is_deleted ?? 0) === 0) {
              freshParty = mapStoredParty(row, kind);
              actualKind = kind;
              initialOpeningBalance = Number(row.opening_balance ?? 0);
              break;
            }
          }

          if (mounted && freshParty) {
            setParty(freshParty);
          }

          const rows = await getPartyLedger(companyId, partyId);
          if (mounted) {
            setTransactions(mapPartyTransactions(rows, actualKind, initialOpeningBalance));
          }
        } catch (error) {
          console.warn('Failed to load party details', error);
          if (mounted) setTransactions([]);
        }
      };

      void loadData();

      return () => {
        mounted = false;
      };
    }, [companyId, partyId, routePartyKind]),
  );

  const partyPayload = {
    id: party?.id ?? partyId,
    name: party?.name ?? route?.params?.partyName ?? 'Party',
    balance: party?.balance ?? 0,
    due: party?.balance ?? 0,
  };

  const filteredTransactions = useMemo(() => {
    const query = transactionQuery.trim().toLowerCase();
    return transactions.filter((item) => {
      const matchesQuery =
        !query ||
        [item.invoiceNo, item.date, item.total, item.balance, item.type].some((value) =>
          value.toLowerCase().includes(query),
        );

      let matchesFilter = true;
      if (partyTxnFilter === 'sale') {
        matchesFilter = item.type === 'sale';
      } else if (partyTxnFilter === 'purchase') {
        matchesFilter = item.type === 'purchase';
      } else if (partyTxnFilter === 'payment') {
        matchesFilter = item.kind === 'payment' || item.type === 'payment_in' || item.type === 'payment_out';
      } else if (partyTxnFilter === 'return') {
        matchesFilter = item.type === 'sale_return' || item.type === 'purchase_return';
      } else if (partyTxnFilter === 'due') {
        matchesFilter = item.status === 'unadjusted' || item.status === 'partial';
      }

      return matchesQuery && matchesFilter;
    });
  }, [partyTxnFilter, transactionQuery, transactions]);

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
    navigation.navigate('PartyStatement', {
      partyId: party?.id ?? partyId,
      partyName: party?.name ?? route?.params?.partyName,
      partyKind: party?.kind ?? routePartyKind,
    });
  };

  const openLedger = () => {
    navigation.navigate('PartyLedger', {
      partyId: party?.id ?? partyId,
      partyName: party?.name ?? route?.params?.partyName,
      partyKind: party?.kind ?? routePartyKind,
    });
  };

  const openWhatsApp = async () => {
    if (!party?.phone) {
      showOfflineOnlyMessage('Add phone number first');
      return;
    }
    await Linking.openURL(`https://wa.me/${party.phone.replace(/[^\d]/g, '')}`);
  };

  const handleTransactionPress = (item: PartyTransaction) => {
    if (item.kind === 'payment') {
      if (item.type === 'payment_out') {
        navigation.navigate('PaymentOutDetails', { paymentId: item.rawId });
      } else {
        navigation.navigate('PaymentInDetails', { paymentId: item.rawId });
      }
    } else if (item.type === 'purchase') {
      navigation.navigate('PurchaseDetails', { purchaseId: item.rawId, invoiceId: item.rawId });
    } else if (item.type === 'sale') {
      navigation.navigate('InvoicePreview', { saleId: item.rawId, invoiceId: item.rawId });
    } else if (item.type === 'sale_order') {
      navigation.navigate('SaleOrderPreview', { orderId: item.rawId, invoiceId: item.rawId });
    } else if (item.type === 'estimate') {
      navigation.navigate('EstimatePreview', { estimateId: item.rawId, invoiceId: item.rawId });
    } else if (item.type === 'delivery_note') {
      navigation.navigate('DeliveryNotePreview', { deliveryId: item.rawId, invoiceId: item.rawId });
    }
  };

  const renderTransaction = ({ item }: { item: PartyTransaction }) => {
    const statusColor = getStatusColor(item.status);

    return (
      <TouchableOpacity
        style={styles.transactionCard}
        activeOpacity={0.82}
        onPress={() => handleTransactionPress(item)}
      >
        <View style={styles.transactionHeader}>
          <View style={styles.transactionTitleWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.transactionTitle} numberOfLines={1} allowFontScaling={false}>
                {t(`transactions.types.${item.type}`)}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                <Text style={[styles.statusText, { color: statusColor.text }]} allowFontScaling={false}>
                  {t(`party_details.status.${item.status}`)}
                </Text>
              </View>
            </View>
            {item.paidAmount ? (
              <Text style={styles.paidSubtext} allowFontScaling={false}>
                {isSupplier ? t('purchase.paid_amount') || 'Paid' : t('sale.received') || 'Received'}: {item.paidAmount}
              </Text>
            ) : null}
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
      </TouchableOpacity>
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
                creditLimit: party?.creditLimit,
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
                  <View
                    style={[
                      styles.payableBadge,
                      party?.balanceType === 'receivable' && { backgroundColor: '#E6F8EF' },
                      party?.balanceType === 'payable' && { backgroundColor: '#FDECF3' },
                      party?.balanceType === 'zero' && { backgroundColor: '#EEF2F8' },
                    ]}
                  >
                    <Ionicons
                      name={party?.balanceType === 'zero' ? 'checkmark-circle' : party?.balanceType === 'receivable' ? 'arrow-down-circle' : 'arrow-up-circle'}
                      size={13}
                      color={party?.balanceType === 'zero' ? '#667085' : party?.balanceType === 'receivable' ? '#15996D' : '#D13D65'}
                    />
                    <Text
                      style={[
                        styles.payableBadgeText,
                        party?.balanceType === 'receivable' && { color: '#15996D' },
                        party?.balanceType === 'payable' && { color: '#D13D65' },
                        party?.balanceType === 'zero' && { color: '#667085' },
                      ]}
                      allowFontScaling={false}
                    >
                      {party?.balanceType === 'zero'
                        ? t('party_details.settled') || 'Settled'
                        : party?.balanceType === 'receivable'
                        ? t('party_details.receivable')
                        : t('party_details.payable')}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.balanceAmountLarge,
                      party?.balanceType === 'receivable' && { color: '#15996D' },
                      party?.balanceType === 'payable' && { color: '#D13D65' },
                      party?.balanceType === 'zero' && { color: '#667085' },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    allowFontScaling={false}
                  >
                    {money(party?.balance ?? 0)}
                  </Text>

                  <Text
                    style={[
                      styles.creditLimit,
                      Boolean(
                        party?.creditLimit &&
                        party.creditLimit > 0 &&
                        party.balanceType === 'receivable' &&
                        party.balance > party.creditLimit,
                      ) && styles.creditLimitExceeded,
                    ]}
                    allowFontScaling={false}
                  >
                    {party?.creditLimit && party.creditLimit > 0
                      ? `${t('party.credit_limit')}: ${money(party.creditLimit)}${
                          party.balanceType === 'receivable' && party.balance > party.creditLimit
                            ? ` (${t('party.credit_limit_exceeded') || 'Exceeded'})`
                            : ''
                        }`
                      : t('party_details.no_credit_limit')}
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
              <TouchableOpacity
                style={[styles.filterButton, partyTxnFilter !== 'all' && styles.filterButtonActive]}
                onPress={() => setTxnFilterModalVisible(true)}
              >
                <Ionicons
                  name="filter-outline"
                  size={23}
                  color={partyTxnFilter !== 'all' ? '#0078B8' : '#888F9B'}
                />
                {partyTxnFilter !== 'all' ? <View style={styles.activeFilterDot} /> : null}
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

      <Modal
        visible={txnFilterModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTxnFilterModalVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.overlay}
          onPress={() => setTxnFilterModalVisible(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.filterSheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>
                  {t('transactions.filter_title') || 'Filter Transactions'}
                </Text>
                <TouchableOpacity
                  style={styles.sheetClose}
                  onPress={() => setTxnFilterModalVisible(false)}
                >
                  <Ionicons name="close" size={24} color="#9294A5" />
                </TouchableOpacity>
              </View>

              <View style={styles.filterOptionList}>
                {[
                  { key: 'all' as PartyTxnFilterKey, label: t('common.all') || 'All Transactions' },
                  { key: 'sale' as PartyTxnFilterKey, label: t('transactions.types.sale') || 'Sales / Invoices' },
                  { key: 'purchase' as PartyTxnFilterKey, label: t('transactions.types.purchase') || 'Purchases' },
                  { key: 'payment' as PartyTxnFilterKey, label: t('transactions.filters.payment_in') || 'Payments (In/Out)' },
                  { key: 'due' as PartyTxnFilterKey, label: t('transactions.due') || 'Due / Unsettled Only' },
                  { key: 'return' as PartyTxnFilterKey, label: t('transactions.return') || 'Returns (Credit/Debit Notes)' },
                ].map((opt) => {
                  const selected = partyTxnFilter === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={styles.filterOptionRow}
                      activeOpacity={0.7}
                      onPress={() => {
                        setPartyTxnFilter(opt.key);
                        setTxnFilterModalVisible(false);
                      }}
                    >
                      <View style={[styles.filterCheckbox, selected && styles.filterCheckboxSelected]}>
                        {selected ? <Ionicons name="checkmark" size={15} color={COLORS.white} /> : null}
                      </View>
                      <Text style={styles.filterOptionText} allowFontScaling={false}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.filterActionRow}>
                <TouchableOpacity
                  style={styles.filterClearBtn}
                  onPress={() => {
                    setPartyTxnFilter('all');
                    setTxnFilterModalVisible(false);
                  }}
                >
                  <Text style={styles.filterClearText} allowFontScaling={false}>{t('common.clear') || 'Clear'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.filterApplyBtn}
                  onPress={() => setTxnFilterModalVisible(false)}
                >
                  <Text style={styles.filterApplyText} allowFontScaling={false}>{t('common.apply') || 'Apply'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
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
    flex: 1.25,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  payableBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#EEF2F8',
    marginBottom: 4,
  },
  payableBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  balanceAmountLarge: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  creditLimit: {
    color: '#667085',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  creditLimitExceeded: {
    color: '#D13D65',
    fontWeight: '700',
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
    maxWidth: '41%',
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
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
    fontSize: 13,
    fontWeight: 'bold',
  },
  paidSubtext: {
    fontSize: 11,
    color: '#039855',
    fontWeight: '600',
    marginTop: 3,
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
  filterButtonActive: {
    backgroundColor: '#EAF6FF',
    borderRadius: 8,
  },
  activeFilterDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
  },
  filterSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 20,
    paddingBottom: 24,
  },
  filterOptionList: {
    paddingHorizontal: 22,
    paddingTop: 10,
  },
  filterOptionRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  filterCheckbox: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderColor: '#98A0AA',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterCheckboxSelected: {
    backgroundColor: '#0078B8',
    borderColor: '#0078B8',
  },
  filterOptionText: {
    marginLeft: 16,
    color: '#343540',
    fontSize: 15,
    fontWeight: '600',
  },
  filterActionRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 18,
    paddingHorizontal: 22,
  },
  filterClearBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F3F4FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterClearText: {
    color: '#8A8D9B',
    fontSize: 15,
    fontWeight: '700',
  },
  filterApplyBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0078B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterApplyText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
