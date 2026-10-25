import React, { useState } from 'react';
import { Alert, Linking, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import HomeScreen from '../screens/Home/HomeScreen';
import { BusinessLogo, businessDisplayName, businessMeta } from '../components/BusinessIdentity';
import { COLORS } from '../constants/theme';
import { useBusinessProfileStore } from '../store/useBusinessProfileStore';
import { PermissionKey, getActiveRole, hasPermission, useSettingsStore } from '../store/useSettingsStore';
import { useAuthStore } from '../store/useAuthStore';

type IconFamily = 'ion' | 'material';

type DrawerChild = {
  key: string;
  route?: string;
};

type DrawerSection = {
  key: string;
  icon: string;
  iconFamily?: IconFamily;
  route?: string;
  children?: DrawerChild[];
};

type DrawerNavigation = {
  closeDrawer: () => void;
  navigate: (route: string) => void;
  getParent: () => any;
};

const sections: DrawerSection[] = [
  { key: 'dashboard', icon: 'home-outline', route: 'Home' },
  {
    key: 'parties',
    icon: 'people-outline',
    children: [
      { key: 'customers', route: 'Customers' },
      { key: 'suppliers', route: 'Suppliers' },
      { key: 'party_statement', route: 'PartyStatement' },
      { key: 'party_ledger', route: 'PartyLedger' },
      { key: 'party_balance', route: 'PartyBalance' },
      { key: 'party_transfer', route: 'PartyTransfer' },
    ],
  },
  {
    key: 'inventory',
    icon: 'cube-outline',
    children: [
      { key: 'items_list', route: 'InventoryItemsList' },
      { key: 'add_item', route: 'AddItem' },
      { key: 'categories', route: 'InventoryCategories' },
      { key: 'units', route: 'InventoryUnits' },
      { key: 'stock_adjustment', route: 'AdjustStock' },
      { key: 'low_stock', route: 'InventoryLowStock' },
      { key: 'inventory_report', route: 'InventoryReport' },
    ],
  },
  {
    key: 'sales',
    icon: 'receipt-outline',
    children: [
      { key: 'sale_invoice', route: 'SaleList' },
      { key: 'estimate', route: 'EstimateDetails' },
      { key: 'sale_order', route: 'Orders' },
      { key: 'delivery_note', route: 'DeliveryNoteDetails' },
      { key: 'credit_note', route: 'SaleReturnList' },
      { key: 'payment_in', route: 'PaymentInTransactions' },
    ],
  },
  {
    key: 'purchase',
    icon: 'cart-outline',
    children: [
      { key: 'purchase_bills', route: 'PurchaseList' },
      { key: 'payment_out', route: 'PaymentOutTransactions' },
      { key: 'purchase_return', route: 'PurchaseReturnList' },
      { key: 'purchase_order', route: 'PurchaseOrderList' },
    ],
  },
  {
    key: 'expense',
    icon: 'wallet-outline',
    route: 'ExpenseOverview',
  },
  {
    key: 'cash_bank',
    icon: 'business-outline',
    children: [
      { key: 'bank_accounts', route: 'BankAccountsList' },
      { key: 'cash_in_hand', route: 'CashInHand' },
      { key: 'loan_accounts', route: 'LoanAccountList' },
      { key: 'cheque', route: 'ChequeList' },
    ],
  },
  {
    key: 'reports',
    icon: 'bar-chart-outline',
    children: [
      { key: 'profit_loss', route: 'ProfitLossReport' },
      { key: 'balance_sheet', route: 'BalanceSheetReport' },
      { key: 'sale_report', route: 'SalesReport' },
      { key: 'purchase_report', route: 'PurchaseReport' },
      { key: 'expense_report', route: 'ExpenseReport' },
      { key: 'stock_report', route: 'StockReports' },
      { key: 'vat_report', route: 'TaxSettings' },
      { key: 'cash_flow', route: 'CashflowReport' },
      { key: 'party_ledger_report', route: 'PartyLedger' },
    ],
  },
  {
    key: 'business_dashboard',
    icon: 'analytics-outline',
    route: 'BusinessDashboard',
  },
  {
    key: 'utilities',
    icon: 'construct-outline',
    children: [
      { key: 'backup_restore', route: 'BackupRestore' },
      { key: 'import_data', route: 'ImportData' },
      { key: 'export_data', route: 'ExportData' },
    ],
  },
  {
    key: 'settings',
    icon: 'settings-outline',
    children: [
      { key: 'company_settings', route: 'CompanySettings' },
      { key: 'invoice_settings', route: 'AppInvoiceSettings' },
      { key: 'tax_settings', route: 'TaxSettings' },
      { key: 'user_roles', route: 'UserRoles' },
      { key: 'printer_setup', route: 'PrinterSetup' },
      { key: 'theme_settings', route: 'ThemeSettings' },
      { key: 'language', route: 'LanguageSettings' },
    ],
  },
  {
    key: 'help_support',
    icon: 'help-circle-outline',
    children: [
      { key: 'contact_support' },
      { key: 'whatsapp_support' },
      { key: 'tutorials' },
      { key: 'faq' },
      { key: 'privacy_policy' },
      { key: 'terms_conditions' },
    ],
  },
];

const routePermissionMap: Record<string, PermissionKey> = {
  Customers: 'partiesAccess',
  Suppliers: 'partiesAccess',
  PartyStatement: 'partiesAccess',
  PartyLedger: 'partiesAccess',
  PartyBalance: 'partiesAccess',
  PartyTransfer: 'partiesAccess',
  SaleList: 'salesAccess',
  EstimateDetails: 'salesAccess',
  Orders: 'salesAccess',
  DeliveryNoteDetails: 'salesAccess',
  SaleReturnList: 'salesAccess',
  PaymentInTransactions: 'salesAccess',
  PurchaseList: 'purchaseAccess',
  PaymentOutTransactions: 'purchaseAccess',
  PurchaseReturnList: 'purchaseAccess',
  PurchaseOrderList: 'purchaseAccess',
  ExpenseOverview: 'expenseAccess',
  BusinessDashboard: 'reportsAccess',
  InventoryItemsList: 'stockAccess',
  AddItem: 'stockAccess',
  InventoryCategories: 'stockAccess',
  InventoryUnits: 'stockAccess',
  AdjustStock: 'stockAdjustPermission',
  InventoryLowStock: 'stockAccess',
  InventoryReport: 'stockAccess',
  BankAccountsList: 'cashBankAccess',
  CashInHand: 'cashBankAccess',
  LoanAccountList: 'cashBankAccess',
  ChequeList: 'cashBankAccess',
  ProfitLossReport: 'reportsAccess',
  BalanceSheetReport: 'reportsAccess',
  SalesReport: 'reportsAccess',
  PurchaseReport: 'reportsAccess',
  ExpenseReport: 'reportsAccess',
  StockReports: 'reportsAccess',
  CashflowReport: 'reportsAccess',
  BackupRestore: 'backupRestorePermission',
  ImportData: 'importPermission',
  ExportData: 'exportPermission',
  CompanySettings: 'settingsAccess',
  AppInvoiceSettings: 'settingsAccess',
  TaxSettings: 'settingsAccess',
  UserRoles: 'manageTeamPermission',
  PrinterSetup: 'settingsAccess',
  ThemeSettings: 'settingsAccess',
  LanguageSettings: 'settingsAccess',
};

function AppDrawerContent({ navigation }: { navigation: DrawerNavigation }) {
  const { t } = useTranslation();
  const profile = useBusinessProfileStore((state) => state.profile);
  const settings = useSettingsStore((state) => state.settings);
  const logout = useAuthStore((state) => state.logout);
  const businessName = businessDisplayName(profile, settings.company.companyName || 'My Business');
  const profileMeta = businessMeta(profile) || settings.company.email || 'Offline account';
  const activeKeyUser = settings.userRoles.users.find((u) => u.id === settings.userRoles.activeUserId);
  const activeRole = getActiveRole(settings);
  const activeRoleName = activeRole?.name || 'Owner';
  const activeUserName = activeKeyUser?.name || settings.company.ownerName || 'Admin';

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [activeKey, setActiveKey] = useState('dashboard');
  const [logoutPromptVisible, setLogoutPromptVisible] = useState(false);

  const isRouteRestricted = (route?: string) => !!route && !!routePermissionMap[route] && !hasPermission(settings, routePermissionMap[route]);

  const handleHelpAndSupport = (key: string) => {
    navigation.closeDrawer();
    const supportPhone = settings.company.phoneNumber || '+8801700000000';
    const supportEmail = settings.company.email || 'support@hisabghor.com';

    switch (key) {
      case 'contact_support':
        Alert.alert(
          'Contact Support',
          `Hotline: ${supportPhone}\nEmail: ${supportEmail}\nSupport hours: 9:00 AM - 10:00 PM (Daily)`,
          [
            { text: 'Call Now', onPress: () => Linking.openURL(`tel:${supportPhone}`).catch(() => {}) },
            { text: 'Email', onPress: () => Linking.openURL(`mailto:${supportEmail}`).catch(() => {}) },
            { text: 'Close', style: 'cancel' },
          ]
        );
        break;
      case 'whatsapp_support': {
        const cleanNumber = supportPhone.replace(/[^0-9]/g, '');
        const url = `whatsapp://send?phone=${cleanNumber}&text=${encodeURIComponent('Hello HisabGhor Support, I need assistance.')}`;
        Linking.canOpenURL(url).then((supported) => {
          if (supported) {
            Linking.openURL(url);
          } else {
            Linking.openURL(`https://wa.me/${cleanNumber}`);
          }
        }).catch(() => {
          Alert.alert('WhatsApp Error', 'Could not open WhatsApp on this device.');
        });
        break;
      }
      case 'tutorials':
        Alert.alert(
          'User Guides & Tutorials',
          'Video tutorials and step-by-step guides are available in our documentation portal.',
          [
            { text: 'Open Guide', onPress: () => Linking.openURL('https://hisabghor.com/guides').catch(() => {}) },
            { text: 'OK' },
          ]
        );
        break;
      case 'faq':
        Alert.alert(
          'Frequently Asked Questions',
          '1. How do I backup data? Go to Utilities > Backup & Restore.\n\n2. How do I print invoices? Tap the print icon in the Invoice preview.\n\n3. Can I use offline? Yes, HisabGhor works completely offline.',
          [{ text: 'Got it' }]
        );
        break;
      case 'privacy_policy':
        Alert.alert(
          'Privacy Policy',
          'HisabGhor respects your privacy. All your business accounting, ledger, and customer data is stored securely on your local device.',
          [{ text: 'OK' }]
        );
        break;
      case 'terms_conditions':
        Alert.alert(
          'Terms & Conditions',
          'By using HisabGhor, you agree that accounting records and tax compliance are the responsibility of the registered business owner.',
          [{ text: 'OK' }]
        );
        break;
      default:
        break;
    }
  };

  const goToRoute = (key: string, route?: string) => {
    setActiveKey(key);
    if (isRouteRestricted(route)) {
      Alert.alert('Access restricted', 'Your current role does not have permission to open this module.');
      navigation.closeDrawer();
      return;
    }
    if (route === 'Home') {
      navigation.closeDrawer();
      return;
    }
    if (route === 'Business Dashboard' || route === 'BusinessDashboard') {
      navigation.getParent()?.navigate('BusinessDashboard' as never);
    } else if (route) {
      navigation.getParent()?.navigate(route as never);
    } else {
      handleHelpAndSupport(key);
      return;
    }
    navigation.closeDrawer();
  };

  const toggleSection = (key: string) => {
    setExpanded((current) => {
      const nextOpen = !current[key];
      return nextOpen ? { [key]: true } : {};
    });
  };

  const openBusinessProfile = () => {
    navigation.getParent()?.navigate('BusinessProfile' as never);
    navigation.closeDrawer();
  };

  const confirmLogout = () => {
    setLogoutPromptVisible(true);
  };

  const runLogout = () => {
    setLogoutPromptVisible(false);
    void logout();
    navigation.closeDrawer();
  };

  const renderIcon = (section: DrawerSection, active: boolean) => {
    const color = active ? COLORS.primary : '#8A929D';
    if (section.iconFamily === 'material') {
      return <MaterialCommunityIcons name={section.icon as any} size={21} color={color} />;
    }
    return <Ionicons name={section.icon as any} size={21} color={color} />;
  };

  const renderSection = (section: DrawerSection) => {
    const isExpanded = !!expanded[section.key];
    const childActive = section.children?.some((child) => child.key === activeKey);
    const active = activeKey === section.key || !!childActive;
    const hasChildren = !!section.children?.length;
    const restricted = isRouteRestricted(section.route);

    return (
      <View key={section.key}>
        <TouchableOpacity
          style={[styles.navRow, active && styles.navRowActive, restricted && styles.navRowRestricted]}
          activeOpacity={0.78}
          onPress={() => (hasChildren ? toggleSection(section.key) : goToRoute(section.key, section.route))}
        >
          <View style={[styles.iconBox, active && styles.iconBoxActive]}>{renderIcon(section, active)}</View>
          <Text style={[styles.navLabel, active && styles.navLabelActive]} numberOfLines={1} allowFontScaling={false}>
            {t(`drawer.sections.${section.key}`)}
          </Text>
          {hasChildren ? (
            <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={active ? COLORS.primary : '#98A0AA'} />
          ) : restricted ? (
            <Ionicons name="lock-closed-outline" size={17} color="#B45353" />
          ) : null}
        </TouchableOpacity>

        {hasChildren && isExpanded ? (
          <View style={styles.childWrap}>
            {section.children?.map((child) => {
              const childRestricted = isRouteRestricted(child.route);
              return (
                <TouchableOpacity
                  key={child.key}
                  style={[styles.childRow, activeKey === child.key && styles.childRowActive, childRestricted && styles.childRowRestricted]}
                  activeOpacity={0.78}
                  onPress={() => goToRoute(child.key, child.route)}
                >
                  <View style={[styles.childDot, activeKey === child.key && styles.childDotActive]} />
                  <Text style={[styles.childLabel, activeKey === child.key && styles.childLabelActive]} numberOfLines={1} allowFontScaling={false}>
                    {t(`drawer.items.${child.key}`)}
                  </Text>
                  {childRestricted ? <Ionicons name="lock-closed-outline" size={14} color="#B45353" /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.drawerShell}>
      <View style={styles.profileHeader}>
        <View style={styles.profileGlowOne} />
        <View style={styles.profileGlowTwo} />
        <TouchableOpacity style={styles.avatarFrame} activeOpacity={0.78} onPress={openBusinessProfile}>
          <BusinessLogo profile={profile} size={58} style={styles.avatar} />
        </TouchableOpacity>
        <View style={styles.profileInfo}>
          <TouchableOpacity activeOpacity={0.76} onPress={openBusinessProfile}>
            <Text style={styles.businessName} numberOfLines={1} allowFontScaling={false}>{businessName}</Text>
            <Text style={styles.emailText} numberOfLines={1} allowFontScaling={false}>{profileMeta}</Text>
            <View style={styles.roleBadgeContainer}>
              <View style={styles.roleBadgeDot} />
              <Text style={styles.roleBadgeText} numberOfLines={1} allowFontScaling={false}>
                {activeUserName} • {activeRoleName}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.menuScroll} contentContainerStyle={styles.menuContent} showsVerticalScrollIndicator={false}>
        {sections.map(renderSection)}
      </ScrollView>

      <View style={styles.footer}>
        <Text style={styles.versionText} allowFontScaling={false}>{t('drawer.version', { version: '1.0.0-offline' })}</Text>
        <TouchableOpacity style={styles.logoutButton} activeOpacity={0.78} onPress={confirmLogout}>
          <Ionicons name="log-out-outline" size={19} color="#E04444" />
          <Text style={styles.logoutText} allowFontScaling={false}>{t('drawer.logout')}</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={logoutPromptVisible} transparent animationType="fade" onRequestClose={() => setLogoutPromptVisible(false)}>
        <View style={styles.logoutOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={() => setLogoutPromptVisible(false)} />
          <View style={styles.logoutCard}>
            <View style={styles.logoutIconWrap}>
              <Ionicons name="log-out-outline" size={25} color="#D72752" />
            </View>
            <Text style={styles.logoutTitle} allowFontScaling={false}>Logout from Hisabi?</Text>
            <Text style={styles.logoutMessage} allowFontScaling={false}>You can login again with phone and your 6-digit PIN.</Text>
            <View style={styles.logoutActions}>
              <TouchableOpacity style={styles.logoutCancel} activeOpacity={0.78} onPress={() => setLogoutPromptVisible(false)}>
                <Text style={styles.logoutCancelText} allowFontScaling={false}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.logoutConfirm} activeOpacity={0.78} onPress={runLogout}>
                <Text style={styles.logoutConfirmText} allowFontScaling={false}>Logout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function DrawerNavigator({ navigation }: any) {
  const [drawerVisible, setDrawerVisible] = useState(false);

  const drawerNavigation: DrawerNavigation = {
    closeDrawer: () => setDrawerVisible(false),
    navigate: (route) => {
      if (route !== 'Business Dashboard') {
        navigation.navigate(route as never);
      }
      setDrawerVisible(false);
    },
    getParent: () => navigation,
  };

  const homeNavigation = {
    ...navigation,
    openDrawer: () => setDrawerVisible(true),
    closeDrawer: () => setDrawerVisible(false),
  };

  return (
    <View style={styles.root}>
      <HomeScreen navigation={homeNavigation} />
      <Modal visible={drawerVisible} transparent animationType="fade" onRequestClose={() => setDrawerVisible(false)}>
        <View style={styles.modalRoot}>
          <TouchableOpacity style={styles.drawerBackdrop} activeOpacity={1} onPress={() => setDrawerVisible(false)} />
          <View style={styles.drawerPanel}>
            <AppDrawerContent navigation={drawerNavigation} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.48)',
  },
  drawerPanel: {
    width: 320,
    maxWidth: '88%',
    backgroundColor: COLORS.white,
  },
  drawerShell: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  profileHeader: {
    minHeight: 152,
    backgroundColor: '#0A83D8',
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  profileGlowOne: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.16)',
    top: -58,
    left: -45,
  },
  profileGlowTwo: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(215,39,82,0.16)',
    right: -70,
    bottom: -72,
  },
  avatarFrame: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  businessName: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: '900',
  },
  emailText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
  },
  roleBadgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 6,
  },
  roleBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
    marginRight: 5,
  },
  roleBadgeText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '800',
  },
  menuScroll: {
    flex: 1,
  },
  menuContent: {
    paddingVertical: 10,
  },
  navRow: {
    minHeight: 48,
    marginHorizontal: 10,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  navRowActive: {
    backgroundColor: '#EEF7FF',
  },
  navRowRestricted: {
    opacity: 0.58,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  iconBoxActive: {
    backgroundColor: '#DFF0FF',
  },
  navLabel: {
    flex: 1,
    color: '#1F3440',
    fontSize: 14,
    fontWeight: '800',
  },
  navLabelActive: {
    color: COLORS.primary,
  },
  childWrap: {
    marginHorizontal: 12,
    marginLeft: 54,
    paddingLeft: 12,
    borderLeftWidth: 1,
    borderLeftColor: '#E6EBF1',
    paddingBottom: 4,
  },
  childRow: {
    minHeight: 34,
    borderRadius: 7,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  childRowActive: {
    backgroundColor: '#F3F9FF',
  },
  childRowRestricted: {
    opacity: 0.58,
  },
  childDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#B7BEC8',
    marginRight: 10,
  },
  childDotActive: {
    backgroundColor: COLORS.primary,
  },
  childLabel: {
    flex: 1,
    color: '#5E6875',
    fontSize: 12,
    fontWeight: '700',
  },
  childLabelActive: {
    color: COLORS.primary,
    fontWeight: '900',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#E7EBF0',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    backgroundColor: COLORS.white,
  },
  versionText: {
    color: '#8A929D',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
  },
  logoutButton: {
    height: 40,
    borderRadius: 8,
    backgroundColor: '#FFF4F4',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  logoutText: {
    color: '#E04444',
    fontSize: 13,
    fontWeight: '900',
  },
  logoutOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  logoutCard: {
    width: '100%',
    maxWidth: 310,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    padding: 18,
    alignItems: 'center',
    elevation: 10,
    shadowColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  logoutIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: '#FFF1F3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoutTitle: {
    color: '#1F3440',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  logoutMessage: {
    color: '#687080',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
    marginTop: 7,
    textAlign: 'center',
  },
  logoutActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  logoutCancel: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE5EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutCancelText: {
    color: '#687080',
    fontSize: 13,
    fontWeight: '900',
  },
  logoutConfirm: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#D72752',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutConfirmText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '900',
  },
});
