import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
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
  InventoryProductRow,
  StockMovementRow,
  listProducts,
  listStockMovements,
} from '../../services/InventoryQueryService';
import { useAuthStore } from '../../store/useAuthStore';

type DatePreset = 'Today' | 'This Week' | 'This Month' | 'Last Month' | 'Custom Range';
type StockStatus = 'All' | 'In Stock' | 'Low Stock' | 'Out of Stock';
type FilterSection = {
  title: string;
  options: string[];
  value: string;
  onSelect: (value: string) => void;
};

type StockItem = {
  id: string;
  name: string;
  category: string;
  party: string;
  unit: string;
  stockQty: number;
  openingQty: number;
  saleQty: number;
  purchaseQty: number;
  adjustQty: number;
  minStock: number;
  purchasePrice: number;
  salePrice: number;
  saleAmount: number;
  discountAmount: number;
  tag?: string;
};

type MovementRow = {
  id: string;
  itemName: string;
  date: string;
  saleQty: number;
  purchaseQty: number;
  adjustQty: number;
  closingQty: number;
};

type CategoryRow = {
  id: string;
  category: string;
  saleQty: number;
  purchaseQty: number;
  stockQty: number;
  stockValue: number;
};

type BatchRow = {
  id: string;
  itemName: string;
  category: string;
  batchNo: string;
  stockQty: number;
  stockValue: number;
  status: string;
};

type SerialRow = {
  id: string;
  itemName: string;
  category: string;
  serialNo: string;
  stockStatus: string;
  stockValue: number;
};

type StockReportData = {
  stockItems: StockItem[];
  movementRows: MovementRow[];
  batchRows: BatchRow[];
  serialRows: SerialRow[];
  lowStockItems: StockItem[];
  totalStockValue: number;
  categories: string[];
  itemOptions: string[];
  partyOptions: string[];
};

const BLUE = '#087EA3';
const SCREEN_BLUE = '#DFF1FF';
const datePresets: DatePreset[] = ['Today', 'This Week', 'This Month', 'Last Month', 'Custom Range'];
const statusOptions: StockStatus[] = ['All', 'In Stock', 'Low Stock', 'Out of Stock'];
const defaultStockData: StockReportData = {
  stockItems: [],
  movementRows: [],
  batchRows: [],
  serialRows: [],
  lowStockItems: [],
  totalStockValue: 0,
  categories: ['All'],
  itemOptions: ['All Items'],
  partyOptions: ['All parties'],
};
const sortOptions = ['Name', 'Sale qty', 'Purchase qty', 'Stock value', 'Profit/Loss Amount'];

const reportOptions = [
  { title: 'Stock Summary Report', route: 'StockSummaryReport', icon: 'cube-outline' },
  { title: 'Item Report By Party', route: 'ItemReportByParty', icon: 'people-outline' },
  { title: 'Item Wise Profit & Loss', route: 'ItemWiseProfitLoss', icon: 'trending-up-outline' },
  { title: 'Low Stock Summary Report', route: 'LowStockSummaryReport', icon: 'alert-circle-outline' },
  { title: 'Item Detail Report', route: 'ItemDetailReport', icon: 'list-outline' },
  { title: 'Stock Detail Report', route: 'StockDetailReport', icon: 'layers-outline' },
  { title: 'Sale/Purchase By Item Category', route: 'SalePurchaseByItemCategory', icon: 'swap-horizontal-outline' },
  { title: 'Stock Summary By Item Category', route: 'StockSummaryByItemCategory', icon: 'albums-outline' },
  { title: 'Item Batch Report', route: 'ItemBatchReport', icon: 'archive-outline' },
  { title: 'Item Serial Report', route: 'ItemSerialReport', icon: 'barcode-outline' },
  { title: 'Item Wise Discount', route: 'ItemWiseDiscountReport', icon: 'pricetag-outline' },
];

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const qty = (value: number) => Number(value || 0).toFixed(1);
const stockValue = (item: StockItem) => item.stockQty * item.purchasePrice;

export default function StockReportsScreen({ navigation }: any) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <SimpleHeader navigation={navigation} title="Stock Reports" />
      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.menuContent} showsVerticalScrollIndicator={false}>
        {reportOptions.map((option, index) => (
          <ReportOptionRow
            key={option.title}
            index={index + 1}
            title={option.title}
            icon={option.icon}
            onPress={() => navigation.navigate(option.route as never)}
          />
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

export function StockSummaryReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [category, setCategory] = useState('All');
  const [stockFilter, setStockFilter] = useState('All');
  const [status, setStatus] = useState<StockStatus>('All');

  const items = useMemo(() => filterItems(stockData.stockItems, category, stockFilter, status), [category, status, stockData.stockItems, stockFilter]);

  return (
    <ReportFrame
      navigation={navigation}
      title="Stock Summary Report"
      chips={[`Item Category - ${category}`, `Stock - ${stockFilter}`, `Status - ${status}`]}
      filterSections={[
        { title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory },
        { title: 'Stock', options: ['All', 'With Stock', 'Without Stock'], value: stockFilter, onSelect: setStockFilter },
        { title: 'Status', options: statusOptions, value: status, onSelect: (value) => setStatus(value as StockStatus) },
      ]}
    >
      <View style={styles.summaryRow}>
        <SummaryCard label="No. of Items" value={String(items.length)} />
        <SummaryCard label="Low Stock Items" value={String(stockData.lowStockItems.length)} danger />
        <SummaryCard label="Stock Value" value={money(stockData.totalStockValue)} />
      </View>
      {items.map((item) => (
        <StockItemCard key={item.id} item={item} />
      ))}
    </ReportFrame>
  );
}

export function ItemReportByPartyScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [party, setParty] = useState('All parties');
  const [sortBy, setSortBy] = useState('Name');

  const rows = useMemo(() => sortItems(stockData.stockItems, sortBy), [sortBy, stockData.stockItems]);
  const totalSaleQty = rows.reduce((sum, item) => sum + item.saleQty, 0);
  const totalPurchaseQty = rows.reduce((sum, item) => sum + item.purchaseQty, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Report By Party"
      chips={[`Party - ${party}`, `Sort by - ${sortBy}`]}
      filterSections={[
        { title: 'Party Name', options: stockData.partyOptions, value: party, onSelect: setParty },
        { title: 'Sort by', options: sortOptions, value: sortBy, onSelect: setSortBy },
      ]}
    >
      <SelectorGrid
        fields={[
          { label: 'Party Name', value: party, options: stockData.partyOptions, onSelect: setParty },
          { label: 'Sort by', value: sortBy, options: sortOptions, onSelect: setSortBy },
        ]}
      />
      <ReportTable
        headers={['Item name', 'Sale qty', 'Purchase qty']}
        rows={rows.map((item) => [item.name, qty(item.saleQty), qty(item.purchaseQty)])}
        footer={['Total', qty(totalSaleQty), qty(totalPurchaseQty)]}
      />
    </ReportFrame>
  );
}

export function ItemWiseProfitLossReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [sortBy, setSortBy] = useState('Name');
  const [itemsHavingSale, setItemsHavingSale] = useState(false);

  const rows = useMemo(() => {
    const current = itemsHavingSale ? stockData.stockItems.filter((item) => item.saleQty > 0) : stockData.stockItems;
    return sortItems(current, sortBy);
  }, [itemsHavingSale, sortBy, stockData.stockItems]);
  const total = rows.reduce((sum, item) => sum + itemProfitLoss(item), 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Wise Profit & Loss"
      chips={[`Sort by - ${sortBy}`, itemsHavingSale ? 'Items having sale' : 'All items']}
      filterSections={[{ title: 'Sort by', options: sortOptions, value: sortBy, onSelect: setSortBy }]}
    >
      <View style={styles.inlineControls}>
        <CheckRow label="Items having sale" checked={itemsHavingSale} onPress={() => setItemsHavingSale((current) => !current)} />
        <View style={styles.sortInline}>
          <Text style={styles.inlineLabel} allowFontScaling={false}>Sort by</Text>
          <Text style={styles.inlineValue} allowFontScaling={false}>{sortBy}</Text>
        </View>
      </View>
      <ReportTable
        headers={['Item name', 'Profit/Loss Amount']}
        rows={rows.map((item) => [item.name, money(itemProfitLoss(item))])}
        footer={['Total', money(total)]}
        amountTone="profit"
      />
      <View style={styles.totalCard}>
        <Text style={styles.totalTitle} allowFontScaling={false}>Total profit/loss section</Text>
        <Text style={[styles.totalAmount, total >= 0 ? styles.greenText : styles.dangerText]} allowFontScaling={false}>
          {money(total)}
        </Text>
      </View>
    </ReportFrame>
  );
}

export function LowStockSummaryReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [category, setCategory] = useState('All');
  const [stockFilter, setStockFilter] = useState('All');
  const [status, setStatus] = useState<StockStatus>('Low Stock');
  const rows = useMemo(
    () => filterItems(stockData.stockItems, category, stockFilter, status).filter((item) => stockData.lowStockItems.some((low) => low.id === item.id)),
    [category, status, stockData.lowStockItems, stockData.stockItems, stockFilter],
  );
  const value = rows.reduce((sum, item) => sum + stockValue(item), 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Low Stock Summary Report"
      chips={[`Item Category - ${category}`, `Stock - ${stockFilter}`, `Status - ${status}`]}
      filterSections={[
        { title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory },
        { title: 'Stock', options: ['All', 'With Stock', 'Without Stock'], value: stockFilter, onSelect: setStockFilter },
        { title: 'Status', options: statusOptions, value: status, onSelect: (value) => setStatus(value as StockStatus) },
      ]}
    >
      <View style={styles.summaryRow}>
        <SummaryCard label="Low Stock Items" value={String(rows.length)} danger />
        <SummaryCard label="Stock Value" value={money(value)} />
      </View>
      {rows.map((item) => (
        <StockItemCard key={item.id} item={item} compact />
      ))}
    </ReportFrame>
  );
}

export function ItemDetailReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [itemFilter, setItemFilter] = useState('All Items');
  const [search, setSearch] = useState('');
  const [hideInactiveDates, setHideInactiveDates] = useState(false);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return stockData.movementRows.filter((row) => {
      const itemMatches = itemFilter === 'All Items' || row.itemName === itemFilter;
      const searchMatches = !query || row.itemName.toLowerCase().includes(query);
      const activeMatches = !hideInactiveDates || row.saleQty > 0 || row.purchaseQty > 0 || row.adjustQty !== 0;
      return itemMatches && searchMatches && activeMatches;
    });
  }, [hideInactiveDates, itemFilter, search, stockData.movementRows]);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Detail Report"
      chips={[`Item Name - ${itemFilter}`]}
      filterSections={[{ title: 'Item Name', options: stockData.itemOptions, value: itemFilter, onSelect: setItemFilter }]}
    >
      <CheckRow label="Hide inactive dates" checked={hideInactiveDates} onPress={() => setHideInactiveDates((current) => !current)} />
      <SearchInput label="Item Name" value={search} onChangeText={setSearch} placeholder="Enter Name" />
      <ReportTable
        headers={['Date', 'Sale qty', 'Purchase qty', 'Adjust qty', 'Closing qty']}
        rows={rows.map((row) => [row.date, qty(row.saleQty), qty(row.purchaseQty), qty(row.adjustQty), qty(row.closingQty)])}
        emptyLabel="No item movement found"
      />
    </ReportFrame>
  );
}

export function StockDetailReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [itemFilter, setItemFilter] = useState('All Items');
  const rows = useMemo(
    () => stockData.stockItems.filter((item) => itemFilter === 'All Items' || item.name === itemFilter),
    [itemFilter, stockData.stockItems],
  );
  const beginningQty = rows.reduce((sum, item) => sum + item.openingQty, 0);
  const qtyIn = rows.reduce((sum, item) => sum + item.purchaseQty + Math.max(item.adjustQty, 0), 0);
  const qtyOut = rows.reduce((sum, item) => sum + item.saleQty + Math.abs(Math.min(item.adjustQty, 0)), 0);
  const closingQty = rows.reduce((sum, item) => sum + item.stockQty, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Stock Detail Report"
      chips={[`Item - ${itemFilter}`]}
      filterSections={[{ title: 'Item', options: stockData.itemOptions, value: itemFilter, onSelect: setItemFilter }]}
    >
      <View style={styles.calculationCard}>
        <Text style={styles.calculationTitle} allowFontScaling={false}>Summary calculation card</Text>
        <View style={styles.calculationGrid}>
          <SmallMetric label="Beginning qty" value={qty(beginningQty)} />
          <SmallMetric label="Qty in" value={qty(qtyIn)} />
          <SmallMetric label="Qty out" value={qty(qtyOut)} />
          <SmallMetric label="Closing qty" value={qty(closingQty)} />
        </View>
      </View>
      <ReportTable
        headers={['Item name', 'Beginning qty', 'Qty in', 'Qty out', 'Closing qty']}
        rows={rows.map((item) => [item.name, qty(item.openingQty), qty(item.purchaseQty), qty(item.saleQty), qty(item.stockQty)])}
      />
    </ReportFrame>
  );
}

export function SalePurchaseByItemCategoryScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [party, setParty] = useState('All parties');
  const [sortBy, setSortBy] = useState('Name');
  const rows = useMemo(() => sortCategoryRows(buildCategoryRows(stockData.stockItems), sortBy), [sortBy, stockData.stockItems]);
  const totalSaleQty = rows.reduce((sum, item) => sum + item.saleQty, 0);
  const totalPurchaseQty = rows.reduce((sum, item) => sum + item.purchaseQty, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Sale/Purchase By Item Category"
      chips={[`Party - ${party}`, `Sort by - ${sortBy}`]}
      filterSections={[
        { title: 'Party Name', options: stockData.partyOptions, value: party, onSelect: setParty },
        { title: 'Sort by', options: sortOptions, value: sortBy, onSelect: setSortBy },
      ]}
    >
      <SelectorGrid
        fields={[
          { label: 'Party Name', value: party, options: stockData.partyOptions, onSelect: setParty },
          { label: 'Sort by', value: sortBy, options: sortOptions, onSelect: setSortBy },
        ]}
      />
      <ReportTable
        headers={['Item Category', 'Sale qty', 'Purchase qty']}
        rows={rows.map((row) => [row.category, qty(row.saleQty), qty(row.purchaseQty)])}
        footer={['Total', qty(totalSaleQty), qty(totalPurchaseQty)]}
      />
    </ReportFrame>
  );
}

export function StockSummaryByItemCategoryScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [category, setCategory] = useState('All');
  const rows = useMemo(() => {
    const builtRows = buildCategoryRows(stockData.stockItems);
    return category === 'All' ? builtRows : builtRows.filter((row) => row.category === category);
  }, [category, stockData.stockItems]);
  const totalStockQty = rows.reduce((sum, item) => sum + item.stockQty, 0);
  const totalValue = rows.reduce((sum, item) => sum + item.stockValue, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Stock Summary By Item Category"
      chips={[`Item Category - ${category}`]}
      filterSections={[{ title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory }]}
    >
      <View style={styles.summaryRow}>
        <SummaryCard label="Stock qty" value={qty(totalStockQty)} />
        <SummaryCard label="Stock value" value={money(totalValue)} />
      </View>
      <ReportTable
        headers={['Item Category', 'Stock qty', 'Stock value']}
        rows={rows.map((row) => [row.category, qty(row.stockQty), money(row.stockValue)])}
        footer={['Total', qty(totalStockQty), money(totalValue)]}
      />
    </ReportFrame>
  );
}

export function ItemBatchReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [itemFilter, setItemFilter] = useState('All Items');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');

  const rows = useMemo(() => {
    return stockData.batchRows.filter((row) => {
      const itemMatches = itemFilter === 'All Items' || row.itemName === itemFilter;
      const categoryMatches = category === 'All' || row.category === category;
      const statusMatches = status === 'All' || row.status === status;
      return itemMatches && categoryMatches && statusMatches;
    });
  }, [category, itemFilter, status, stockData.batchRows]);
  const totalQty = rows.reduce((sum, row) => sum + row.stockQty, 0);
  const totalValue = rows.reduce((sum, row) => sum + row.stockValue, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Batch Report"
      chips={[`Item Name - ${itemFilter}`, `Item Category - ${category}`, `Status - ${status}`]}
      filterSections={[
        { title: 'Item Name', options: stockData.itemOptions, value: itemFilter, onSelect: setItemFilter },
        { title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory },
        { title: 'Status', options: ['All', 'Available', 'Low Stock'], value: status, onSelect: setStatus },
      ]}
    >
      <View style={styles.summaryRow}>
        <SummaryCard label="No. of Batches" value={String(rows.length)} />
        <SummaryCard label="Stock Qty" value={qty(totalQty)} />
        <SummaryCard label="Stock Value" value={money(totalValue)} />
      </View>
      <ReportTable
        headers={['Item name', 'Batch No', 'Stock qty', 'Stock value']}
        rows={rows.map((row) => [row.itemName, row.batchNo, qty(row.stockQty), money(row.stockValue)])}
        footer={['Total', '', qty(totalQty), money(totalValue)]}
        emptyLabel="No batch items found"
      />
    </ReportFrame>
  );
}

export function ItemSerialReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [itemFilter, setItemFilter] = useState('All Items');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');

  const rows = useMemo(() => {
    return stockData.serialRows.filter((row) => {
      const itemMatches = itemFilter === 'All Items' || row.itemName === itemFilter;
      const categoryMatches = category === 'All' || row.category === category;
      const statusMatches = status === 'All' || row.stockStatus === status;
      return itemMatches && categoryMatches && statusMatches;
    });
  }, [category, itemFilter, status, stockData.serialRows]);
  const totalValue = rows.reduce((sum, row) => sum + row.stockValue, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Serial Report"
      chips={[`Item Name - ${itemFilter}`, `Item Category - ${category}`, `Status - ${status}`]}
      filterSections={[
        { title: 'Item Name', options: stockData.itemOptions, value: itemFilter, onSelect: setItemFilter },
        { title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory },
        { title: 'Status', options: ['All', 'Available', 'Low Stock'], value: status, onSelect: setStatus },
      ]}
    >
      <View style={styles.summaryRow}>
        <SummaryCard label="No. of Serials" value={String(rows.length)} />
        <SummaryCard label="Stock Value" value={money(totalValue)} />
      </View>
      <ReportTable
        headers={['Item name', 'Serial No', 'Status', 'Stock value']}
        rows={rows.map((row) => [row.itemName, row.serialNo, row.stockStatus, money(row.stockValue)])}
        footer={['Total', '', '', money(totalValue)]}
        emptyLabel="No serial items found"
      />
    </ReportFrame>
  );
}

export function ItemWiseDiscountReportScreen({ navigation }: any) {
  const stockData = useStockReportData();
  const [itemFilter, setItemFilter] = useState('All Items');
  const [category, setCategory] = useState('All');
  const [party, setParty] = useState('All parties');

  const rows = useMemo(() => {
    return stockData.stockItems.filter((item) => {
      const itemMatches = itemFilter === 'All Items' || item.name === itemFilter;
      const categoryMatches = category === 'All' || item.category === category;
      const partyMatches = party === 'All parties' || item.party === party;
      return itemMatches && categoryMatches && partyMatches && item.discountAmount > 0;
    });
  }, [category, itemFilter, party, stockData.stockItems]);
  const saleAmount = rows.reduce((sum, item) => sum + item.saleAmount, 0);
  const discountAmount = rows.reduce((sum, item) => sum + item.discountAmount, 0);

  return (
    <ReportFrame
      navigation={navigation}
      title="Item Wise Discount"
      chips={[`Item Name - ${itemFilter}`, `Item Category - ${category}`, `Party Name - ${party}`]}
      filterSections={[
        { title: 'Item Name', options: stockData.itemOptions, value: itemFilter, onSelect: setItemFilter },
        { title: 'Item Category', options: stockData.categories, value: category, onSelect: setCategory },
        { title: 'Party Name', options: stockData.partyOptions, value: party, onSelect: setParty },
      ]}
    >
      <SelectorGrid
        fields={[
          { label: 'Item Name', value: itemFilter, options: stockData.itemOptions, onSelect: setItemFilter },
          { label: 'Item Category', value: category, options: stockData.categories, onSelect: setCategory },
          { label: 'Party Name', value: party, options: stockData.partyOptions, onSelect: setParty },
        ]}
      />
      {rows.length ? (
        <ReportTable
          headers={['Item name', 'Sale amount', 'Discount amount']}
          rows={rows.map((item) => [item.name, money(item.saleAmount), money(item.discountAmount)])}
        />
      ) : (
        <View style={styles.emptyPanel}>
          <Text style={styles.emptyText} allowFontScaling={false}>No Items</Text>
        </View>
      )}
      <View style={styles.discountSummary}>
        <Text style={styles.summaryHeading} allowFontScaling={false}>Summary</Text>
        <View style={styles.discountRow}>
          <Text style={styles.discountLabel} allowFontScaling={false}>Total Sale Amount</Text>
          <Text style={styles.discountValue} allowFontScaling={false}>{money(saleAmount)}</Text>
        </View>
        <View style={[styles.discountRow, styles.discountHighlight]}>
          <Text style={styles.discountLabel} allowFontScaling={false}>Total Discount Amount</Text>
          <Text style={styles.discountGreen} allowFontScaling={false}>+ {money(discountAmount)}</Text>
        </View>
      </View>
    </ReportFrame>
  );
}

function useStockReportData() {
  const companyId = useAuthStore((state) => state.companyId);
  const [data, setData] = useState<StockReportData>(defaultStockData);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) {
        setData(defaultStockData);
        return undefined;
      }

      Promise.all([listProducts(companyId), listStockMovements(companyId)])
        .then(([products, movements]) => {
          if (active) setData(buildStockReportData(products, movements));
        })
        .catch(() => {
          if (active) setData(defaultStockData);
        });

      return () => {
        active = false;
      };
    }, [companyId]),
  );

  return data;
}

function buildStockReportData(products: InventoryProductRow[], movements: StockMovementRow[]): StockReportData {
  const productMap = new Map(products.map((product) => [product.id, product]));
  const movementMap = new Map<string, StockMovementRow[]>();

  movements.forEach((movement) => {
    const list = movementMap.get(movement.product_id) ?? [];
    list.push(movement);
    movementMap.set(movement.product_id, list);
  });

  const stockItems = products.map((product) => mapProductToStockItem(product, movementMap.get(product.id) ?? []));
  const movementRows = movements
    .map((movement) => mapMovementRow(movement, productMap.get(movement.product_id)))
    .filter((row): row is MovementRow => !!row);
  const batchRows = buildBatchRows(movements, productMap);
  const serialRows = buildSerialRows(movements, productMap);
  const lowStockItems = stockItems.filter(isLowStock);
  const categories = ['All', ...Array.from(new Set(stockItems.map((item) => item.category)))];
  const itemOptions = ['All Items', ...stockItems.map((item) => item.name)];

  return {
    stockItems,
    movementRows,
    batchRows,
    serialRows,
    lowStockItems,
    totalStockValue: stockItems.reduce((sum, item) => sum + stockValue(item), 0),
    categories,
    itemOptions,
    partyOptions: ['All parties'],
  };
}

function mapProductToStockItem(product: InventoryProductRow, movements: StockMovementRow[]): StockItem {
  const saleQty = movements.reduce((sum, movement) => sum + (movement.type === 'sale' ? Number(movement.qty_out ?? 0) : 0), 0);
  const purchaseQty = movements.reduce((sum, movement) => sum + (movement.type === 'purchase' ? Number(movement.qty_in ?? 0) : 0), 0);
  const adjustQty = movements.reduce((sum, movement) => {
    if (movement.type !== 'adjustment') return sum;
    return sum + Number(movement.qty_in ?? 0) - Number(movement.qty_out ?? 0);
  }, 0);
  const salePrice = Number(product.sale_price ?? 0);
  const purchasePrice = Number(product.purchase_price ?? 0);

  return {
    id: product.id,
    name: product.name || 'Unnamed Item',
    category: product.category_name || 'Uncategorized',
    party: 'All parties',
    unit: product.unit || 'PCS',
    stockQty: Number(product.current_stock ?? 0),
    openingQty: openingQtyFromMovements(movements, Number(product.current_stock ?? 0)),
    saleQty,
    purchaseQty,
    adjustQty,
    minStock: Number(product.low_stock_qty ?? 0),
    purchasePrice,
    salePrice,
    saleAmount: saleQty * salePrice,
    discountAmount: 0,
    tag: product.category_name || product.unit || undefined,
  };
}

function mapMovementRow(movement: StockMovementRow, product?: InventoryProductRow): MovementRow | null {
  if (!product) return null;
  const type = String(movement.type);
  return {
    id: movement.id,
    itemName: product.name || 'Unnamed Item',
    date: formatDisplayDate(movement.movement_date),
    saleQty: type === 'sale' ? Number(movement.qty_out ?? 0) : type === 'sale_return' ? -Number(movement.qty_in ?? 0) : 0,
    purchaseQty: type === 'purchase' ? Number(movement.qty_in ?? 0) : type === 'purchase_return' ? -Number(movement.qty_out ?? 0) : 0,
    adjustQty: type === 'adjustment' ? Number(movement.qty_in ?? 0) - Number(movement.qty_out ?? 0) : 0,
    closingQty: Number(movement.balance_after ?? 0),
  };
}

function buildBatchRows(movements: StockMovementRow[], productMap: Map<string, InventoryProductRow>): BatchRow[] {
  const rows = new Map<string, BatchRow>();
  movements.forEach((movement) => {
    const batchNo = movement.batch_no;
    if (!batchNo) return;
    const product = productMap.get(movement.product_id);
    if (!product) return;
    const key = `${movement.product_id}:${batchNo}`;
    const qtyChange = Number(movement.qty_in ?? 0) - Number(movement.qty_out ?? 0);
    const current = rows.get(key) ?? {
      id: key,
      itemName: product.name || 'Unnamed Item',
      category: product.category_name || 'Uncategorized',
      batchNo,
      stockQty: 0,
      stockValue: 0,
      status: 'Available',
    };
    current.stockQty += qtyChange;
    current.stockValue += qtyChange * Number(movement.unit_cost ?? product.purchase_price ?? 0);
    current.status = current.stockQty > 0 ? 'Available' : 'Low Stock';
    rows.set(key, current);
  });
  return Array.from(rows.values()).sort((a, b) => a.itemName.localeCompare(b.itemName));
}

function buildSerialRows(movements: StockMovementRow[], productMap: Map<string, InventoryProductRow>): SerialRow[] {
  const rows = new Map<string, SerialRow>();
  movements.forEach((movement) => {
    const serialNo = movement.serial_no;
    if (!serialNo) return;
    const product = productMap.get(movement.product_id);
    if (!product) return;
    const key = `${movement.product_id}:${serialNo}`;
    const available = Number(movement.qty_in ?? 0) >= Number(movement.qty_out ?? 0);
    rows.set(key, {
      id: key,
      itemName: product.name || 'Unnamed Item',
      category: product.category_name || 'Uncategorized',
      serialNo,
      stockStatus: available ? 'Available' : 'Low Stock',
      stockValue: Number(movement.unit_cost ?? product.purchase_price ?? 0),
    });
  });
  return Array.from(rows.values()).sort((a, b) => a.itemName.localeCompare(b.itemName));
}

function openingQtyFromMovements(movements: StockMovementRow[], fallback: number) {
  if (!movements.length) return fallback;
  const sorted = [...movements].sort((a, b) => new Date(a.movement_date).getTime() - new Date(b.movement_date).getTime());
  const first = sorted[0];
  return Number(first.balance_after ?? 0) - Number(first.qty_in ?? 0) + Number(first.qty_out ?? 0);
}

function SimpleHeader({ navigation, title }: { navigation: any; title: string }) {
  return (
    <View style={styles.blueHeader}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={26} color={COLORS.white} />
      </TouchableOpacity>
      <Text style={styles.blueHeaderTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      <View style={styles.headerIcon} />
    </View>
  );
}

function ReportFrame({
  navigation,
  title,
  chips,
  filterSections,
  children,
}: {
  navigation: any;
  title: string;
  chips: string[];
  filterSections?: FilterSection[];
  children: React.ReactNode;
}) {
  const [datePreset, setDatePreset] = useState<DatePreset>('This Month');
  const [dateSheetVisible, setDateSheetVisible] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const dateRange = useMemo(() => getDateRange(datePreset), [datePreset]);

  const exportReport = (type: 'PDF' | 'XLS') => {
    exportReportFile('inventory_reports', type === 'PDF' ? 'pdf' : 'excel', {
      startDate: dateRange.from.toISOString(),
      endDate: dateRange.to.toISOString(),
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.blueHeader}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={26} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.blueHeaderTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
        <TouchableOpacity style={styles.pdfButton} activeOpacity={0.75} onPress={() => exportReport('PDF')}>
          <Text style={styles.exportTextWhite} allowFontScaling={false}>Pdf</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.xlsButton} activeOpacity={0.75} onPress={() => exportReport('XLS')}>
          <Text style={styles.exportTextWhite} allowFontScaling={false}>xls</Text>
          <View style={styles.exportDot} />
        </TouchableOpacity>
      </View>
      <View style={styles.dateRow}>
        <TouchableOpacity style={styles.datePreset} activeOpacity={0.75} onPress={() => setDateSheetVisible(true)}>
          <Text style={styles.dateText} numberOfLines={1} allowFontScaling={false}>{datePreset}</Text>
          <Ionicons name="chevron-down" size={20} color="#5F6670" />
        </TouchableOpacity>
        <View style={styles.dateDivider} />
        <Ionicons name="calendar-outline" size={24} color={BLUE} />
        <Text style={styles.dateRange} numberOfLines={1} allowFontScaling={false}>
          {formatDate(dateRange.from)} to {formatDate(dateRange.to)}
        </Text>
      </View>
      <View style={styles.filterArea}>
        <View style={styles.filterTitleRow}>
          <Text style={styles.filterTitle} allowFontScaling={false}>Filters Applied:</Text>
          <TouchableOpacity
            style={styles.filterButton}
            activeOpacity={0.75}
            onPress={() => filterSections?.length && setFilterVisible(true)}
          >
            <Ionicons name="filter-outline" size={20} color={BLUE} />
            <Text style={styles.filterButtonText} allowFontScaling={false}>Filters</Text>
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {chips.map((chip) => (
            <FilterChip key={chip} label={chip} />
          ))}
        </ScrollView>
      </View>
      <ScrollView style={styles.screenBlue} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {children}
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
      <FilterSheet visible={filterVisible} sections={filterSections || []} onClose={() => setFilterVisible(false)} />
    </SafeAreaView>
  );
}

function ReportOptionRow({
  index,
  title,
  icon,
  onPress,
}: {
  index: number;
  title: string;
  icon: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.menuCard} activeOpacity={0.84} onPress={onPress}>
      <View style={styles.menuIconBox}>
        <Ionicons name={icon as any} size={22} color={BLUE} />
      </View>
      <View style={styles.menuTextWrap}>
        <View style={styles.menuTitleRow}>
          <Text style={styles.menuTitle} numberOfLines={2} allowFontScaling={false}>{index}. {title}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#9AA1AD" />
    </TouchableOpacity>
  );
}

function SummaryCard({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <View style={styles.summaryCard}>
      <Text style={styles.summaryLabel} numberOfLines={2} allowFontScaling={false}>{label}</Text>
      <Text style={[styles.summaryValue, danger && styles.dangerText]} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
  );
}

function StockItemCard({ item, compact }: { item: StockItem; compact?: boolean }) {
  return (
    <TouchableOpacity
      style={[styles.stockCard, compact && styles.stockCardCompact]}
      activeOpacity={0.82}
      onPress={() => Alert.alert('Stock item', `${item.name}\nStock Qty: ${qty(item.stockQty)}\nStock Value: ${money(stockValue(item))}`)}
    >
      <View style={styles.stockCardTop}>
        <Text style={styles.stockCardTitle} numberOfLines={1} allowFontScaling={false}>{item.name}</Text>
        {item.tag ? (
          <View style={styles.tagPill}>
            <Text style={styles.tagText} allowFontScaling={false}>{item.tag}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.stockCardMeta} allowFontScaling={false}>
        Stock Value: {money(stockValue(item))}  ·  Stock Qty: {qty(item.stockQty)}
      </Text>
    </TouchableOpacity>
  );
}

function SelectorGrid({
  fields,
}: {
  fields: { label: string; value: string; options?: string[]; onSelect?: (value: string) => void }[];
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeField = activeIndex === null ? undefined : fields[activeIndex];

  return (
    <>
      <View style={styles.selectorGrid}>
        {fields.map((field, index) => (
          <TouchableOpacity
            key={field.label}
            style={styles.selectorField}
            activeOpacity={field.options?.length ? 0.75 : 1}
            onPress={() => field.options?.length && setActiveIndex(index)}
          >
            <Text style={styles.selectorLabel} allowFontScaling={false}>{field.label}</Text>
            <View style={styles.selectorValueRow}>
              <Text style={styles.selectorValue} numberOfLines={1} allowFontScaling={false}>{field.value}</Text>
              {field.options?.length ? <Ionicons name="chevron-down" size={18} color="#687080" /> : null}
            </View>
          </TouchableOpacity>
        ))}
      </View>
      <OptionPickerSheet
        visible={!!activeField}
        title={activeField?.label || ''}
        options={activeField?.options || []}
        current={activeField?.value || ''}
        onClose={() => setActiveIndex(null)}
        onSelect={(value) => {
          activeField?.onSelect?.(value);
          setActiveIndex(null);
        }}
      />
    </>
  );
}

function ReportTable({
  headers,
  rows,
  footer,
  emptyLabel = 'No data found',
  amountTone,
}: {
  headers: string[];
  rows: string[][];
  footer?: string[];
  emptyLabel?: string;
  amountTone?: 'profit';
}) {
  return (
    <View style={styles.tableCard}>
      <View style={styles.tableHeaderRow}>
        {headers.map((header, index) => (
          <Text key={header} style={[styles.tableHeaderText, index === 0 && styles.firstColumn]} numberOfLines={2} allowFontScaling={false}>
            {header}
          </Text>
        ))}
      </View>
      {rows.length ? rows.map((row, rowIndex) => (
        <View key={`${row.join('-')}-${rowIndex}`} style={styles.tableDataRow}>
          {row.map((cell, index) => (
            <Text
              key={`${cell}-${index}`}
              style={[
                styles.tableCellText,
                index === 0 && styles.firstColumn,
                amountTone === 'profit' && index === row.length - 1 && styles.greenText,
              ]}
              numberOfLines={2}
              allowFontScaling={false}
            >
              {cell}
            </Text>
          ))}
        </View>
      )) : (
        <View style={styles.tableEmpty}>
          <Text style={styles.emptyText} allowFontScaling={false}>{emptyLabel}</Text>
        </View>
      )}
      {footer ? (
        <View style={styles.tableFooterRow}>
          {footer.map((cell, index) => (
            <Text key={`${cell}-${index}`} style={[styles.footerText, index === 0 && styles.firstColumn]} numberOfLines={2} allowFontScaling={false}>
              {cell}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function FilterChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText} numberOfLines={1} allowFontScaling={false}>{label}</Text>
    </View>
  );
}

function CheckRow({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.checkRow} activeOpacity={0.75} onPress={onPress}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked ? <Ionicons name="checkmark" size={18} color={COLORS.white} /> : null}
      </View>
      <Text style={styles.checkLabel} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function SearchInput({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.searchLine}>
      <Text style={styles.searchLabel} allowFontScaling={false}>{label}</Text>
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#7E8794"
        allowFontScaling={false}
      />
    </View>
  );
}

function SmallMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.smallMetric}>
      <Text style={styles.smallMetricLabel} numberOfLines={2} allowFontScaling={false}>{label}</Text>
      <Text style={styles.smallMetricValue} numberOfLines={1} allowFontScaling={false}>{value}</Text>
    </View>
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
          <View style={styles.optionSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>Select Date Range</Text>
            {datePresets.map((preset) => (
              <TouchableOpacity key={preset} style={styles.radioRow} activeOpacity={0.75} onPress={() => onSelect(preset)}>
                <Text style={styles.radioLabel} allowFontScaling={false}>{preset}</Text>
                <Ionicons name={current === preset ? 'radio-button-on' : 'radio-button-off'} size={28} color={current === preset ? BLUE : '#7A8291'} />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function OptionPickerSheet({
  visible,
  title,
  options,
  current,
  onClose,
  onSelect,
}: {
  visible: boolean;
  title: string;
  options: string[];
  current: string;
  onClose: () => void;
  onSelect: (value: string) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.optionSheet}>
            <Text style={styles.sheetTitle} allowFontScaling={false}>{title}</Text>
            {options.map((option) => (
              <TouchableOpacity key={option} style={styles.radioRow} activeOpacity={0.75} onPress={() => onSelect(option)}>
                <Text style={styles.radioLabel} numberOfLines={1} allowFontScaling={false}>{option}</Text>
                <Ionicons name={current === option ? 'radio-button-on' : 'radio-button-off'} size={28} color={current === option ? BLUE : '#7A8291'} />
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function FilterSheet({ visible, sections, onClose }: { visible: boolean; sections: FilterSection[]; onClose: () => void }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeSection = sections[activeIndex] || sections[0];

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
            <View style={styles.filterBody}>
              <View style={styles.sheetTabs}>
                {sections.map((section, index) => (
                  <TouchableOpacity
                    key={section.title}
                    style={[styles.filterTab, activeIndex === index && styles.filterTabActive]}
                    activeOpacity={0.75}
                    onPress={() => setActiveIndex(index)}
                  >
                    <Text style={[styles.filterTabText, activeIndex === index && styles.filterTabTextActive]} numberOfLines={2} allowFontScaling={false}>
                      {section.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <ScrollView style={styles.optionPane} showsVerticalScrollIndicator={false}>
                {activeSection?.options.map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={styles.radioRow}
                    activeOpacity={0.75}
                    onPress={() => activeSection.onSelect(option)}
                  >
                    <Text style={styles.radioLabel} numberOfLines={1} allowFontScaling={false}>{option}</Text>
                    <Ionicons name={activeSection.value === option ? 'radio-button-on' : 'radio-button-off'} size={28} color={activeSection.value === option ? BLUE : '#7A8291'} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <View style={styles.sheetActions}>
              <TouchableOpacity style={styles.applyButton} activeOpacity={0.78} onPress={onClose}>
                <Text style={styles.applyText} allowFontScaling={false}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function filterItems(items: StockItem[], category: string, stockFilter: string, status: StockStatus) {
  return items.filter((item) => {
    const categoryMatches = category === 'All' || item.category === category;
    const stockMatches =
      stockFilter === 'All' ||
      (stockFilter === 'With Stock' && item.stockQty > 0) ||
      (stockFilter === 'Without Stock' && item.stockQty <= 0);
    const low = isLowStock(item);
    const statusMatches =
      status === 'All' ||
      (status === 'In Stock' && item.stockQty > item.minStock) ||
      (status === 'Low Stock' && low) ||
      (status === 'Out of Stock' && item.stockQty <= 0);
    return categoryMatches && stockMatches && statusMatches;
  });
}

function sortItems(items: StockItem[], sortBy: string) {
  return [...items].sort((a, b) => {
    if (sortBy === 'Sale qty') return b.saleQty - a.saleQty;
    if (sortBy === 'Purchase qty') return b.purchaseQty - a.purchaseQty;
    if (sortBy === 'Stock value') return stockValue(b) - stockValue(a);
    if (sortBy === 'Profit/Loss Amount') return itemProfitLoss(b) - itemProfitLoss(a);
    return a.name.localeCompare(b.name);
  });
}

function itemProfitLoss(item: StockItem) {
  return (item.salePrice - item.purchasePrice) * item.saleQty;
}

function isLowStock(item: StockItem) {
  return item.minStock > 0 && item.stockQty <= item.minStock;
}

function buildCategoryRows(items: StockItem[]): CategoryRow[] {
  const rowMap = new Map<string, CategoryRow>();
  items.forEach((item) => {
    const current = rowMap.get(item.category) || {
      id: item.category,
      category: item.category,
      saleQty: 0,
      purchaseQty: 0,
      stockQty: 0,
      stockValue: 0,
    };
    current.saleQty += item.saleQty;
    current.purchaseQty += item.purchaseQty;
    current.stockQty += item.stockQty;
    current.stockValue += stockValue(item);
    rowMap.set(item.category, current);
  });
  return Array.from(rowMap.values());
}

function sortCategoryRows(rows: CategoryRow[], sortBy: string) {
  return [...rows].sort((a, b) => {
    if (sortBy === 'Sale qty') return b.saleQty - a.saleQty;
    if (sortBy === 'Purchase qty') return b.purchaseQty - a.purchaseQty;
    if (sortBy === 'Stock value') return b.stockValue - a.stockValue;
    return a.category.localeCompare(b.category);
  });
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
  start.setDate(1);
  end.setMonth(start.getMonth() + 1, 0);
  return normalizeRange(start, end);
}

function normalizeRange(from: Date, to: Date) {
  return {
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate()),
    to: new Date(to.getFullYear(), to.getMonth(), to.getDate()),
  };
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

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  blueHeader: {
    height: 70,
    backgroundColor: BLUE,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  blueHeaderTitle: { flex: 1, color: COLORS.white, fontSize: 21, fontWeight: '900', marginLeft: 6, marginRight: 10 },
  pdfButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#E14D45', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  xlsButton: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#1B8E56', alignItems: 'center', justifyContent: 'center' },
  exportTextWhite: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  exportDot: { position: 'absolute', top: -4, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: '#F01842' },
  screenBlue: { flex: 1, backgroundColor: SCREEN_BLUE },
  menuContent: { padding: 16, paddingBottom: 28 },
  menuCard: {
    minHeight: 72,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  menuIconBox: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  menuTextWrap: { flex: 1, minWidth: 0 },
  menuTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  menuTitle: { flex: 1, color: '#273342', fontSize: 15, fontWeight: '900', lineHeight: 20 },
  dateRow: {
    height: 52,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE2E8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  datePreset: { width: 132, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 14 },
  dateText: { color: '#5A6170', fontSize: 13, fontWeight: '900' },
  dateDivider: { width: 1, height: 31, backgroundColor: '#DDE2E8', marginRight: 18 },
  dateRange: { flex: 1, color: '#384253', fontSize: 13, fontWeight: '800', marginLeft: 14 },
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
  chip: { maxWidth: 300, height: 38, borderRadius: 19, backgroundColor: '#F2F3F5', paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  chipText: { color: '#767D8C', fontSize: 13, fontWeight: '900' },
  content: { padding: 16, paddingBottom: 28 },
  summaryRow: { flexDirection: 'row', gap: 14, marginBottom: 16 },
  summaryCard: {
    flex: 1,
    minHeight: 104,
    borderRadius: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: 13,
    paddingVertical: 16,
    justifyContent: 'space-between',
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  summaryLabel: { color: '#767D8C', fontSize: 13, fontWeight: '900', lineHeight: 18 },
  summaryValue: { color: '#2D3340', fontSize: 16, fontWeight: '900' },
  dangerText: { color: '#E35D7A' },
  greenText: { color: '#0A8A32' },
  stockCard: {
    minHeight: 112,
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
  stockCardCompact: { minHeight: 106 },
  stockCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stockCardTitle: { flex: 1, color: '#273342', fontSize: 17, fontWeight: '900' },
  tagPill: { height: 30, borderRadius: 15, backgroundColor: '#F2F3F6', paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  tagText: { color: '#8B91A0', fontSize: 12, fontWeight: '900' },
  stockCardMeta: { color: '#767D8C', fontSize: 14, fontWeight: '900', marginTop: 16 },
  selectorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 16 },
  selectorField: { flex: 1, minWidth: '46%' },
  selectorLabel: { color: BLUE, fontSize: 13, fontWeight: '900', marginBottom: 8 },
  selectorValueRow: { height: 42, borderBottomWidth: 1, borderBottomColor: '#777D86', flexDirection: 'row', alignItems: 'center' },
  selectorValue: { flex: 1, color: '#202633', fontSize: 18, fontWeight: '900' },
  tableCard: { backgroundColor: COLORS.white, borderRadius: 10, overflow: 'hidden', elevation: 2, shadowColor: '#6B8EA6', shadowOpacity: 0.1, shadowRadius: 5 },
  tableHeaderRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E7ECF2', paddingHorizontal: 12 },
  tableHeaderText: { flex: 1, color: '#747A85', fontSize: 13, fontWeight: '900', textDecorationLine: 'underline', textAlign: 'right' },
  firstColumn: { flex: 1.3, textAlign: 'left' },
  tableDataRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF1F4', paddingHorizontal: 12 },
  tableCellText: { flex: 1, color: '#767D8C', fontSize: 14, fontWeight: '900', textAlign: 'right' },
  tableFooterRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, backgroundColor: COLORS.white },
  footerText: { flex: 1, color: '#111827', fontSize: 16, fontWeight: '900', textAlign: 'right' },
  tableEmpty: { minHeight: 144, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#515866', fontSize: 15, fontWeight: '900' },
  inlineControls: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 12 },
  checkRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: { width: 32, height: 32, borderRadius: 4, borderWidth: 3, borderColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: BLUE },
  checkLabel: { color: '#767D8C', fontSize: 16, fontWeight: '900' },
  sortInline: { flex: 1, minWidth: 0 },
  inlineLabel: { color: BLUE, fontSize: 13, fontWeight: '900' },
  inlineValue: { color: '#202633', fontSize: 17, fontWeight: '900', marginTop: 6 },
  totalCard: { backgroundColor: COLORS.white, borderRadius: 10, padding: 16, marginTop: 14, elevation: 2 },
  totalTitle: { color: '#273342', fontSize: 15, fontWeight: '900' },
  totalAmount: { fontSize: 20, fontWeight: '900', marginTop: 10 },
  searchLine: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  searchLabel: { color: BLUE, fontSize: 16, fontWeight: '900' },
  searchInput: { flex: 1, height: 44, borderBottomWidth: 1, borderBottomColor: '#777D86', color: '#273342', fontSize: 16, fontWeight: '900' },
  calculationCard: { backgroundColor: COLORS.white, borderRadius: 10, padding: 16, marginBottom: 14, elevation: 2 },
  calculationTitle: { color: '#273342', fontSize: 15, fontWeight: '900', marginBottom: 14 },
  calculationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  smallMetric: { width: '48%', borderRadius: 8, backgroundColor: '#F7FAFC', padding: 12, borderWidth: 1, borderColor: '#E6EEF5' },
  smallMetricLabel: { color: '#7A8290', fontSize: 12, fontWeight: '900', lineHeight: 17 },
  smallMetricValue: { color: '#273342', fontSize: 16, fontWeight: '900', marginTop: 8 },
  emptyPanel: { minHeight: 420, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  discountSummary: { backgroundColor: COLORS.white, marginTop: 14, borderRadius: 10, padding: 16, elevation: 2 },
  summaryHeading: { color: '#24455C', fontSize: 18, fontWeight: '900', marginBottom: 12 },
  discountRow: { minHeight: 54, borderTopWidth: 1, borderTopColor: '#D8DEE6', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 10 },
  discountHighlight: { backgroundColor: '#F5F5F5' },
  discountLabel: { flex: 1, color: '#24455C', fontSize: 15, fontWeight: '900' },
  discountValue: { color: '#24455C', fontSize: 15, fontWeight: '900' },
  discountGreen: { color: '#15B981', fontSize: 15, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.56)', justifyContent: 'flex-end' },
  optionSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18 },
  sheetTitle: { flex: 1, color: '#273342', fontSize: 22, fontWeight: '900' },
  radioRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  radioLabel: { flex: 1, color: '#4D5361', fontSize: 15, fontWeight: '900' },
  filterSheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 16, borderTopRightRadius: 16, minHeight: 560, overflow: 'hidden' },
  sheetHeader: { height: 88, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#E9EDF2' },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  filterBody: { height: 334, flexDirection: 'row' },
  sheetTabs: { width: 152, backgroundColor: '#F2F3F7' },
  filterTab: { minHeight: 72, paddingHorizontal: 18, justifyContent: 'center' },
  filterTabActive: { backgroundColor: COLORS.white },
  filterTabText: { color: '#858B99', fontSize: 14, fontWeight: '900', lineHeight: 20 },
  filterTabTextActive: { color: '#273342' },
  optionPane: { flex: 1, backgroundColor: COLORS.white, paddingHorizontal: 22, paddingTop: 18 },
  sheetActions: { height: 106, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderTopWidth: 1, borderTopColor: '#E9EDF2' },
  applyButton: { flex: 1, height: 56, borderRadius: 28, backgroundColor: '#EF1744', alignItems: 'center', justifyContent: 'center' },
  applyText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
});
