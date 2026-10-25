import React, { useCallback, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import { getProductDetails } from '../../services/InventoryQueryService';
import { exportAndShareReport } from '../../services/ActionService';

import { getUnitCode, formatUnitConversion } from '../../utils/unitConversion';

type ItemDetails = {
  id?: string;
  name?: string;
  code?: string;
  sku?: string | null;
  barcode?: string | null;
  unit?: string;
  secondary_unit?: string | null;
  conversion_rate?: number | null;
  salePrice?: number;
  purchasePrice?: number;
  stock?: number;
  opening_stock_value?: number;
  low_stock_qty?: number;
  location?: string | null;
  description?: string | null;
  image_uri?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  categoryKey?: string;
};

type StockTransaction = {
  id: string;
  title: string;
  quantity: string;
  total: number;
  date: string;
};

const formatMoney = (amount: number) => `\u09F3 ${Number(amount || 0).toFixed(2)}`;

export default function ItemDetailsScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const companyId = useAuthStore((state) => state.companyId);
  const routeItem: ItemDetails = route?.params?.item ?? {};
  const [item, setItem] = useState<ItemDetails>(routeItem);
  const [stockTransactions, setStockTransactions] = useState<StockTransaction[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !routeItem.id) return undefined;
      getProductDetails(companyId, routeItem.id)
        .then((details) => {
          if (!active || !details) return;
          setItem({
            id: details.product.id,
            name: details.product.name,
            code: details.product.sku || details.product.barcode || undefined,
            sku: details.product.sku,
            barcode: details.product.barcode,
            unit: details.product.unit,
            secondary_unit: details.product.secondary_unit,
            conversion_rate: details.product.conversion_rate,
            salePrice: Number(details.product.sale_price ?? 0),
            purchasePrice: Number(details.product.purchase_price ?? 0),
            stock: Number(details.product.current_stock ?? 0),
            opening_stock_value: Number(details.product.opening_stock_value ?? 0),
            low_stock_qty: Number(details.product.low_stock_qty ?? 0),
            location: details.product.location,
            description: details.product.description,
            image_uri: details.product.image_uri,
            category_id: details.product.category_id,
            category_name: details.product.category_name,
          });
          setStockTransactions(details.movements.map((movement) => {
            const qty = Number(movement.qty_in || movement.qty_out || 0);
            const direction = Number(movement.qty_in ?? 0) > 0 ? '+' : '-';
            return {
              id: movement.id,
              title: movement.type.replace(/_/g, ' '),
              quantity: `${direction}${qty.toFixed(1)} ${details.product.unit}`,
              total: qty * Number(movement.unit_cost ?? details.product.purchase_price ?? 0),
              date: formatDate(movement.movement_date),
            };
          }));
        })
        .catch((error) => {
          console.warn('Failed to load item details', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, routeItem.id]),
  );

  const itemName = item.name || t('item.item_details');
  const unitLabel = item.unit ? getUnitCode(item.unit) : 'PCS';
  const secondaryUnitLabel = item.secondary_unit ? getUnitCode(item.secondary_unit) : null;
  const convRate = item.conversion_rate && Number(item.conversion_rate) > 0 ? Number(item.conversion_rate) : 1;
  const hasConversion = !!secondaryUnitLabel && secondaryUnitLabel !== unitLabel && convRate > 1;

  const salePrice = Number(item.salePrice || 0);
  const purchasePrice = Number(item.purchasePrice || 0);
  const currentStock = Number(item.stock || 0);
  const secondaryStock = currentStock * convRate;
  const stockValue = purchasePrice * currentStock;
  const itemCode = item.code || `ITM-${item.id || '001'}`;

  const editItem = () => {
    navigation.navigate('AddItem', { mode: 'edit', item });
  };

  const renderMetric = (label: string, value: string, tone?: 'green' | 'blue') => (
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
      <Text
        style={[
          styles.metricValue,
          tone === 'green' && styles.greenValue,
          tone === 'blue' && { color: '#087EA3' },
        ]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {itemName}
        </Text>
        <TouchableOpacity
          style={styles.headerIcon}
          activeOpacity={0.75}
          onPress={() => {
            void exportAndShareReport('inventory_reports', 'pdf');
          }}
        >
          <Ionicons name="document-text-outline" size={23} color="#087EA3" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={editItem}>
          <Ionicons name="create-outline" size={23} color="#596170" />
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.summaryCard}>
          <View style={styles.cardHeader}>
            <View style={styles.itemAvatar}>
              {item.image_uri ? (
                <Image source={{ uri: item.image_uri }} style={styles.itemAvatarImage} />
              ) : (
                <Ionicons name="cube-outline" size={20} color="#087EA3" />
              )}
            </View>
            <View style={styles.cardTitleWrap}>
              <Text style={styles.itemName} numberOfLines={1} allowFontScaling={false}>
                {itemName}
              </Text>
              <Text style={styles.itemMeta} numberOfLines={1} allowFontScaling={false}>
                {itemCode} {item.category_name ? `• ${item.category_name}` : ''}
              </Text>
            </View>
            <View style={styles.stockPill}>
              <Text style={styles.stockPillText} allowFontScaling={false}>
                {currentStock.toFixed(1)} {unitLabel}
              </Text>
            </View>
          </View>

          <View style={styles.metricGrid}>
            {renderMetric(t('item.sale_price'), formatMoney(salePrice))}
            {renderMetric(t('item.purchase_price'), formatMoney(purchasePrice))}
            {renderMetric(t('items.in_stock'), `${currentStock.toFixed(1)} ${unitLabel}`, 'green')}
            {hasConversion
              ? renderMetric(t('item.secondary_stock'), `${secondaryStock.toFixed(1)} ${secondaryUnitLabel}`, 'blue')
              : null}
            {hasConversion
              ? renderMetric(t('item.unit_conversion'), `1 ${unitLabel} = ${convRate} ${secondaryUnitLabel}`, 'blue')
              : null}
            {renderMetric(t('item.stock_value'), formatMoney(stockValue))}
            {renderMetric(t('item.item_code'), itemCode)}
            {item.location ? renderMetric('Location', item.location) : null}
          </View>
        </View>

        <View style={styles.transactionCard}>
          <Text style={styles.sectionTitle} allowFontScaling={false}>
            {t('item.stock_transactions')}
          </Text>

          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeadText, styles.transactionCol]} numberOfLines={1} allowFontScaling={false}>
              {t('item.transactions')}
            </Text>
            <Text style={[styles.tableHeadText, styles.qtyCol]} numberOfLines={1} allowFontScaling={false}>
              {t('item.quantity')}
            </Text>
            <Text style={[styles.tableHeadText, styles.amountCol]} numberOfLines={1} allowFontScaling={false}>
              {t('item.total_amount')}
            </Text>
            <Text style={[styles.tableHeadText, styles.dateCol]} numberOfLines={1} allowFontScaling={false}>
              {t('item.purchase_date')}
            </Text>
          </View>

          {stockTransactions.map((transaction) => (
            <View key={transaction.id} style={styles.tableRow}>
              <Text style={[styles.tableCellText, styles.transactionCol]} numberOfLines={1} allowFontScaling={false}>
                {transaction.title}
              </Text>
              <Text style={[styles.tableCellText, styles.qtyCol]} numberOfLines={1} allowFontScaling={false}>
                {transaction.quantity}
              </Text>
              <Text style={[styles.tableCellText, styles.amountCol]} numberOfLines={1} allowFontScaling={false}>
                {formatMoney(transaction.total)}
              </Text>
              <Text style={[styles.tableCellText, styles.dateCol]} numberOfLines={1} allowFontScaling={false}>
                {transaction.date}
              </Text>
            </View>
          ))}
          {!stockTransactions.length ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText} allowFontScaling={false}>{t('item.stock_transactions')}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.adjustButton}
          activeOpacity={0.86}
          onPress={() => navigation.navigate('AdjustStock', { item })}
        >
          <Ionicons name="swap-vertical-outline" size={20} color={COLORS.white} />
          <Text style={styles.adjustText} allowFontScaling={false}>
            {t('item.adjust_stock')}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' });
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#EAF6FF' },
  header: {
    height: 62,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF2',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  headerIcon: {
    width: 40,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '800',
    marginHorizontal: 8,
  },
  scrollContent: {
    padding: 12,
    paddingBottom: 104,
  },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  itemAvatar: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: '#EAF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    overflow: 'hidden',
  },
  itemAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 11,
  },
  cardTitleWrap: { flex: 1, minWidth: 0 },
  itemName: {
    color: COLORS.textDark,
    fontSize: 17,
    fontWeight: '800',
  },
  itemMeta: {
    color: '#7E8794',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  stockPill: {
    backgroundColor: '#E8FAF2',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stockPillText: {
    color: '#0BA679',
    fontSize: 12,
    fontWeight: '800',
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricBox: {
    width: '48%',
    backgroundColor: '#F7FBFF',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E6F0F8',
  },
  metricLabel: {
    color: '#7E8794',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },
  metricValue: {
    color: COLORS.textDark,
    fontSize: 15,
    fontWeight: '800',
  },
  greenValue: { color: '#0BA679' },
  transactionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D9ECF8',
    marginTop: 12,
    elevation: 2,
  },
  sectionTitle: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  tableHeader: {
    minHeight: 38,
    backgroundColor: '#F2F8FE',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  tableHeadText: {
    color: '#697281',
    fontSize: 10,
    fontWeight: '800',
  },
  tableRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EDF1F5',
  },
  tableCellText: {
    color: COLORS.textDark,
    fontSize: 11,
    fontWeight: '700',
  },
  transactionCol: { flex: 1.22, paddingRight: 6 },
  qtyCol: { flex: 1, paddingRight: 6 },
  amountCol: { flex: 1.06, paddingRight: 6 },
  dateCol: { flex: 0.92 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#E7ECF2',
  },
  adjustButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#0D86D9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    elevation: 4,
  },
  adjustText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  emptyState: { minHeight: 74, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#7E8794', fontSize: 13, fontWeight: '800' },
});
