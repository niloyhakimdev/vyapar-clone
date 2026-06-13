import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';

const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function BusinessDashboardScreen({ navigation }: any) {
  const { t } = useTranslation();

  const openInventoryDetails = () => {
    navigation.navigate('ItemDetails', {
      item: {
        id: 'pipe',
        name: 'Pipe',
        salePrice: 12,
        purchasePrice: 120,
        stock: 0,
        unit: 'PIPE',
        categoryKey: 'pipe',
      },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#3A3E49" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
          {t('business_dashboard.title')}
        </Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentInner} showsVerticalScrollIndicator={false}>
        <View style={styles.duesRow}>
          <View style={styles.dueCard}>
            <View style={[styles.dueIcon, styles.getIcon]}>
              <Ionicons name="arrow-down-outline" size={22} color="#12B886" />
            </View>
            <Text style={styles.dueTitle} allowFontScaling={false}>{t('business_dashboard.youll_get')}</Text>
            <Text style={styles.getAmount} allowFontScaling={false}>{money(0)}</Text>
          </View>

          <View style={styles.dueCard}>
            <View style={[styles.dueIcon, styles.giveIcon]}>
              <Ionicons name="arrow-up-outline" size={22} color="#E65A45" />
            </View>
            <Text style={styles.dueTitle} allowFontScaling={false}>{t('business_dashboard.youll_give')}</Text>
            <Text style={styles.giveAmount} allowFontScaling={false}>{money(8407)}</Text>
          </View>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('business_dashboard.sale_overview_title')}</Text>
          <View style={styles.saleMetric}>
            <Text style={styles.metricLabel} allowFontScaling={false}>{t('business_dashboard.total_sale')}</Text>
            <Text style={styles.saleAmount} allowFontScaling={false}>{money(1068)}</Text>
            <View style={styles.growthRow}>
              <View style={styles.growthIcon}>
                <Ionicons name="arrow-up" size={14} color="#12B886" />
              </View>
              <Text style={styles.growthText} allowFontScaling={false}>{t('business_dashboard.monthly_growth', { value: '100%' })}</Text>
            </View>
          </View>

          <View style={styles.chartArea}>
            <View style={[styles.chartSegment, styles.segmentFlatLeft]} />
            <View style={[styles.chartSegment, styles.segmentRise]} />
            <View style={[styles.chartPoint, styles.pointMar]} />
            <View style={[styles.chartPoint, styles.pointApr]} />
            <View style={[styles.chartPoint, styles.pointMay]} />
            <View style={styles.chartBaseline} />
          </View>

          <View style={styles.monthRow}>
            <Text style={styles.monthText} allowFontScaling={false}>Mar</Text>
            <Text style={styles.monthText} allowFontScaling={false}>Apr</Text>
            <Text style={styles.monthText} allowFontScaling={false}>May</Text>
          </View>
        </View>

        <View style={styles.twoColumnRow}>
          <View style={styles.smallMetricCard}>
            <Text style={styles.smallMetricTitle} allowFontScaling={false}>{t('business_dashboard.purchases_may')}</Text>
            <Text style={styles.smallMetricAmount} allowFontScaling={false}>{money(6254)}</Text>
          </View>
          <View style={styles.smallMetricCard}>
            <Text style={styles.smallMetricTitle} allowFontScaling={false}>{t('business_dashboard.expenses_may')}</Text>
            <Text style={styles.smallMetricAmount} allowFontScaling={false}>{money(200)}</Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('business_dashboard.cash_bank')}</Text>
          <View style={styles.dashedDivider} />
          <View style={styles.innerInfoCard}>
            <Text style={styles.innerLabel} allowFontScaling={false}>{t('business_dashboard.cash_in_hand')}</Text>
            <Text style={styles.innerGreenAmount} allowFontScaling={false}>{money(3021)}</Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('business_dashboard.inventory')}</Text>
          <View style={styles.dashedDivider} />
          <View style={styles.inventoryStatsRow}>
            <View style={styles.innerStatCard}>
              <Text style={styles.innerLabel} allowFontScaling={false}>{t('business_dashboard.stock_value')}</Text>
              <Text style={styles.innerGreenAmount} allowFontScaling={false}>{money(6138)}</Text>
            </View>
            <View style={styles.innerStatCard}>
              <Text style={styles.innerLabel} allowFontScaling={false}>{t('business_dashboard.no_of_items')}</Text>
              <Text style={styles.itemCount} allowFontScaling={false}>4</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.listHeaderRow} activeOpacity={0.75} onPress={openInventoryDetails}>
            <Text style={styles.listHeaderText} allowFontScaling={false}>{t('business_dashboard.low_stock_items', { count: 2 })}</Text>
            <Ionicons name="chevron-forward" size={24} color="#0A83D8" />
          </TouchableOpacity>

          <View style={styles.simpleRow}>
            <Text style={styles.simpleName} allowFontScaling={false}>G</Text>
            <Text style={styles.simpleValue} allowFontScaling={false}>0.0</Text>
          </View>
          <View style={styles.simpleRow}>
            <Text style={styles.simpleName} allowFontScaling={false}>Pipe</Text>
            <Text style={styles.simpleValue} allowFontScaling={false}>0.0</Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.cardTitle} allowFontScaling={false}>{t('business_dashboard.expenses')}</Text>
          <View style={styles.dashedDivider} />
          <View style={styles.simpleRow}>
            <Text style={styles.simpleName} allowFontScaling={false}>{t('business_dashboard.petrol')}</Text>
            <Text style={styles.expenseAmount} allowFontScaling={false}>{money(200)}</Text>
          </View>
          <View style={styles.simpleRow}>
            <Text style={styles.simpleName} allowFontScaling={false}>{t('business_dashboard.manufacturing_expense')}</Text>
            <Text style={styles.expenseAmount} allowFontScaling={false}>{money(0)}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  header: {
    height: 64,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#DDECF7',
  },
  headerIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    color: '#2B2E3A',
    fontSize: 21,
    fontWeight: '900',
    marginLeft: 6,
  },
  content: {
    flex: 1,
    backgroundColor: '#EAF6FF',
  },
  contentInner: {
    padding: 14,
    paddingBottom: 30,
  },
  duesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dueCard: {
    flex: 1,
    minHeight: 118,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 18,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.16,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
  },
  dueIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  getIcon: {
    backgroundColor: '#E4FFF5',
  },
  giveIcon: {
    backgroundColor: '#FFF0F2',
  },
  dueTitle: {
    color: '#8F95A3',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  getAmount: {
    color: '#12B886',
    fontSize: 18,
    fontWeight: '900',
  },
  giveAmount: {
    color: '#E05E49',
    fontSize: 18,
    fontWeight: '900',
  },
  chartCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 18,
    marginTop: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.16,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTitle: {
    color: '#303442',
    fontSize: 17,
    fontWeight: '900',
  },
  saleMetric: {
    alignItems: 'center',
    marginTop: 24,
  },
  metricLabel: {
    color: '#9DA3B2',
    fontSize: 13,
    fontWeight: '800',
  },
  saleAmount: {
    color: '#12B886',
    fontSize: 24,
    fontWeight: '900',
    marginTop: 6,
  },
  growthRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  growthIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#DDFBF0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  growthText: {
    color: '#9DA3B2',
    fontSize: 13,
    fontWeight: '800',
  },
  chartArea: {
    height: 210,
    marginTop: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  chartBaseline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 32,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#DEE5EC',
  },
  chartSegment: {
    position: 'absolute',
    height: 3,
    backgroundColor: '#1893E4',
    borderRadius: 3,
  },
  segmentFlatLeft: {
    left: 2,
    right: '50%',
    bottom: 48,
  },
  segmentRise: {
    width: '59%',
    right: 4,
    bottom: 102,
    transform: [{ rotate: '-42deg' }],
  },
  chartPoint: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#0A83D8',
  },
  pointMar: {
    left: 0,
    bottom: 46,
  },
  pointApr: {
    left: '50%',
    bottom: 46,
  },
  pointMay: {
    right: 3,
    top: 60,
  },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  monthText: {
    color: '#9DA3B2',
    fontSize: 13,
    fontWeight: '800',
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  smallMetricCard: {
    flex: 1,
    minHeight: 96,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 18,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  smallMetricTitle: {
    color: '#9DA3B2',
    fontSize: 15,
    fontWeight: '900',
  },
  smallMetricAmount: {
    color: '#2F3340',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 18,
  },
  sectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 18,
    marginTop: 14,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#E2E7EC',
    marginTop: 16,
    marginBottom: 18,
  },
  innerInfoCard: {
    backgroundColor: '#F7F7F8',
    borderRadius: 6,
    padding: 16,
  },
  innerLabel: {
    color: '#454957',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
  },
  innerGreenAmount: {
    color: '#12B886',
    fontSize: 19,
    fontWeight: '900',
  },
  inventoryStatsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  innerStatCard: {
    flex: 1,
    backgroundColor: '#F7F7F8',
    borderRadius: 6,
    padding: 14,
  },
  itemCount: {
    color: '#303442',
    fontSize: 19,
    fontWeight: '900',
  },
  listHeaderRow: {
    minHeight: 48,
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  listHeaderText: {
    flex: 1,
    color: '#303442',
    fontSize: 16,
    fontWeight: '900',
  },
  simpleRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
  },
  simpleName: {
    flex: 1,
    color: '#3C404D',
    fontSize: 14,
    fontWeight: '800',
  },
  simpleValue: {
    color: '#3C404D',
    fontSize: 15,
    fontWeight: '800',
  },
  expenseAmount: {
    color: '#E05B78',
    fontSize: 15,
    fontWeight: '900',
  },
});
