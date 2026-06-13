import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import DrawerNavigator from './DrawerNavigator';
import AddPartyScreen from '../screens/Parties/AddPartyScreen';
import {
  CustomersScreen,
  PartyBalanceScreen,
  PartyLedgerScreen,
  PartyStatementScreen,
  SuppliersScreen,
} from '../screens/Parties/PartiesModuleScreens';
import AddItemScreen from '../screens/Items/AddItemScreen';
import AddItemUnitScreen from '../screens/Items/AddItemUnitScreen';
import ItemDetailsScreen from '../screens/Items/ItemDetailsScreen';
import AdjustStockScreen from '../screens/Items/AdjustStockScreen';
import SaleListScreen from '../screens/Sales/SaleListScreen';
import SaleDetailsScreen from '../screens/Sales/SaleDetailsScreen';
import SaleInvoiceScreen from '../screens/Sales/SaleInvoiceScreen';
import InvoicePreviewScreen from '../screens/Sales/InvoicePreviewScreen';
import InvoiceSettingsScreen from '../screens/Sales/InvoiceSettingsScreen';
import AddItemsToSaleScreen from '../screens/Sales/AddItemsToSaleScreen';
import SaleReturnListScreen from '../screens/Sales/SaleReturnListScreen';
import CreditNoteScreen from '../screens/Sales/CreditNoteScreen';
import OrdersScreen from '../screens/Sales/OrdersScreen';
import SaleOrderDetailScreen from '../screens/Sales/SaleOrderDetailScreen';
import SaleOrderPreviewScreen from '../screens/Sales/SaleOrderPreviewScreen';
import SaleOrderScreen from '../screens/Sales/SaleOrderScreen';
import EstimateDetailScreen from '../screens/Sales/EstimateDetailScreen';
import EstimateDetailsScreen from '../screens/Sales/EstimateDetailsScreen';
import EstimatePreviewScreen from '../screens/Sales/EstimatePreviewScreen';
import EstimateQuotationScreen from '../screens/Sales/EstimateQuotationScreen';
import DeliveryNoteDetailScreen from '../screens/Sales/DeliveryNoteDetailScreen';
import DeliveryNoteDetailsScreen from '../screens/Sales/DeliveryNoteDetailsScreen';
import DeliveryNotePreviewScreen from '../screens/Sales/DeliveryNotePreviewScreen';
import DeliveryNoteScreen from '../screens/Sales/DeliveryNoteScreen';
import PurchaseScreen from '../screens/Purchases/PurchaseScreen';
import DebitNoteScreen from '../screens/Purchases/DebitNoteScreen';
import PurchaseOrderScreen from '../screens/Purchases/PurchaseOrderScreen';
import {
  PurchaseDetailsScreen,
  PurchaseListScreen,
  PurchaseOrderDetailScreen,
  PurchaseOrderListScreen,
  PurchaseReturnDetailScreen,
  PurchaseReturnListScreen,
} from '../screens/Purchases/PurchaseModuleScreens';
import PaymentInTransactionsScreen from '../screens/Payments/PaymentInTransactionsScreen';
import PaymentInDetailsScreen from '../screens/Payments/PaymentInDetailsScreen';
import PaymentInScreen from '../screens/Payments/PaymentInScreen';
import PaymentOutScreen from '../screens/Payments/PaymentOutScreen';
import PaymentOutTransactionsScreen from '../screens/Payments/PaymentOutTransactionsScreen';
import PaymentOutDetailsScreen from '../screens/Payments/PaymentOutDetailsScreen';
import ExpenseScreen from '../screens/Expenses/ExpenseScreen';
import {
  ExpenseCategoryDetailsScreen,
  ExpenseItemDetailsScreen,
  ExpenseOverviewScreen,
} from '../screens/Expenses/ExpenseModuleScreens';
import PartyTransferScreen from '../screens/Transfers/PartyTransferScreen';
import BusinessDashboardScreen from '../screens/Dashboard/BusinessDashboardScreen';
import BusinessProfileScreen from '../screens/Business/BusinessProfileScreen';
import PartyDetailsScreen from '../screens/Home/PartyDetailsScreen';
import {
  InventoryCategoriesScreen,
  InventoryItemsListScreen,
  InventoryLowStockScreen,
  InventoryReportScreen,
  InventoryUnitsScreen,
} from '../screens/Inventory/InventoryModuleScreens';
import {
  AddBankAccountScreen,
  AddLoanAccountScreen,
  BankAccountsListScreen,
  BankDetailsScreen,
  BankTransferScreen,
  CashInHandScreen,
  ChequeListScreen,
  LoanAccountListScreen,
} from '../screens/CashBank/CashBankScreens';
import SalesReportScreen from '../screens/Reports/SalesReportScreen';
import PurchaseReportScreen from '../screens/Reports/PurchaseReportScreen';
import ExpenseReportScreen, {
  ExpenseCategoryReportScreen,
  ExpenseItemReportScreen,
  ExpenseTransactionReportScreen,
} from '../screens/Reports/ExpenseReportScreen';
import ProfitLossReportScreen from '../screens/Reports/ProfitLossReportScreen';
import BalanceSheetReportScreen from '../screens/Reports/BalanceSheetReportScreen';
import CashflowReportScreen from '../screens/Reports/CashflowReportScreen';
import {
  AppInvoiceSettingsScreen,
  CompanySettingsScreen,
  LanguageSettingsScreen,
  PrinterSetupScreen,
  TaxSettingsScreen,
  ThemeSettingsScreen,
  UserRolesScreen,
} from '../screens/Settings/SettingsScreens';
import { BackupRestoreScreen, ExportDataScreen, ImportDataScreen } from '../screens/Utilities/UtilityScreens';
import StockReportsScreen, {
  ItemDetailReportScreen,
  ItemBatchReportScreen,
  ItemReportByPartyScreen,
  ItemSerialReportScreen,
  ItemWiseDiscountReportScreen,
  ItemWiseProfitLossReportScreen,
  LowStockSummaryReportScreen,
  SalePurchaseByItemCategoryScreen,
  StockDetailReportScreen,
  StockSummaryByItemCategoryScreen,
  StockSummaryReportScreen,
} from '../screens/Reports/StockReportScreen';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {/* Root a Drawer thakbe */}
      <Stack.Screen name="DrawerRoot" component={DrawerNavigator} />
      {/* Full screen modal ba new page er jonno ei stack gulo */}
      <Stack.Screen name="AddParty" component={AddPartyScreen} />
      <Stack.Screen name="Customers" component={CustomersScreen} />
      <Stack.Screen name="Suppliers" component={SuppliersScreen} />
      <Stack.Screen name="PartyStatement" component={PartyStatementScreen} />
      <Stack.Screen name="PartyLedger" component={PartyLedgerScreen} />
      <Stack.Screen name="PartyBalance" component={PartyBalanceScreen} />
      <Stack.Screen name="PartyDetailsView" component={PartyDetailsScreen} />
      <Stack.Screen name="AddItem" component={AddItemScreen} />
      <Stack.Screen name="AddItemUnit" component={AddItemUnitScreen} />
      <Stack.Screen name="ItemDetails" component={ItemDetailsScreen} />
      <Stack.Screen name="AdjustStock" component={AdjustStockScreen} />
      <Stack.Screen name="SaleList" component={SaleListScreen} />
      <Stack.Screen name="SaleDetails" component={SaleDetailsScreen} />
      <Stack.Screen name="SaleInvoice" component={SaleInvoiceScreen} />
      <Stack.Screen name="InvoicePreview" component={InvoicePreviewScreen} />
      <Stack.Screen name="InvoiceSettings" component={InvoiceSettingsScreen} />
      <Stack.Screen name="AddItemsToSale" component={AddItemsToSaleScreen} />
      <Stack.Screen name="SaleReturnList" component={SaleReturnListScreen} />
      <Stack.Screen name="CreditNote" component={CreditNoteScreen} />
      <Stack.Screen name="Orders" component={OrdersScreen} />
      <Stack.Screen name="SaleOrderDetail" component={SaleOrderDetailScreen} />
      <Stack.Screen name="SaleOrder" component={SaleOrderScreen} />
      <Stack.Screen name="SaleOrderPreview" component={SaleOrderPreviewScreen} />
      <Stack.Screen name="EstimateDetails" component={EstimateDetailsScreen} />
      <Stack.Screen name="EstimateDetail" component={EstimateDetailScreen} />
      <Stack.Screen name="EstimateQuotation" component={EstimateQuotationScreen} />
      <Stack.Screen name="EstimatePreview" component={EstimatePreviewScreen} />
      <Stack.Screen name="DeliveryNoteDetails" component={DeliveryNoteDetailsScreen} />
      <Stack.Screen name="DeliveryNoteDetail" component={DeliveryNoteDetailScreen} />
      <Stack.Screen name="DeliveryNote" component={DeliveryNoteScreen} />
      <Stack.Screen name="DeliveryNotePreview" component={DeliveryNotePreviewScreen} />
      <Stack.Screen name="PurchaseList" component={PurchaseListScreen} />
      <Stack.Screen name="PurchaseDetails" component={PurchaseDetailsScreen} />
      <Stack.Screen name="Purchase" component={PurchaseScreen} />
      <Stack.Screen name="PurchaseReturnList" component={PurchaseReturnListScreen} />
      <Stack.Screen name="PurchaseReturnDetail" component={PurchaseReturnDetailScreen} />
      <Stack.Screen name="DebitNote" component={DebitNoteScreen} />
      <Stack.Screen name="PurchaseOrderList" component={PurchaseOrderListScreen} />
      <Stack.Screen name="PurchaseOrderDetail" component={PurchaseOrderDetailScreen} />
      <Stack.Screen name="PurchaseOrder" component={PurchaseOrderScreen} />
      <Stack.Screen name="PaymentInTransactions" component={PaymentInTransactionsScreen} />
      <Stack.Screen name="PaymentInDetails" component={PaymentInDetailsScreen} />
      <Stack.Screen name="PaymentIn" component={PaymentInScreen} />
      <Stack.Screen name="PaymentOutTransactions" component={PaymentOutTransactionsScreen} />
      <Stack.Screen name="PaymentOutDetails" component={PaymentOutDetailsScreen} />
      <Stack.Screen name="PaymentOut" component={PaymentOutScreen} />
      <Stack.Screen name="ExpenseOverview" component={ExpenseOverviewScreen} />
      <Stack.Screen name="ExpenseCategoryDetails" component={ExpenseCategoryDetailsScreen} />
      <Stack.Screen name="ExpenseItemDetails" component={ExpenseItemDetailsScreen} />
      <Stack.Screen name="Expense" component={ExpenseScreen} />
      <Stack.Screen name="PartyTransfer" component={PartyTransferScreen} />
      <Stack.Screen name="BusinessDashboard" component={BusinessDashboardScreen} />
      <Stack.Screen name="BusinessProfile" component={BusinessProfileScreen} />
      <Stack.Screen name="InventoryItemsList" component={InventoryItemsListScreen} />
      <Stack.Screen name="InventoryCategories" component={InventoryCategoriesScreen} />
      <Stack.Screen name="InventoryUnits" component={InventoryUnitsScreen} />
      <Stack.Screen name="InventoryLowStock" component={InventoryLowStockScreen} />
      <Stack.Screen name="InventoryReport" component={InventoryReportScreen} />
      <Stack.Screen name="BankAccountsList" component={BankAccountsListScreen} />
      <Stack.Screen name="AddBankAccount" component={AddBankAccountScreen} />
      <Stack.Screen name="BankDetails" component={BankDetailsScreen} />
      <Stack.Screen name="BankTransfer" component={BankTransferScreen} />
      <Stack.Screen name="CashInHand" component={CashInHandScreen} />
      <Stack.Screen name="LoanAccountList" component={LoanAccountListScreen} />
      <Stack.Screen name="AddLoanAccount" component={AddLoanAccountScreen} />
      <Stack.Screen name="ChequeList" component={ChequeListScreen} />
      <Stack.Screen name="SalesReport" component={SalesReportScreen} />
      <Stack.Screen name="PurchaseReport" component={PurchaseReportScreen} />
      <Stack.Screen name="ExpenseReport" component={ExpenseReportScreen} />
      <Stack.Screen name="ExpenseTransactionReport" component={ExpenseTransactionReportScreen} />
      <Stack.Screen name="ExpenseCategoryReport" component={ExpenseCategoryReportScreen} />
      <Stack.Screen name="ExpenseItemReport" component={ExpenseItemReportScreen} />
      <Stack.Screen name="ProfitLossReport" component={ProfitLossReportScreen} />
      <Stack.Screen name="BalanceSheetReport" component={BalanceSheetReportScreen} />
      <Stack.Screen name="CashflowReport" component={CashflowReportScreen} />
      <Stack.Screen name="BackupRestore" component={BackupRestoreScreen} />
      <Stack.Screen name="ImportData" component={ImportDataScreen} />
      <Stack.Screen name="ExportData" component={ExportDataScreen} />
      <Stack.Screen name="CompanySettings" component={CompanySettingsScreen} />
      <Stack.Screen name="AppInvoiceSettings" component={AppInvoiceSettingsScreen} />
      <Stack.Screen name="TaxSettings" component={TaxSettingsScreen} />
      <Stack.Screen name="UserRoles" component={UserRolesScreen} />
      <Stack.Screen name="PrinterSetup" component={PrinterSetupScreen} />
      <Stack.Screen name="ThemeSettings" component={ThemeSettingsScreen} />
      <Stack.Screen name="LanguageSettings" component={LanguageSettingsScreen} />
      <Stack.Screen name="StockReports" component={StockReportsScreen} />
      <Stack.Screen name="StockSummaryReport" component={StockSummaryReportScreen} />
      <Stack.Screen name="ItemReportByParty" component={ItemReportByPartyScreen} />
      <Stack.Screen name="ItemWiseProfitLoss" component={ItemWiseProfitLossReportScreen} />
      <Stack.Screen name="LowStockSummaryReport" component={LowStockSummaryReportScreen} />
      <Stack.Screen name="ItemDetailReport" component={ItemDetailReportScreen} />
      <Stack.Screen name="StockDetailReport" component={StockDetailReportScreen} />
      <Stack.Screen name="SalePurchaseByItemCategory" component={SalePurchaseByItemCategoryScreen} />
      <Stack.Screen name="StockSummaryByItemCategory" component={StockSummaryByItemCategoryScreen} />
      <Stack.Screen name="ItemBatchReport" component={ItemBatchReportScreen} />
      <Stack.Screen name="ItemSerialReport" component={ItemSerialReportScreen} />
      <Stack.Screen name="ItemWiseDiscountReport" component={ItemWiseDiscountReportScreen} />
    </Stack.Navigator>
  );
}
