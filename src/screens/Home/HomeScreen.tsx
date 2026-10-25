import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Modal, ScrollView, View, StyleSheet, TouchableOpacity, Text, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import type { MaterialTopTabBarProps } from '@react-navigation/material-top-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../../constants/theme';
import { BusinessLogo, businessDisplayName, businessMeta } from '../../components/BusinessIdentity';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';
import { useAuthStore } from '../../store/useAuthStore';
import { getActiveRole, hasPermission, resolveThemeMode, useSettingsStore, PermissionKey } from '../../store/useSettingsStore';
import { DashboardSummary, getDashboardSummary } from '../../services/ReportService';
import { listLocalNotifications, markNotificationRead, type LocalNotificationRow } from '../../services/NotificationService';
import { showOfflineOnlyMessage } from '../../services/ActionService';
import TransactionActionModal from '../../components/TransactionActionModal';

import PartiesScreen from './PartiesScreen';
import TransactionsScreen from './TransactionsScreen';
import ItemsScreen from './ItemsScreen';

const Tab = createMaterialTopTabNavigator();
const SUMMARY_CARD_WIDTH = 158;
const SUMMARY_CARD_GAP = 14;

type DashboardFilter = 'all' | 'sale' | 'youll_give' | 'purchase' | 'expense';

const summaryCards: Array<{
  key: DashboardFilter;
  titleKey: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
}> = [
  { key: 'sale', titleKey: 'home.summary.sale_may', icon: 'receipt-outline', iconColor: '#E9A923' },
  { key: 'youll_give', titleKey: 'home.you_will_give', icon: 'arrow-up-outline', iconColor: '#E8674F' },
  { key: 'purchase', titleKey: 'home.summary.purchase_may', icon: 'cart-outline', iconColor: '#1AA7D7' },
  { key: 'expense', titleKey: 'home.summary.expense_may', icon: 'wallet-outline', iconColor: '#9B6BD6' },
];

const emptySummary: DashboardSummary = {
  salesTotal: 0,
  purchaseTotal: 0,
  expenseTotal: 0,
  receivableTotal: 0,
  payableTotal: 0,
  stockValue: 0,
  cashBalance: 0,
  lowStockCount: 0,
  unreadNotifications: 0,
};

const formatAmount = (amount: number) => Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });

function HomeTabBar({ state, descriptors, navigation }: MaterialTopTabBarProps) {
  const { width } = useWindowDimensions();
  const themeMode = useSettingsStore((store) => store.settings.theme.mode);
  const isDark = resolveThemeMode(themeMode) === 'dark';
  const tabWidth = width / Math.max(state.routes.length, 1);
  const translateX = useRef(new Animated.Value(state.index * tabWidth)).current;

  useEffect(() => {
    Animated.spring(translateX, {
      toValue: state.index * tabWidth,
      tension: 90,
      friction: 14,
      useNativeDriver: true,
    }).start();
  }, [state.index, tabWidth, translateX]);

  return (
    <View style={[styles.tabBar, isDark && styles.tabBarDark]}>
      <View style={styles.tabRow}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options;
          const label =
            typeof options?.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options?.title ?? route.name;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              style={[styles.tabButton, { width: tabWidth }]}
              activeOpacity={0.82}
              accessibilityRole="tab"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
            >
              <Text style={[styles.tabLabel, focused && styles.tabLabelActive]} numberOfLines={1} allowFontScaling={false}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Animated.View pointerEvents="none" style={[styles.tabIndicator, { width: tabWidth, transform: [{ translateX }] }]}>
        <View style={styles.tabIndicatorPill} />
      </Animated.View>
    </View>
  );
}

function SummaryCard({
  title,
  amount,
  icon,
  iconColor,
  active,
  coralActive,
  onPress,
  isDark,
}: {
  title: string;
  amount: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  active: boolean;
  coralActive: boolean;
  onPress: () => void;
  isDark: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateScale = (value: number) => {
    Animated.timing(scale, {
      toValue: value,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  const activeTextColor = coralActive ? COLORS.white : isDark ? '#F8FAFC' : COLORS.textDark;
  const mutedTextColor = coralActive ? COLORS.white : isDark ? '#CBD5E1' : '#8A91A0';
  const currentIconColor = coralActive ? COLORS.white : iconColor;

  return (
    <Animated.View style={[styles.summaryCardScale, { transform: [{ scale }] }]}>
      <TouchableOpacity
        style={[styles.summaryCard, isDark && styles.summaryCardDark, active && styles.summaryCardActive, coralActive && styles.summaryCardGiveActive]}
        activeOpacity={0.9}
        onPress={onPress}
        onPressIn={() => animateScale(0.97)}
        onPressOut={() => animateScale(1)}
      >
        <View style={styles.summaryTitleRow}>
          <Ionicons name={icon} size={22} color={currentIconColor} />
          <Text style={[styles.summaryTitle, { color: mutedTextColor }]} numberOfLines={1} allowFontScaling={false}>
            {title}
          </Text>
        </View>
        <Text style={[styles.summaryAmount, { color: activeTextColor }]} numberOfLines={1} allowFontScaling={false}>
          {'\u09F3'} {amount}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { t } = useTranslation();
  const profile = useBusinessProfileStore((state) => state.profile);
  const companyId = useAuthStore((state) => state.companyId);
  const settings = useSettingsStore((state) => state.settings);
  const themeMode = settings.theme.mode;
  const isDark = resolveThemeMode(themeMode) === 'dark';
  const businessName = businessDisplayName(profile);
  const profileMeta = businessMeta(profile);
  
  const [modalVisible, setModalVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('Parties'); 
  const [dashboardFilter, setDashboardFilter] = useState<DashboardFilter>('all');
  const [summary, setSummary] = useState<DashboardSummary>(emptySummary);
  const [notificationSheetVisible, setNotificationSheetVisible] = useState(false);
  const [notifications, setNotifications] = useState<LocalNotificationRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      const loadSummary = async () => {
        const nextSummary = await getDashboardSummary(companyId);
        if (active) setSummary(nextSummary);
      };
      loadSummary().catch((error) => {
        console.warn('Failed to load dashboard summary', error);
      });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const checkPermission = (permission: PermissionKey, actionName: string): boolean => {
    if (!hasPermission(settings, permission)) {
      const activeRole = getActiveRole(settings);
      Alert.alert(
        'Access Restricted',
        `Your current role (${activeRole?.name ?? 'Staff'}) does not have permission to ${actionName}. Contact your manager or owner.`
      );
      return false;
    }
    return true;
  };

  const openSaleInvoice = () => {
    if (!checkPermission('salesAccess', 'create sales invoices')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('SaleInvoice');
  };

  const openPaymentIn = () => {
    if (!checkPermission('salesAccess', 'take payment-in')) return;
    if (!checkPermission('createPermission', 'create payment entries')) return;
    navigation.navigate('PaymentIn');
  };

  const openPaymentOut = () => {
    if (!checkPermission('purchaseAccess', 'make payment-out')) return;
    if (!checkPermission('createPermission', 'create payment entries')) return;
    navigation.navigate('PaymentOut');
  };

  const openCreditNote = () => {
    if (!checkPermission('salesAccess', 'create credit notes / sale returns')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('CreditNote');
  };

  const openSaleOrder = () => {
    if (!checkPermission('salesAccess', 'create sale orders')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('SaleOrder', { documentType: 'sale_order' });
  };

  const openEstimateQuotation = () => {
    if (!checkPermission('salesAccess', 'create quotation / estimates')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('EstimateQuotation');
  };

  const openDeliveryNote = () => {
    if (!checkPermission('salesAccess', 'create delivery notes')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('DeliveryNote');
  };

  const openPurchase = () => {
    if (!checkPermission('purchaseAccess', 'create purchase bills')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('Purchase');
  };

  const openDebitNote = () => {
    if (!checkPermission('purchaseAccess', 'create debit notes / purchase returns')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('DebitNote');
  };

  const openPurchaseOrder = () => {
    if (!checkPermission('purchaseAccess', 'create purchase orders')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('PurchaseOrder');
  };

  const openExpense = () => {
    if (!checkPermission('expenseAccess', 'record expenses')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('Expense');
  };

  const openPartyTransfer = () => {
    if (!checkPermission('partiesAccess', 'transfer party balances')) return;
    if (!checkPermission('createPermission', 'create new entries')) return;
    navigation.navigate('PartyTransfer');
  };

  const openAddItem = () => {
    if (!checkPermission('stockAccess', 'add inventory items')) return;
    if (!checkPermission('createPermission', 'create items')) return;
    navigation.navigate('AddItem');
  };

  const openNotifications = async () => {
    if (!companyId) return;
    const rows = await listLocalNotifications(companyId);
    setNotifications(rows);
    setNotificationSheetVisible(true);
  };

  const markAsRead = async (notification: LocalNotificationRow) => {
    if (!companyId || notification.status === 'read') return;
    await markNotificationRead(notification.id);
    const [rows, nextSummary] = await Promise.all([listLocalNotifications(companyId), getDashboardSummary(companyId)]);
    setNotifications(rows);
    setSummary(nextSummary);
  };

  const closeNotifications = async () => {
    setNotificationSheetVisible(false);
    if (!companyId) return;
    const nextSummary = await getDashboardSummary(companyId);
    setSummary(nextSummary);
  };

  const handleQuickAction = (action: string) => {
    if (action === 'sale_invoice') {
      openSaleInvoice();
    } else if (action === 'payment_in') {
      openPaymentIn();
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
    } else if (action === 'payment_out') {
      openPaymentOut();
    } else if (action === 'expense') {
      openExpense();
    } else if (action === 'party_transfer') {
      openPartyTransfer();
    }
  };

  // Custom Top Header (No Premium Banner included)
  const CustomHeader = () => (
    <View style={[styles.headerContainer, isDark && styles.headerContainerDark]}>
      <TouchableOpacity onPress={() => navigation.openDrawer()} style={[styles.headerIconBtn, isDark && styles.headerIconBtnDark]}>
        <Ionicons name="menu" size={30} color={isDark ? '#F8FAFC' : COLORS.textDark} />
      </TouchableOpacity>
      
      <TouchableOpacity style={styles.headerIdentity} activeOpacity={0.78} onPress={() => navigation.navigate('BusinessProfile')}>
        <BusinessLogo profile={profile} size={34} />
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, isDark && styles.headerTitleDark]} numberOfLines={1} ellipsizeMode="tail" allowFontScaling={false}>{businessName}</Text>
          {profileMeta ? (
            <Text style={[styles.headerSubTitle, isDark && styles.headerSubTitleDark]} numberOfLines={1} ellipsizeMode="tail" allowFontScaling={false}>{profileMeta}</Text>
          ) : null}
        </View>
      </TouchableOpacity>
      
      <View style={styles.headerRightIcons}>
        <TouchableOpacity style={[styles.headerIconBtn, isDark && styles.headerIconBtnDark]} onPress={() => showOfflineOnlyMessage('Offline announcements')}>
          <Ionicons name="megaphone-outline" size={24} color={isDark ? '#F8FAFC' : COLORS.textDark} />
          <View style={styles.notificationDot} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.headerIconBtn, isDark && styles.headerIconBtnDark]} onPress={openNotifications}>
          <Ionicons name="notifications-outline" size={24} color={isDark ? '#F8FAFC' : COLORS.textDark} />
          {summary.unreadNotifications > 0 ? <View style={styles.notificationDot} /> : null}
        </TouchableOpacity>
      </View>
    </View>
  );

  const handleSummaryPress = (filter: DashboardFilter) => {
    if (filter === 'sale') {
      navigation.navigate('SalesReport');
      return;
    }
    if (filter === 'purchase') {
      navigation.navigate('PurchaseReport');
      return;
    }
    if (filter === 'expense') {
      navigation.navigate('ExpenseReport');
      return;
    }
    setDashboardFilter((current) => (current === filter ? 'all' : filter));
  };

  const SummaryCards = () => (
    <View style={[styles.summarySection, isDark && styles.summarySectionDark]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={SUMMARY_CARD_WIDTH + SUMMARY_CARD_GAP}
        snapToAlignment="start"
        contentContainerStyle={styles.summaryScrollContent}
      >
        {summaryCards.map((card) => {
          const active = dashboardFilter === card.key;
          const coralActive = active && card.key === 'youll_give';
          const amountMap: Record<DashboardFilter, number> = {
            all: 0,
            sale: summary.salesTotal,
            youll_give: summary.payableTotal,
            purchase: summary.purchaseTotal,
            expense: summary.expenseTotal,
          };

          return (
            <SummaryCard
              key={card.key}
              title={t(card.titleKey)}
              amount={formatAmount(amountMap[card.key])}
              icon={card.icon}
              iconColor={card.iconColor}
              active={active}
              coralActive={coralActive}
              isDark={isDark}
              onPress={() => handleSummaryPress(card.key)}
            />
          );
        })}
      </ScrollView>
    </View>
  );

  const renderPartiesScreen = useCallback(() => (
    <PartiesScreen navigation={navigation} dashboardFilter={dashboardFilter} />
  ), [navigation, dashboardFilter]);

  const renderTransactionsScreen = useCallback(() => (
    <TransactionsScreen navigation={navigation} dashboardFilter={dashboardFilter} />
  ), [navigation, dashboardFilter]);

  const renderItemsScreen = useCallback(() => (
    <ItemsScreen />
  ), []);

  return (
    <SafeAreaView style={[styles.safeArea, isDark && styles.safeAreaDark]}>
      <CustomHeader />
      
      <View style={styles.container}>
        <SummaryCards />
        <Tab.Navigator
          screenOptions={{
            tabBarActiveTintColor: COLORS.secondary,
            tabBarInactiveTintColor: COLORS.textLight,
            tabBarAllowFontScaling: false,
            tabBarLabelStyle: { fontWeight: 'bold', fontSize: 13, textTransform: 'capitalize' },
            lazy: true,
            lazyPreloadDistance: 0,
            sceneStyle: { backgroundColor: COLORS.background },
          }}
          tabBar={(props) => <HomeTabBar {...props} />}
        >
          <Tab.Screen 
            name="Parties" 
            options={{ tabBarLabel: t('tabs.parties') }} 
            listeners={{ focus: () => setActiveTab('Parties') }} 
            children={renderPartiesScreen}
          />
          <Tab.Screen 
            name="Transactions" 
            options={{ tabBarLabel: t('tabs.transactions') }} 
            listeners={{ focus: () => setActiveTab('Transactions') }} 
            children={renderTransactionsScreen}
          />
          <Tab.Screen 
            name="Items" 
            options={{ tabBarLabel: t('tabs.items') }} 
            listeners={{ focus: () => setActiveTab('Items') }} 
            children={renderItemsScreen}
          />
        </Tab.Navigator>

        {activeTab !== 'Items' ? (
          <View style={styles.bottomBar}>
            {/* Take Payment Button (Left) */}
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.primary }]} onPress={openPaymentIn}>
              <Text style={styles.btnText} numberOfLines={1} allowFontScaling={false}>{t('home.take_payment')}</Text>
            </TouchableOpacity>

            {/* Center Plus Button */}
            <TouchableOpacity style={styles.centerBtn} onPress={() => setModalVisible(true)}>
              <Ionicons name="add" size={32} color={COLORS.primary} />
            </TouchableOpacity>

            {/* Add Sale Button (Right) */}
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.secondary }]} onPress={openSaleInvoice}>
              <Text style={styles.btnText} numberOfLines={1} allowFontScaling={false}>{t('home.add_sale')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.itemsBottomBar}>
            <TouchableOpacity style={styles.addItemBtn} onPress={openAddItem}>
              <Ionicons name="add" size={24} color={COLORS.white} style={{ marginRight: 6 }} />
              <Text style={styles.btnText} allowFontScaling={false}>{t('home.add_item')}</Text>
            </TouchableOpacity>
          </View>
        )}

        <TransactionActionModal visible={modalVisible} onClose={() => setModalVisible(false)} onAction={handleQuickAction} />
        <Modal visible={notificationSheetVisible} transparent animationType="slide" onRequestClose={closeNotifications}>
          <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={closeNotifications}>
            <TouchableOpacity style={styles.notificationSheet} activeOpacity={1}>
              <View style={styles.notificationHeader}>
                <View>
                  <Text style={styles.notificationTitle} allowFontScaling={false}>Notifications</Text>
                  <Text style={styles.notificationSubTitle} allowFontScaling={false}>Local offline alerts</Text>
                </View>
                <TouchableOpacity style={styles.notificationClose} onPress={closeNotifications}>
                  <Ionicons name="close" size={24} color="#667085" />
                </TouchableOpacity>
              </View>

              {notifications.length === 0 ? (
                <View style={styles.notificationEmpty}>
                  <Ionicons name="checkmark-circle-outline" size={38} color="#12B886" />
                  <Text style={styles.notificationEmptyTitle} allowFontScaling={false}>No local alerts right now</Text>
                  <Text style={styles.notificationEmptyText} allowFontScaling={false}>
                    Low stock and due reminders will appear here from saved offline data.
                  </Text>
                </View>
              ) : (
                <ScrollView style={styles.notificationList} showsVerticalScrollIndicator={false}>
                  {notifications.map((notification) => (
                    <TouchableOpacity
                      key={notification.id}
                      style={[styles.notificationRow, notification.status === 'unread' && styles.notificationRowUnread]}
                      activeOpacity={0.8}
                      onPress={() => markAsRead(notification)}
                    >
                      <View style={[styles.notificationIcon, notification.priority === 'high' && styles.notificationIconHigh]}>
                        <Ionicons name={notification.type === 'low_stock' ? 'cube-outline' : 'notifications-outline'} size={20} color={notification.priority === 'high' ? '#D64F68' : '#087EA3'} />
                      </View>
                      <View style={styles.notificationInfo}>
                        <View style={styles.notificationRowTop}>
                          <Text style={styles.notificationRowTitle} numberOfLines={1} allowFontScaling={false}>{notification.title}</Text>
                          {notification.status === 'unread' ? <View style={styles.unreadPill} /> : null}
                        </View>
                        <Text style={styles.notificationMessage} numberOfLines={2} allowFontScaling={false}>{notification.message}</Text>
                        <Text style={styles.notificationDate} allowFontScaling={false}>{new Date(notification.created_at).toLocaleDateString()}</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  safeAreaDark: { backgroundColor: '#0F172A' },
  container: { flex: 1, backgroundColor: COLORS.background },
  
  headerContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  headerContainerDark: { backgroundColor: '#0F172A', borderBottomColor: '#1F2937' },
  headerIconBtn: { padding: 4 },
  headerIconBtnDark: {},
  headerIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 8 },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: { fontSize: 17, fontWeight: '900', color: COLORS.textDark, flexShrink: 1 },
  headerTitleDark: { color: '#F8FAFC' },
  headerSubTitle: { color: '#7D8793', fontSize: 11, fontWeight: '800', marginTop: 3 },
  headerSubTitleDark: { color: '#94A3B8' },
  headerRightIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notificationDot: { position: 'absolute', top: 2, right: 2, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.danger, borderWidth: 1, borderColor: COLORS.white },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.42)', justifyContent: 'flex-end' },
  notificationSheet: { maxHeight: '76%', backgroundColor: COLORS.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 18, paddingTop: 18, paddingBottom: 22 },
  notificationHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  notificationTitle: { color: COLORS.textDark, fontSize: 20, fontWeight: '900' },
  notificationSubTitle: { color: '#667085', fontSize: 12, fontWeight: '700', marginTop: 2 },
  notificationClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  notificationEmpty: { alignItems: 'center', paddingVertical: 42, paddingHorizontal: 20 },
  notificationEmptyTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900', marginTop: 12 },
  notificationEmptyText: { color: '#667085', fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  notificationList: { maxHeight: 420 },
  notificationRow: { flexDirection: 'row', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  notificationRowUnread: { backgroundColor: '#F8FCFF' },
  notificationIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center' },
  notificationIconHigh: { backgroundColor: '#FFF0F3' },
  notificationInfo: { flex: 1, minWidth: 0 },
  notificationRowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notificationRowTitle: { flex: 1, color: COLORS.textDark, fontSize: 14, fontWeight: '900' },
  unreadPill: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.danger },
  notificationMessage: { color: '#667085', fontSize: 13, fontWeight: '700', marginTop: 4, lineHeight: 18 },
  notificationDate: { color: '#98A2B3', fontSize: 11, fontWeight: '700', marginTop: 6 },

  summarySection: {
    height: 124,
    backgroundColor: COLORS.white,
    paddingTop: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F1F4',
  },
  summarySectionDark: {
    backgroundColor: '#0F172A',
    borderBottomColor: '#1F2937',
  },
  summaryScrollContent: {
    paddingHorizontal: 10,
    gap: SUMMARY_CARD_GAP,
  },
  summaryCardScale: {
    width: SUMMARY_CARD_WIDTH,
  },
  summaryCard: {
    width: SUMMARY_CARD_WIDTH,
    height: 88,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 14,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EEF0F3',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  summaryCardDark: {
    backgroundColor: '#111827',
    borderColor: '#1F2937',
    shadowOpacity: 0,
  },
  summaryCardActive: {
    borderColor: '#D8ECFF',
    shadowColor: '#087EA3',
    shadowOpacity: 0.18,
  },
  summaryCardGiveActive: {
    backgroundColor: '#FF765F',
    borderColor: '#FF765F',
    shadowColor: '#FF765F',
    shadowOpacity: 0.34,
  },
  summaryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  summaryTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
  },
  summaryAmount: {
    marginTop: 11,
    marginLeft: 32,
    fontSize: 19,
    fontWeight: '900',
  },
  tabBar: {
    height: 50,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF0F3',
    elevation: 2,
    overflow: 'hidden',
  },
  tabBarDark: {
    backgroundColor: '#0F172A',
    borderBottomColor: '#1F2937',
    elevation: 0,
  },
  tabRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabButton: {
    height: 49,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabLabel: {
    color: COLORS.textLight,
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  tabLabelActive: {
    color: COLORS.secondary,
  },
  tabIndicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    alignItems: 'center',
  },
  tabIndicatorPill: {
    width: '78%',
    height: 2,
    borderRadius: 2,
    backgroundColor: COLORS.secondary,
  },

  // Updated Bottom Bar Alignment 
  bottomBar: { 
    position: 'absolute', 
    bottom: 20, 
    left: 16, 
    right: 16, 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  actionBtn: { 
    flex: 1, // Takes equal space
    maxWidth: '38%', // Prevents pushing the center button
    height: 48, // Fixed height for exact match
    borderRadius: 24, 
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4, 
    shadowColor: '#000', 
    shadowOffset: { width: 0, height: 2 }, 
    shadowOpacity: 0.2, 
    shadowRadius: 3 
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
    borderColor: COLORS.primary 
  },
  btnText: { 
    color: COLORS.white, 
    fontWeight: 'bold', 
    fontSize: 14 
  },
  
  itemsBottomBar: { position: 'absolute', bottom: 20, left: 0, right: 0, alignItems: 'center' },
  addItemBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.secondary, paddingVertical: 14, paddingHorizontal: 40, borderRadius: 30, elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 3 },

});
