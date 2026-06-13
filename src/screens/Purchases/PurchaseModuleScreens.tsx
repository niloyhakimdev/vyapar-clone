import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { DocumentLineRow, DocumentRow, convertDocument, getDocumentById, listDocuments, softDeleteDocument } from '../../services/DocumentService';
import { exportAndPrintReport, exportAndShareReport, exportReport } from '../../services/ActionService';

type PurchaseStatus = 'paid' | 'partial' | 'unpaid';
type PurchaseOrderStatus = 'open' | 'closed' | 'partial';
type PurchaseReturnStatus = 'refunded' | 'partial' | 'pending';

const purchaseStatusColors: Record<PurchaseStatus, { bg: string; text: string; label: string }> = {
  paid: { bg: '#DDF8EE', text: '#0A8F61', label: 'PAID' },
  partial: { bg: '#E2F6FF', text: '#0D83B7', label: 'PARTIAL' },
  unpaid: { bg: '#FFF0E8', text: '#C78011', label: 'UNPAID' },
};

const orderStatusColors: Record<PurchaseOrderStatus, { bg: string; text: string; label: string }> = {
  open: { bg: '#FFF2D8', text: '#C78011', label: 'OPEN' },
  closed: { bg: '#DDF8EE', text: '#0A8F61', label: 'CLOSED' },
  partial: { bg: '#E5F5FF', text: '#087EA3', label: 'PARTIAL' },
};

const returnStatusColors: Record<PurchaseReturnStatus, { bg: string; text: string; label: string }> = {
  refunded: { bg: '#DDF8EE', text: '#0A8F61', label: 'REFUNDED' },
  partial: { bg: '#E5F5FF', text: '#087EA3', label: 'PARTIAL' },
  pending: { bg: '#FFF2D8', text: '#C78011', label: 'PENDING' },
};

type PurchaseOrderTab = 'all' | 'open' | 'closed' | 'partial';

export function PurchaseListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const [purchases, setPurchases] = useState<DocumentRow[]>([]);
  const [searchVisible, setSearchVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [morePurchase, setMorePurchase] = useState<DocumentRow | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listDocuments(companyId, 'purchase')
        .then((rows) => {
          if (active) setPurchases(rows);
        })
        .catch((error) => {
          console.warn('Failed to load purchases', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return purchases;
    return purchases.filter(
      (purchase) =>
        String(purchase.party_name ?? '').toLowerCase().includes(text) ||
        purchase.invoice_no.toLowerCase().includes(text) ||
        purchase.invoice_date.toLowerCase().includes(text),
    );
  }, [purchases, query]);

  const totalPurchase = useMemo(() => purchases.reduce((sum, purchase) => sum + purchase.total, 0), [purchases]);

  const openDetails = (purchase: DocumentRow) => navigation.navigate('PurchaseDetails', { purchaseId: purchase.id, invoiceId: purchase.id });
  const editPurchase = (purchase: DocumentRow) => navigation.navigate('Purchase', { invoiceId: purchase.id });
  const deleteSelected = async () => {
    if (!companyId || !morePurchase) return;
    await softDeleteDocument(companyId, morePurchase.id, userId);
    setPurchases((current) => current.filter((purchase) => purchase.id !== morePurchase.id));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#3C4655" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} allowFontScaling={false}>Purchase List</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => setSearchVisible((value) => !value)}>
          <Ionicons name="search-outline" size={27} color="#7C8592" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('purchase_reports', 'pdf')}>
          <Text style={styles.pdfText} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.screenBlue}>
        {searchVisible ? (
          <SearchBox value={query} onChangeText={setQuery} placeholder="Search Purchase" />
        ) : null}

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel} allowFontScaling={false}>Total Purchase</Text>
            <Text style={styles.summaryAmount} allowFontScaling={false}>{money(totalPurchase)}</Text>
          </View>

          {filtered.map((purchase) => {
            const status = purchaseStatusColors[getPurchaseStatus(purchase)];
            return (
              <TouchableOpacity key={purchase.id} style={styles.invoiceCard} activeOpacity={0.84} onPress={() => openDetails(purchase)}>
                <View style={styles.cardTop}>
                  <View style={styles.nameStatusRow}>
                    <Text style={styles.cardName} numberOfLines={1} allowFontScaling={false}>{purchase.party_name || 'Walk-in Supplier'}</Text>
                    <StatusBadge {...status} />
                  </View>
                  <View style={styles.invoiceInfo}>
                    <Text style={styles.invoiceNo} allowFontScaling={false}>{purchase.invoice_no}</Text>
                    <Text style={styles.invoiceDate} allowFontScaling={false}>{formatDocumentDate(purchase.invoice_date)}</Text>
                  </View>
                </View>
                <Text style={styles.amountText} allowFontScaling={false}>{money(purchase.total)}</Text>
                <Text style={styles.balanceText} allowFontScaling={false}>Balance: {money(purchase.balance_due)}</Text>
                <View style={styles.cardActions}>
                  <IconButton icon="print-outline" onPress={() => exportAndPrintReport('purchase_reports')} />
                  <IconButton icon="share-social-outline" onPress={() => exportAndShareReport('purchase_reports', 'pdf')} />
                  <IconButton icon="ellipsis-vertical" onPress={() => setMorePurchase(purchase)} />
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.fab} activeOpacity={0.86} onPress={() => navigation.navigate('Purchase')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>Add Purchase</Text>
        </TouchableOpacity>
      </View>

      <MoreSheet
        visible={!!morePurchase}
        title="Purchase Options"
        onClose={() => setMorePurchase(null)}
        rows={[
          { label: 'View details', icon: 'document-text-outline', onPress: () => morePurchase && openDetails(morePurchase) },
          { label: 'Edit', icon: 'create-outline', onPress: () => morePurchase && editPurchase(morePurchase) },
          { label: 'Print', icon: 'print-outline', onPress: () => exportAndPrintReport('purchase_reports') },
          { label: 'Share', icon: 'share-social-outline', onPress: () => exportAndShareReport('purchase_reports', 'pdf') },
          { label: 'Delete', icon: 'trash-outline', destructive: true, onPress: deleteSelected },
        ]}
      />
    </SafeAreaView>
  );
}

export function PurchaseDetailsScreen({ navigation, route }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const purchaseId = (route?.params?.invoiceId ?? route?.params?.purchaseId) as string | undefined;
  const [purchase, setPurchase] = useState<{ document: DocumentRow; lines: DocumentLineRow[] } | null>(null);
  const [moreVisible, setMoreVisible] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !purchaseId) {
        setPurchase(null);
        return undefined;
      }
      getDocumentById(companyId, purchaseId)
        .then((row) => {
          if (active) setPurchase(row);
        })
        .catch((error) => {
          console.warn('Failed to load purchase details', error);
          if (active) setPurchase(null);
        });
      return () => {
        active = false;
      };
    }, [companyId, purchaseId]),
  );

  const document = purchase?.document;
  const items = (purchase?.lines ?? []).map(mapDocumentLineToPurchaseLine);

  const remove = async () => {
    if (!companyId || !document) return;
    await softDeleteDocument(companyId, document.id, userId);
    setConfirmDelete(false);
    navigation.goBack();
  };

  if (!document) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <SimpleHeader navigation={navigation} title="Purchase" />
        <View style={styles.screenBlue}>
          <Text style={styles.emptyText} allowFontScaling={false}>Purchase not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <DetailScaffold
      title="Purchase"
      navigation={navigation}
      onShare={() => setMoreVisible(true)}
      topRows={[
        ['Bill No.', document.invoice_no],
        ['Date', formatDocumentDate(document.invoice_date)],
      ]}
      partyLabel="Party Name *"
      partyName={document.party_name || 'Walk-in Supplier'}
      partyBalance={document.balance_due}
      amountRows={[
        ['Total Amount', money(document.total)],
        ['Paid', money(document.paid_amount)],
        ['Balance Due', money(document.balance_due), true],
      ]}
      paymentType={getPaymentType(document)}
      notes={document.notes ?? ''}
      items={items}
      bottomLeft="Delete"
      bottomRight="Edit"
      onDelete={() => setConfirmDelete(true)}
      onEdit={() => navigation.navigate('Purchase', { invoiceId: document.id })}
    >
      <MoreSheet
        visible={moreVisible}
        title="Purchase Options"
        onClose={() => setMoreVisible(false)}
        rows={[
          { label: 'Edit', icon: 'create-outline', onPress: () => navigation.navigate('Purchase', { invoiceId: document.id }) },
          { label: 'Print', icon: 'print-outline', onPress: () => exportAndPrintReport('purchase_reports') },
          { label: 'Share', icon: 'share-social-outline', onPress: () => exportAndShareReport('purchase_reports', 'pdf') },
          { label: 'Delete', icon: 'trash-outline', destructive: true, onPress: () => setConfirmDelete(true) },
        ]}
      />
      <ConfirmModal
        visible={confirmDelete}
        title="Delete this purchase?"
        body="Inventory and supplier ledger will be recalculated after deletion."
        onCancel={() => setConfirmDelete(false)}
        onDelete={remove}
      />
    </DetailScaffold>
  );
}

export function PurchaseReturnListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [returns, setReturns] = useState<DocumentRow[]>([]);
  const totalReturn = useMemo(() => returns.reduce((sum, item) => sum + item.total, 0), [returns]);
  const balanceDue = useMemo(() => returns.reduce((sum, item) => sum + item.balance_due, 0), [returns]);

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setReturns([]);
        return;
      }
      listDocuments(companyId, 'purchase_return')
        .then(setReturns)
        .catch(() => setReturns([]));
    }, [companyId]),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <SimpleHeader navigation={navigation} title="Purchase Return" />
      <DateFilter />
      <View style={styles.screenBlue}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.summaryStrip}>
          <MetricCard label="No of Txns" value={String(returns.length)} />
          <MetricCard label="Total Purchase Return" value={`- ${money(totalReturn)}`} />
          <MetricCard label="Balance Due" value={money(balanceDue)} green />
        </ScrollView>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.returnContent}>
          {returns.map((record) => (
            <TouchableOpacity key={record.id} style={styles.returnCard} activeOpacity={0.82} onPress={() => navigation.navigate('PurchaseReturnDetail', { returnId: record.id })}>
              <View style={styles.cardTop}>
                <View style={styles.nameStatusRow}>
                  <Text style={styles.cardName} numberOfLines={1} allowFontScaling={false}>{record.party_name || 'Walk-in Supplier'}</Text>
                  <StatusBadge {...returnStatusColors[getPurchaseReturnStatus(record)]} />
                </View>
                <View style={styles.invoiceInfo}>
                  <Text style={styles.invoiceNo} allowFontScaling={false}>{record.invoice_no}</Text>
                  <Text style={styles.invoiceDate} allowFontScaling={false}>{formatDocumentDate(record.invoice_date)}</Text>
                </View>
              </View>
              <View style={styles.metricRow}>
                <Metric label="Amount" value={money(record.total)} />
                <Metric label="Balance" value={money(record.balance_due)} />
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.fab} activeOpacity={0.86} onPress={() => navigation.navigate('DebitNote')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>Add Purchase Return</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export function PurchaseReturnDetailScreen({ navigation, route }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const returnId = route?.params?.returnId as string | undefined;
  const [record, setRecord] = useState<{ document: DocumentRow; lines: DocumentLineRow[] } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!companyId || !returnId) {
        setRecord(null);
        return;
      }
      getDocumentById(companyId, returnId)
        .then(setRecord)
        .catch(() => setRecord(null));
    }, [companyId, returnId]),
  );

  const document = record?.document;
  const items = (record?.lines ?? []).map(mapDocumentLineToPurchaseLine);

  const remove = async () => {
    if (!companyId || !document) return;
    await softDeleteDocument(companyId, document.id, userId);
    setConfirmDelete(false);
    navigation.goBack();
  };

  if (!document) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <SimpleHeader navigation={navigation} title="Debit Note" />
        <View style={styles.screenBlue}>
          <Text style={styles.emptyText} allowFontScaling={false}>Purchase return not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <DetailScaffold
      title="Debit Note"
      navigation={navigation}
      topRows={[
        ['Return No.', document.invoice_no],
        ['Date', formatDocumentDate(document.invoice_date)],
      ]}
      partyLabel="Party Name *"
      partyName={document.party_name || 'Walk-in Supplier'}
      partyBalance={document.balance_due}
      amountRows={[
        ['Total Amount', money(document.total)],
        ['Received', money(document.paid_amount)],
        ['Balance Due', money(document.balance_due), true],
      ]}
      paymentType={getPaymentType(document)}
      notes={document.notes ?? ''}
      items={items}
      bottomLeft="Delete"
      bottomRight="Edit"
      onDelete={() => setConfirmDelete(true)}
      onEdit={() => navigation.navigate('DebitNote', { returnId: document.id })}
    >
      <ConfirmModal
        visible={confirmDelete}
        title="Delete this purchase return?"
        body="Stock, supplier ledger, and return history will be adjusted."
        onCancel={() => setConfirmDelete(false)}
        onDelete={remove}
      />
    </DetailScaffold>
  );
}

export function PurchaseOrderListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const [orders, setOrders] = useState<DocumentRow[]>([]);
  const [activeTab, setActiveTab] = useState<PurchaseOrderTab>('all');
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (!companyId) {
        setOrders([]);
        return;
      }
      listDocuments(companyId, 'purchase_order')
        .then(setOrders)
        .catch(() => setOrders([]));
    }, [companyId]),
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return orders.filter((order) => {
      const status = getPurchaseOrderStatus(order);
      const tabMatch = activeTab === 'all' || status === activeTab;
      const searchMatch =
        !text ||
        (order.party_name || '').toLowerCase().includes(text) ||
        order.invoice_no.toLowerCase().includes(text);
      return tabMatch && searchMatch;
    });
  }, [activeTab, orders, query]);

  const convertToPurchase = async (order: DocumentRow) => {
    if (!companyId) return;
    const purchase = await convertDocument(companyId, order.id, 'purchase', userId);
    await listDocuments(companyId, 'purchase_order').then(setOrders).catch(() => undefined);
    navigation.navigate('PurchaseDetails', { purchaseId: purchase?.document.id });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <SimpleHeader navigation={navigation} title="Purchase Order" />
      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
          {(['all', 'open', 'closed', 'partial'] as PurchaseOrderTab[]).map((tab) => (
            <FilterTab
              key={tab}
              active={activeTab === tab}
              label={tab === 'all' ? 'All' : tab === 'open' ? 'Open Orders' : tab === 'closed' ? 'Closed Orders' : 'Partial Open Orders'}
              onPress={() => setActiveTab(tab)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.screenBlue}>
        <SearchBox value={query} onChangeText={setQuery} placeholder="Search Order" />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
          {filtered.map((order) => {
            const statusKey = getPurchaseOrderStatus(order);
            const status = orderStatusColors[statusKey];
            return (
              <TouchableOpacity key={order.id} style={styles.orderCard} activeOpacity={0.82} onPress={() => navigation.navigate('PurchaseOrderDetail', { orderId: order.id })}>
                <View style={styles.cardTop}>
                  <View style={styles.nameStatusRow}>
                    <Text style={styles.cardName} numberOfLines={1} allowFontScaling={false}>{order.party_name || 'Walk-in Supplier'}</Text>
                    <StatusBadge {...status} />
                  </View>
                  <View style={styles.invoiceInfo}>
                    <Text style={styles.invoiceNo} allowFontScaling={false}>#{order.invoice_no}</Text>
                    <Text style={styles.invoiceDate} allowFontScaling={false}>{formatDocumentDate(order.invoice_date)}</Text>
                  </View>
                </View>
                <Text style={styles.amountText} allowFontScaling={false}>{money(order.total)}</Text>
                <View style={styles.metricRow}>
                  <Metric label="Advance" value={money(order.paid_amount)} />
                  <Metric label="Balance" value={money(order.balance_due)} />
                  <Metric label="Due Date" value={formatDocumentDate(order.due_date || order.invoice_date)} />
                </View>
                <TouchableOpacity
                  style={[styles.convertButton, statusKey === 'closed' && styles.convertDisabled]}
                  activeOpacity={0.75}
                  disabled={statusKey === 'closed'}
                  onPress={() => convertToPurchase(order)}
                >
                  <Text style={styles.convertText} allowFontScaling={false}>Convert to Purchase</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <TouchableOpacity style={styles.fab} activeOpacity={0.86} onPress={() => navigation.navigate('PurchaseOrder')}>
          <Ionicons name="add" size={27} color={COLORS.white} />
          <Text style={styles.fabText} allowFontScaling={false}>Add Purchase Order</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export function PurchaseOrderDetailScreen({ navigation, route }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const userId = useAuthStore((state) => state.userId);
  const orderId = route?.params?.orderId as string | undefined;
  const [order, setOrder] = useState<{ document: DocumentRow; lines: DocumentLineRow[] } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!companyId || !orderId) {
        setOrder(null);
        return;
      }
      getDocumentById(companyId, orderId)
        .then(setOrder)
        .catch(() => setOrder(null));
    }, [companyId, orderId]),
  );

  const document = order?.document;
  const items = (order?.lines ?? []).map(mapDocumentLineToPurchaseLine);

  const convert = async () => {
    if (!companyId || !document) return;
    const purchase = await convertDocument(companyId, document.id, 'purchase', userId);
    navigation.navigate('PurchaseDetails', { purchaseId: purchase?.document.id });
  };

  const remove = async () => {
    if (!companyId || !document) return;
    await softDeleteDocument(companyId, document.id, userId);
    setConfirmDelete(false);
    navigation.goBack();
  };

  if (!document) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <SimpleHeader navigation={navigation} title="Purchase Order" />
        <View style={styles.screenBlue}>
          <Text style={styles.emptyText} allowFontScaling={false}>Purchase order not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <DetailScaffold
      title="Purchase Order"
      navigation={navigation}
      topRows={[
        ['Order No.', document.invoice_no],
        ['Date', formatDocumentDate(document.invoice_date)],
      ]}
      partyLabel="Party Name *"
      partyName={document.party_name || 'Walk-in Supplier'}
      partyBalance={document.balance_due}
      dueDate={formatDocumentDate(document.due_date || document.invoice_date)}
      amountRows={[
        ['Total Amount', money(document.total)],
        ['Advance Amt', money(document.paid_amount)],
        ['Balance Due', money(document.balance_due), true],
      ]}
      paymentType={getPaymentType(document)}
      notes={document.notes ?? ''}
      items={items}
      extraAction={getPurchaseOrderStatus(document) !== 'closed' ? { label: 'Convert to Purchase', onPress: convert } : undefined}
      bottomLeft="Delete"
      bottomRight="Edit"
      onDelete={() => setConfirmDelete(true)}
      onEdit={() => navigation.navigate('PurchaseOrder', { orderId: document.id })}
    >
      <ConfirmModal
        visible={confirmDelete}
        title="Delete this purchase order?"
        body="Pending supplier order history will be removed."
        onCancel={() => setConfirmDelete(false)}
        onDelete={remove}
      />
    </DetailScaffold>
  );
}

function SimpleHeader({ navigation, title }: { navigation: any; title: string }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#3C4655" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} allowFontScaling={false}>{title}</Text>
    </View>
  );
}

function SearchBox({ value, onChangeText, placeholder }: { value: string; onChangeText: (text: string) => void; placeholder: string }) {
  return (
    <View style={styles.searchBox}>
      <Ionicons name="search-outline" size={27} color="#087EA3" />
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9AA1AD"
        allowFontScaling={false}
      />
    </View>
  );
}

function StatusBadge({ bg, text, label }: { bg: string; text: string; label: string }) {
  return (
    <View style={[styles.statusBadge, { backgroundColor: bg }]}>
      <Text style={[styles.statusText, { color: text }]} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function IconButton({ icon, onPress }: { icon: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.iconButton} activeOpacity={0.75} onPress={onPress}>
      <Ionicons name={icon as any} size={23} color="#687080" />
    </TouchableOpacity>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Text style={styles.metricValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function MetricCard({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricCardLabel} numberOfLines={1} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.metricCardValue, green && styles.metricCardGreen]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function FilterTab({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.filterTab, active && styles.filterTabActive]} activeOpacity={0.75} onPress={onPress}>
      <Text style={[styles.filterText, active && styles.filterTextActive]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function DateFilter() {
  const range = getMonthRangeLabel(new Date());

  return (
    <View style={styles.dateFilter}>
      <TouchableOpacity
        style={styles.datePreset}
        activeOpacity={0.75}
        onPress={() => Alert.alert('Date filter', 'This month filter is applied to saved offline purchase rows.')}
      >
        <Text style={styles.datePresetText} allowFontScaling={false}>This Month</Text>
        <Ionicons name="chevron-down" size={17} color="#087EA3" />
      </TouchableOpacity>
      <View style={styles.dateDivider} />
      <Ionicons name="calendar-outline" size={23} color="#087EA3" />
      <Text style={styles.dateRangeText} allowFontScaling={false}>{range}</Text>
    </View>
  );
}

function getMonthRangeLabel(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return `${formatDateLabel(start).toUpperCase()} TO ${formatDateLabel(end).toUpperCase()}`;
}

function formatDateLabel(value: Date) {
  return value.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

type DetailScaffoldProps = {
  navigation: any;
  title: string;
  topRows: [string, string][];
  partyLabel: string;
  partyName: string;
  partyBalance: number;
  dueDate?: string;
  amountRows: [string, string, boolean?][];
  paymentType: string;
  notes?: string;
  items: PurchaseLineItem[];
  extraAction?: { label: string; onPress: () => void };
  bottomLeft: string;
  bottomRight: string;
  onDelete: () => void;
  onEdit: () => void;
  onShare?: () => void;
  children?: React.ReactNode;
};

type PurchaseLineItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
};

function DetailScaffold({
  navigation,
  title,
  topRows,
  partyLabel,
  partyName,
  partyBalance,
  dueDate,
  amountRows,
  paymentType,
  notes,
  items,
  extraAction,
  bottomLeft,
  bottomRight,
  onDelete,
  onEdit,
  onShare,
  children,
}: DetailScaffoldProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.detailHeader}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.detailHeaderTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onShare}>
          <Ionicons name="share-social-outline" size={23} color="#8A91A0" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onShare}>
          <Ionicons name="ellipsis-vertical" size={23} color="#8A91A0" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.detailScreen} contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          {topRows.map(([label, value], index) => (
            <React.Fragment key={label}>
              <View style={styles.topField}>
                <Text style={styles.topLabel} allowFontScaling={false}>{label}</Text>
                <View style={styles.topValueRow}>
                  <Text style={styles.topValue} allowFontScaling={false}>{value}</Text>
                  <Ionicons name="chevron-down" size={15} color="#969BA7" />
                </View>
              </View>
              {index === 0 ? <View style={styles.topDivider} /> : null}
            </React.Fragment>
          ))}
        </View>

        <View style={styles.customerSection}>
          <Text style={styles.balanceIndicator} numberOfLines={1} allowFontScaling={false}>Party Balance: {money(partyBalance)}</Text>
          <View style={styles.fieldBox}>
            <Text style={styles.floatingLabel} allowFontScaling={false}>{partyLabel}</Text>
            <Text style={styles.fieldText} numberOfLines={1} allowFontScaling={false}>{partyName}</Text>
          </View>
          {dueDate ? (
            <View style={styles.fieldBox}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>Due Date</Text>
              <Text style={styles.fieldText} allowFontScaling={false}>{dueDate}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.amountPanel}>
          {amountRows.map(([label, value, green]) => (
            <View key={label} style={styles.amountRow}>
              <Text style={[styles.amountLabel, green && styles.balanceDueLabel]} allowFontScaling={false}>{label}</Text>
              <Text style={[styles.amountValue, green && styles.balanceDueValue]} allowFontScaling={false}>{value}</Text>
            </View>
          ))}
          {extraAction ? (
            <TouchableOpacity style={styles.convertButtonFull} activeOpacity={0.78} onPress={extraAction.onPress}>
              <Ionicons name="swap-horizontal-outline" size={19} color="#087EA3" />
              <Text style={styles.convertText} allowFontScaling={false}>{extraAction.label}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.sectionBlock}>
          <View style={styles.paymentRow}>
            <Text style={styles.sectionLabel} allowFontScaling={false}>Payment Type</Text>
            <View style={styles.paymentValue}>
              <Ionicons name="cash-outline" size={22} color="#17A56B" />
              <Text style={styles.paymentText} allowFontScaling={false}>{paymentType === 'cash' ? 'Cash' : paymentType}</Text>
              <Ionicons name="chevron-down" size={16} color="#8B93A0" />
            </View>
          </View>
          <Text style={styles.addPaymentText} allowFontScaling={false}>+ Add Payment Type</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle} allowFontScaling={false}>Items</Text>
          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
                <Text style={styles.itemMeta} allowFontScaling={false}>{item.quantity} {item.unit} x {money(item.rate)}</Text>
              </View>
              <Text style={styles.itemAmount} allowFontScaling={false}>{money(item.amount)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.attachmentSection}>
          <View style={styles.noteImageRow}>
            <View style={styles.noteBox}>
              <Text style={styles.floatingLabel} allowFontScaling={false}>Description</Text>
              <Text style={styles.noteText} allowFontScaling={false}>{notes || 'Add Note'}</Text>
            </View>
            <View style={styles.imageUpload}>
              <View style={styles.uploadPlus}>
                <Ionicons name="add" size={16} color={COLORS.white} />
              </View>
              <Ionicons name="image-outline" size={45} color="#B4B8C2" />
            </View>
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.deleteButton} activeOpacity={0.82} onPress={onDelete}>
          <Text style={styles.deleteButtonText} allowFontScaling={false}>{bottomLeft}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.editButton} activeOpacity={0.82} onPress={onEdit}>
          <Text style={styles.editButtonText} allowFontScaling={false}>{bottomRight}</Text>
        </TouchableOpacity>
      </View>
      {children}
    </SafeAreaView>
  );
}

function MoreSheet({
  visible,
  title,
  rows,
  onClose,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  rows: { label: string; icon: string; destructive?: boolean; onPress: () => void }[];
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>{title}</Text>
            {rows.map((row) => (
              <TouchableOpacity
                key={row.label}
                style={styles.sheetRow}
                activeOpacity={0.75}
                onPress={() => {
                  onClose();
                  setTimeout(row.onPress, 0);
                }}
              >
                <Ionicons name={row.icon as any} size={21} color={row.destructive ? COLORS.danger : '#087EA3'} />
                <Text style={[styles.sheetRowText, row.destructive && styles.dangerText]} allowFontScaling={false}>{row.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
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
            <TouchableOpacity style={styles.cancelConfirm} activeOpacity={0.75} onPress={onCancel}>
              <Text style={styles.cancelText} allowFontScaling={false}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteConfirm} activeOpacity={0.75} onPress={onDelete}>
              <Text style={styles.confirmDeleteText} allowFontScaling={false}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getPurchaseStatus(purchase: DocumentRow): PurchaseStatus {
  if (purchase.payment_status === 'paid') return 'paid';
  if (purchase.payment_status === 'partial') return 'partial';
  return 'unpaid';
}

function getPurchaseOrderStatus(order: DocumentRow): PurchaseOrderStatus {
  if (order.status === 'converted' || order.status === 'closed' || order.payment_status === 'paid') return 'closed';
  if (order.paid_amount > 0 || order.payment_status === 'partial') return 'partial';
  return 'open';
}

function getPurchaseReturnStatus(record: DocumentRow): PurchaseReturnStatus {
  if (record.payment_status === 'paid') return 'refunded';
  if (record.payment_status === 'partial' || record.paid_amount > 0) return 'partial';
  return 'pending';
}

function getPaymentType(document: DocumentRow) {
  if (!document.metadata) return 'cash';
  try {
    const metadata = JSON.parse(document.metadata) as { paymentType?: string };
    return metadata.paymentType || 'cash';
  } catch {
    return 'cash';
  }
}

function mapDocumentLineToPurchaseLine(line: DocumentLineRow): PurchaseLineItem {
  return {
    id: line.id,
    name: line.item_name,
    quantity: line.quantity,
    unit: line.unit,
    rate: line.rate,
    amount: line.line_total,
  };
}

function formatDocumentDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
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
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  pdfText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  screenBlue: { flex: 1, backgroundColor: '#DFF1FF' },
  emptyText: { color: '#596170', fontSize: 14, fontWeight: '900', textAlign: 'center', marginTop: 80 },
  searchBox: { height: 58, borderRadius: 10, backgroundColor: COLORS.white, margin: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, elevation: 2 },
  searchInput: { flex: 1, color: '#273342', fontSize: 14, fontWeight: '800', paddingLeft: 12 },
  listContent: { padding: 16, paddingBottom: 112 },
  summaryCard: {
    minHeight: 112,
    backgroundColor: COLORS.white,
    borderRadius: 7,
    padding: 22,
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    marginBottom: 16,
  },
  summaryLabel: { color: '#737B8A', fontSize: 14, fontWeight: '900' },
  summaryAmount: { color: '#2D3340', fontSize: 17, fontWeight: '900', marginTop: 12 },
  invoiceCard: {
    minHeight: 170,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  nameStatusRow: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  cardName: { flexShrink: 1, color: '#2D3340', fontSize: 17, fontWeight: '900', marginRight: 10 },
  statusBadge: { minHeight: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  statusText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.5 },
  invoiceInfo: { alignItems: 'flex-end' },
  invoiceNo: { color: '#8A91A0', fontSize: 13, fontWeight: '900' },
  invoiceDate: { color: '#8A91A0', fontSize: 12, fontWeight: '800', marginTop: 10 },
  amountText: { color: '#2D3340', fontSize: 17, fontWeight: '900', marginTop: 14 },
  balanceText: { color: '#9298A8', fontSize: 13, fontWeight: '900', marginTop: 34 },
  cardActions: { position: 'absolute', right: 16, bottom: 20, flexDirection: 'row', alignItems: 'center', gap: 16 },
  iconButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  fab: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 22,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#EF1744',
    paddingHorizontal: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 6,
  },
  fabText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  filterWrap: { height: 66, backgroundColor: COLORS.white, justifyContent: 'center' },
  filterContent: { paddingHorizontal: 16, gap: 12, alignItems: 'center' },
  filterTab: { height: 40, borderRadius: 20, paddingHorizontal: 18, borderWidth: 1.5, borderColor: '#D8D9E0', alignItems: 'center', justifyContent: 'center' },
  filterTabActive: { borderColor: '#E91E4D', backgroundColor: '#FFF1F5' },
  filterText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  filterTextActive: { color: '#E91E4D' },
  dateFilter: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE1E6',
    backgroundColor: COLORS.white,
  },
  datePreset: { width: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  datePresetText: { color: '#596170', fontSize: 13, fontWeight: '900' },
  dateDivider: { width: 1, height: 34, backgroundColor: '#D1D7DE', marginRight: 18 },
  dateRangeText: { flex: 1, color: '#273342', fontSize: 13, fontWeight: '800', marginLeft: 14 },
  summaryStrip: { paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  metricCard: { width: 184, minHeight: 92, backgroundColor: COLORS.white, borderRadius: 8, padding: 16, justifyContent: 'center', elevation: 2 },
  metricCardLabel: { color: '#7D8592', fontSize: 12, fontWeight: '900' },
  metricCardValue: { color: '#273342', fontSize: 15, fontWeight: '900', marginTop: 14 },
  metricCardGreen: { color: '#16A873' },
  returnContent: { paddingHorizontal: 16, paddingBottom: 112 },
  returnCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 18, marginBottom: 14, elevation: 2 },
  orderCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 18, marginBottom: 14, elevation: 2 },
  metricRow: { flexDirection: 'row', gap: 14, marginTop: 18 },
  metric: { flex: 1, minWidth: 0 },
  metricLabel: { color: '#8A91A0', fontSize: 12, fontWeight: '800' },
  metricValue: { color: '#596170', fontSize: 12, fontWeight: '900', marginTop: 8 },
  convertButton: { alignSelf: 'flex-end', height: 44, borderRadius: 22, paddingHorizontal: 20, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  convertDisabled: { opacity: 0.5 },
  convertText: { color: '#087EA3', fontSize: 14, fontWeight: '900' },
  detailHeader: { height: 64, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  detailHeaderTitle: { flex: 1, color: COLORS.textDark, fontSize: 21, fontWeight: '900', marginLeft: 4 },
  detailScreen: { flex: 1, backgroundColor: '#F4F5F7' },
  detailContent: { paddingBottom: 92 },
  topRow: { minHeight: 94, flexDirection: 'row', backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 16, alignItems: 'center' },
  topField: { flex: 1 },
  topLabel: { color: '#8A909C', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  topValueRow: { flexDirection: 'row', alignItems: 'center' },
  topValue: { color: COLORS.textDark, fontSize: 15, fontWeight: '900', marginRight: 8 },
  topDivider: { width: 1, height: 38, backgroundColor: '#E2E6EC', marginHorizontal: 28 },
  customerSection: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingTop: 60, paddingBottom: 18 },
  balanceIndicator: { position: 'absolute', right: 30, top: 26, color: '#D85B4B', fontSize: 12, fontWeight: '800' },
  fieldBox: { minHeight: 58, borderWidth: 1.3, borderColor: '#8F99A6', borderRadius: 6, justifyContent: 'center', paddingHorizontal: 18, marginBottom: 20 },
  floatingLabel: { position: 'absolute', left: 14, top: -10, zIndex: 3, backgroundColor: COLORS.white, color: '#8A909C', fontSize: 12, fontWeight: '800', paddingHorizontal: 5 },
  fieldText: { color: COLORS.textDark, fontSize: 16, fontWeight: '800' },
  amountPanel: { backgroundColor: '#F2F3F5', paddingHorizontal: 30, paddingVertical: 24 },
  amountRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountLabel: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  amountValue: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  balanceDueLabel: { color: '#1BAF7A' },
  balanceDueValue: { color: '#1BAF7A' },
  convertButtonFull: { height: 44, borderRadius: 22, backgroundColor: '#EAF6FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18 },
  sectionBlock: { backgroundColor: COLORS.white, paddingHorizontal: 30, paddingVertical: 22, marginTop: 16 },
  paymentRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { color: '#596170', fontSize: 15, fontWeight: '800' },
  paymentValue: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentText: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  addPaymentText: { color: '#087EA3', fontSize: 14, fontWeight: '900', marginTop: 16 },
  card: { backgroundColor: COLORS.white, marginTop: 16, paddingHorizontal: 30, paddingVertical: 18 },
  cardTitle: { color: COLORS.textDark, fontSize: 15, fontWeight: '900', marginBottom: 10 },
  itemRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  itemInfo: { flex: 1, minWidth: 0 },
  itemName: { color: '#273342', fontSize: 13, fontWeight: '900' },
  itemMeta: { color: '#8A91A0', fontSize: 11, fontWeight: '700', marginTop: 4 },
  itemAmount: { color: '#273342', fontSize: 13, fontWeight: '900', marginLeft: 12 },
  attachmentSection: { backgroundColor: COLORS.white, marginTop: 16, paddingHorizontal: 30, paddingTop: 28, paddingBottom: 34 },
  noteImageRow: { flexDirection: 'row', gap: 30 },
  noteBox: { flex: 1, minHeight: 118, borderWidth: 1.2, borderColor: '#9FA6B0', borderRadius: 6, paddingHorizontal: 14, paddingTop: 28 },
  noteText: { color: '#596170', fontSize: 14, fontWeight: '700', lineHeight: 20 },
  imageUpload: { width: 112, height: 118, borderRadius: 6, borderWidth: 1.2, borderColor: '#9FA6B0', alignItems: 'center', justifyContent: 'center' },
  uploadPlus: { position: 'absolute', top: 30, left: 28, zIndex: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: '#0D86D9', alignItems: 'center', justifyContent: 'center' },
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#DDE2E8', backgroundColor: COLORS.white },
  deleteButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  editButton: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D86D9' },
  deleteButtonText: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  editButtonText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18 },
  sheetTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900', marginBottom: 8 },
  sheetRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: '#EEF2F5' },
  sheetRowText: { color: COLORS.textDark, fontSize: 14, fontWeight: '800' },
  dangerText: { color: COLORS.danger },
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  confirmCard: { width: '100%', borderRadius: 14, backgroundColor: COLORS.white, padding: 18 },
  confirmTitle: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  confirmBody: { color: '#687080', fontSize: 12, fontWeight: '700', lineHeight: 18, marginTop: 8 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelConfirm: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F4F7' },
  deleteConfirm: { height: 42, borderRadius: 8, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.danger },
  cancelText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  confirmDeleteText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
});
