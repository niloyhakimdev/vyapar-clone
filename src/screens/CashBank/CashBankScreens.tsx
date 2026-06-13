import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../constants/theme';
import { useAuthStore } from '../../store/useAuthStore';
import {
  CashAccountRow,
  CashTransactionRow,
  ChequeRow,
  ChequeStatus as ServiceChequeStatus,
  deleteCheque,
  ensureDefaultCashAccount,
  listCashAccounts,
  listCashTransactions,
  listCheques,
  recordCashTransaction,
  saveCashAccount,
  transferCash,
  updateChequeStatus,
} from '../../services/CashBankService';
import { exportAndShareReport } from '../../services/ActionService';

type TransferMode = 'deposit' | 'withdraw';
type ChequeStatus = ServiceChequeStatus;

type BankTransactionType = 'opening' | 'deposit' | 'withdraw' | 'transfer' | 'sale' | 'purchase' | 'adjustment';
type CashTransactionType = 'in' | 'out';
type LoanAccountRecord = {
  id: string;
  accountName: string;
  accountNumber: string;
  lenderBank: string;
  description: string;
  openingBalance: number;
  balanceDate: string;
  receivedIn: string;
  interestRate: number;
  durationMonths: number;
  processingFee: number;
};

type BankTransactionRecord = {
  id: string;
  title: string;
  date: string;
  amount: number;
  type: BankTransactionType;
};

type BankAccountRecord = {
  id: string;
  name: string;
  accountNumber: string;
  balance: number;
  printOnInvoice: boolean;
  holderName: string;
  swiftCode: string;
  branchName: string;
  asOnDate: string;
  transactions: BankTransactionRecord[];
};

type CashTransactionRecord = {
  id: string;
  title: string;
  date: string;
  amount: number;
  direction: CashTransactionType;
  route?: string;
  params?: Record<string, string>;
};

type ChequeRecord = {
  id: string;
  chequeNo: string;
  bank: string;
  party: string;
  amount: number;
  status: ChequeStatus;
  direction: 'incoming' | 'outgoing';
  date: string;
};

const money = (amount: number) =>
  `\u09F3 ${Number(Math.abs(amount || 0)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const parseInputDate = (value: string) => {
  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!match) {
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
  }
  const [, day, month, year] = match;
  const fullYear = Number(year.length === 2 ? `20${year}` : year);
  return new Date(fullYear, Number(month) - 1, Number(day)).toISOString();
};

const formatInputDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });

const mapBankAccount = (row: CashAccountRow, transactions: BankTransactionRecord[] = []): BankAccountRecord => ({
  id: row.id,
  name: row.name,
  accountNumber: row.account_no || '',
  balance: Number(row.current_balance ?? 0),
  printOnInvoice: false,
  holderName: row.bank_name || row.name,
  swiftCode: '',
  branchName: row.notes || '',
  asOnDate: '',
  transactions,
});

const mapBankTransaction = (row: CashTransactionRow): BankTransactionRecord => ({
  id: row.id,
  title: row.notes || row.reference_no || (row.direction === 'in' ? 'Bank deposit' : 'Bank withdraw'),
  date: formatDate(row.transaction_date),
  amount: row.direction === 'in' ? Number(row.amount ?? 0) : -Number(row.amount ?? 0),
  type: row.method === 'transfer' ? 'transfer' : row.direction === 'in' ? 'deposit' : 'withdraw',
});

const mapCashTransaction = (row: CashTransactionRow): CashTransactionRecord => {
  const direction = row.direction === 'in' ? 'in' : 'out';
  const route =
    row.expense_id ? 'ExpenseItemDetails' : row.payment_id ? (direction === 'in' ? 'PaymentInDetails' : 'PaymentOutDetails') : undefined;
  let params: Record<string, string> | undefined;
  if (row.expense_id) {
    params = { itemId: row.expense_id };
  } else if (row.payment_id) {
    params = { paymentId: row.payment_id };
  }
  return {
    id: row.id,
    title: row.notes || row.reference_no || row.account_name || 'Cash transaction',
    date: formatDate(row.transaction_date),
    amount: Number(row.amount ?? 0),
    direction,
    route,
    params,
  };
};

const mapLoanAccount = (row: CashAccountRow): LoanAccountRecord => ({
  id: row.id,
  accountName: row.name,
  accountNumber: row.account_no || '',
  lenderBank: row.bank_name || '',
  description: row.notes || '',
  openingBalance: Number(row.current_balance ?? row.opening_balance ?? 0),
  balanceDate: '',
  receivedIn: 'Cash',
  interestRate: 0,
  durationMonths: 0,
  processingFee: 0,
});

const mapCheque = (row: ChequeRow): ChequeRecord => ({
  id: row.id,
  chequeNo: row.cheque_no,
  bank: row.bank_name || 'Bank',
  party: row.notes || row.party_id || 'Party',
  amount: Number(row.amount ?? 0),
  status: row.status,
  direction: row.direction === 'in' ? 'incoming' : 'outgoing',
  date: formatDate(row.due_date || row.issue_date),
});

export function BankAccountsListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [banks, setBanks] = useState<BankAccountRecord[]>([]);
  const [printBank, setPrintBank] = useState<BankAccountRecord | null>(null);
  const [transferVisible, setTransferVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listCashAccounts(companyId, 'bank')
        .then((rows) => {
          if (active) setBanks(rows.map((row) => mapBankAccount(row)));
        })
        .catch((error) => {
          console.warn('Failed to load bank accounts', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  const openTransfer = (mode: TransferMode = 'deposit') => {
    setTransferVisible(false);
    navigation.navigate('BankTransfer', { bankId: banks[0]?.id, mode });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Bank Accounts List" />
      <View style={styles.blueScreen}>
        <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          {banks.map((bank) => (
            <TouchableOpacity key={bank.id} style={styles.bankCard} activeOpacity={0.84} onPress={() => navigation.navigate('BankDetails', { bankId: bank.id })}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle} numberOfLines={1} allowFontScaling={false}>{bank.name}</Text>
                <Text style={styles.greenAmount} allowFontScaling={false}>{money(bank.balance)}</Text>
              </View>
              <Text style={styles.accountNo} numberOfLines={1} allowFontScaling={false}>{bank.accountNumber}</Text>
              <View style={styles.bankBottom}>
                <TouchableOpacity style={styles.printBadge} activeOpacity={0.75} onPress={() => setPrintBank(bank)}>
                  <Ionicons name="checkmark-circle-outline" size={16} color="#7E8491" />
                  <Text style={styles.printBadgeText} allowFontScaling={false}>PRINTING</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.shareButton} activeOpacity={0.75} onPress={() => exportAndShareReport('cashflow_reports', 'pdf')}>
                  <Ionicons name="share-social-outline" size={29} color="#747B8E" />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.twoButtonBar}>
          <TouchableOpacity style={styles.outlinePill} activeOpacity={0.82} onPress={() => navigation.navigate('AddBankAccount')}>
            <Text style={styles.outlinePillText} allowFontScaling={false}>Add Bank</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.redPill} activeOpacity={0.82} onPress={() => setTransferVisible(true)}>
            <Text style={styles.redPillText} allowFontScaling={false}>Deposit / Withdraw</Text>
          </TouchableOpacity>
        </View>
      </View>

      <PrintingSheet
        visible={!!printBank}
        enabled={!!printBank?.printOnInvoice}
        onClose={() => setPrintBank(null)}
        onToggle={() => {
          Alert.alert('Offline setting', 'Invoice bank printing can be configured from invoice templates in this offline build.');
        }}
      />

      <OptionSheet
        visible={transferVisible}
        title="Deposit / Withdraw"
        onClose={() => setTransferVisible(false)}
        rows={[
          { label: 'Bank to Cash Transfer', icon: 'cash-outline', onPress: () => openTransfer('withdraw') },
          { label: 'Cash to Bank Transfer', icon: 'business-outline', onPress: () => openTransfer('deposit') },
          { label: 'Bank to Bank Transfer', icon: 'swap-horizontal-outline', onPress: () => openTransfer('withdraw') },
          { label: 'Adjust Bank Balance', icon: 'options-outline', onPress: () => openTransfer('deposit') },
        ]}
      />
    </SafeAreaView>
  );
}

export function BankDetailsScreen({ navigation, route }: any) {
  const bankId = route?.params?.bankId as string | undefined;
  const companyId = useAuthStore((state) => state.companyId);
  const [bank, setBank] = useState<BankAccountRecord | null>(null);
  const [shareVisible, setShareVisible] = useState(false);
  const [printVisible, setPrintVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !bankId) return undefined;
      Promise.all([listCashAccounts(companyId, 'bank'), listCashTransactions(companyId, { accountId: bankId })])
        .then(([accounts, transactions]) => {
          if (!active) return;
          const row = accounts.find((item) => item.id === bankId);
          setBank(row ? mapBankAccount(row, transactions.map(mapBankTransaction)) : null);
        })
        .catch((error) => {
          console.warn('Failed to load bank details', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, bankId]),
  );

  if (!bank) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Header navigation={navigation} title="Bank Details" />
        <View style={[styles.blueScreen, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
          <Text style={styles.sheetBody} allowFontScaling={false}>Bank account not found in offline database.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        navigation={navigation}
        title="Bank Details"
        rightIcon="create-outline"
        onRightPress={() => navigation.navigate('AddBankAccount', { bankId: bank.id })}
        secondIcon="share-social-outline"
        onSecondPress={() => setShareVisible(true)}
      />
      <ScrollView style={styles.blueScreen} contentContainerStyle={styles.detailContent} showsVerticalScrollIndicator={false}>
        <View style={styles.bankNameStrip}>
          <Text style={styles.bankStripName} allowFontScaling={false}>{bank.holderName || bank.name}</Text>
        </View>
        <View style={styles.balanceCard}>
          <View>
            <Text style={styles.mutedLabel} allowFontScaling={false}>Balance</Text>
            <Text style={styles.bigGreenAmount} allowFontScaling={false}>{money(bank.balance)}</Text>
          </View>
          <TouchableOpacity style={styles.printBadge} activeOpacity={0.75} onPress={() => setPrintVisible(true)}>
            <Ionicons name="checkmark-circle-outline" size={16} color="#7E8491" />
            <Text style={styles.printBadgeText} allowFontScaling={false}>PRINTING</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.transactionPanel}>
          <View style={styles.tableHeadRow}>
            <Text style={styles.tableHeadText} allowFontScaling={false}>Transactions</Text>
            <Text style={styles.tableHeadText} allowFontScaling={false}>Amount</Text>
          </View>
          {bank.transactions.map((transaction) => (
            <View key={transaction.id} style={styles.transactionRow}>
              <View style={styles.transactionMain}>
                <Text style={styles.transactionTitle} numberOfLines={1} allowFontScaling={false}>{transaction.title}</Text>
                <Text style={styles.transactionDate} allowFontScaling={false}>{transaction.date}</Text>
              </View>
              <Text style={[styles.transactionAmount, transaction.amount < 0 && styles.redAmount]} allowFontScaling={false}>
                {money(transaction.amount)}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <TouchableOpacity style={styles.centerBottomButton} activeOpacity={0.86} onPress={() => navigation.navigate('BankTransfer', { bankId: bank.id })}>
        <Text style={styles.redPillText} allowFontScaling={false}>Deposit / Withdraw</Text>
      </TouchableOpacity>

      <ShareSheet visible={shareVisible} onClose={() => setShareVisible(false)} />
      <PrintingSheet
        visible={printVisible}
        enabled={bank.printOnInvoice}
        onClose={() => setPrintVisible(false)}
        onToggle={() => {
          Alert.alert('Offline setting', 'Invoice bank printing can be configured from invoice templates in this offline build.');
        }}
      />
    </SafeAreaView>
  );
}

export function AddBankAccountScreen({ navigation, route }: any) {
  const bankId = route?.params?.bankId as string | undefined;
  const companyId = useAuthStore((state) => state.companyId);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [asOnDate, setAsOnDate] = useState(formatInputDate(new Date()));
  const [printOnInvoice, setPrintOnInvoice] = useState(true);
  const [holderName, setHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [branchName, setBranchName] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId || !bankId) return undefined;
      listCashAccounts(companyId, 'bank')
        .then((rows) => {
          if (!active) return;
          const existing = rows.find((row) => row.id === bankId);
          if (!existing) return;
          setName(existing.name);
          setBalance(String(existing.current_balance ?? 0));
          setHolderName(existing.bank_name || '');
          setAccountNumber(existing.account_no || '');
          setBranchName(existing.notes || '');
        })
        .catch((error) => {
          console.warn('Failed to load bank edit form', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, bankId]),
  );

  const save = async () => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving bank.');
      return;
    }
    try {
      const bank = await saveCashAccount(companyId, {
        id: bankId,
        type: 'bank',
        name: name.trim() || holderName.trim() || 'Bank Account',
        bankName: holderName.trim() || name.trim(),
        accountNo: accountNumber.trim(),
        openingBalance: Number(balance || 0),
        currentBalance: Number(balance || 0),
        status: 'active',
        notes: [branchName, swiftCode ? `SWIFT: ${swiftCode}` : ''].filter(Boolean).join(' | '),
      });
      navigation.navigate('BankDetails', { bankId: bank.id });
    } catch (error) {
      console.warn('Failed to save bank account', error);
      Alert.alert('Could not save bank', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Add Bank Account" />
      <ScrollView style={styles.formScreen} contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <FormField placeholder="Bank Name / Account Display Name" value={name} onChangeText={setName} />
        <View style={styles.twoFields}>
          <FormField placeholder="Opening Balance" value={balance} onChangeText={setBalance} keyboardType="numeric" half />
          <FormField placeholder="As On date" value={asOnDate} onChangeText={setAsOnDate} half rightIcon="calendar-outline" />
        </View>
        <TouchableOpacity style={styles.toggleRow} activeOpacity={0.75} onPress={() => setPrintOnInvoice((value) => !value)}>
          <Text style={styles.toggleText} allowFontScaling={false}>Print bank details on invoices</Text>
          <View style={[styles.switchTrack, printOnInvoice && styles.switchTrackOn]}>
            <View style={[styles.switchKnob, printOnInvoice && styles.switchKnobOn]} />
          </View>
        </TouchableOpacity>
        <FormField placeholder="Account Holder Name" value={holderName} onChangeText={setHolderName} />
        <FormField placeholder="Account Number" value={accountNumber} onChangeText={setAccountNumber} keyboardType="numeric" />
        <FormField placeholder="SWIFT Code" value={swiftCode} onChangeText={setSwiftCode} />
        <FormField placeholder="Branch Name" value={branchName} onChangeText={setBranchName} />
      </ScrollView>
      <BottomSaveButton onPress={save} />
    </SafeAreaView>
  );
}

export function BankTransferScreen({ navigation, route }: any) {
  const bankId = route?.params?.bankId as string | undefined;
  const companyId = useAuthStore((state) => state.companyId);
  const [mode, setMode] = useState<TransferMode>(route?.params?.mode || 'deposit');
  const [date, setDate] = useState(formatInputDate(new Date()));
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [bank, setBank] = useState<BankAccountRecord | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listCashAccounts(companyId, 'bank')
        .then((rows) => {
          if (!active) return;
          const row = (bankId ? rows.find((item) => item.id === bankId) : rows[0]) ?? null;
          setBank(row ? mapBankAccount(row) : null);
        })
        .catch((error) => {
          console.warn('Failed to load transfer bank', error);
        });
      return () => {
        active = false;
      };
    }, [companyId, bankId]),
  );

  const save = async () => {
    if (!companyId || !bank) {
      Alert.alert('Bank account required', 'Please add a bank account before saving transfer.');
      return;
    }
    const value = Number(amount || 0);
    if (value <= 0) {
      Alert.alert('Invalid amount', 'Enter an amount greater than zero.');
      return;
    }
    try {
      const cash = await ensureDefaultCashAccount(companyId);
      await transferCash(companyId, {
        fromAccountId: mode === 'deposit' ? cash.id : bank.id,
        toAccountId: mode === 'deposit' ? bank.id : cash.id,
        amount: value,
        transactionDate: parseInputDate(date),
        method: 'transfer',
        notes: description || (mode === 'deposit' ? 'Cash to Bank Transfer' : 'Bank to Cash Transfer'),
      });
      navigation.navigate('BankAccountsList');
    } catch (error) {
      console.warn('Failed to save bank transfer', error);
      Alert.alert('Could not save transfer', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Bank Transfer" />
      <ScrollView style={styles.formScreen} contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.radioRow}>
          <RadioOption label="Deposit" active={mode === 'deposit'} onPress={() => setMode('deposit')} />
          <RadioOption label="Withdraw" active={mode === 'withdraw'} onPress={() => setMode('withdraw')} />
        </View>
        <FormField label="Transfer date" value={date} onChangeText={setDate} rightIcon="calendar-outline" />
        <FormField placeholder={mode === 'deposit' ? 'Deposit To' : 'Withdraw From'} value={bank?.name || 'Add bank first'} onChangeText={() => undefined} rightIcon="chevron-down" />
        <FormField label={mode === 'deposit' ? 'Withdraw From' : 'Deposit To'} value="Cash" onChangeText={() => undefined} editable={false} />
        <FormField placeholder="Enter Amount" value={amount} onChangeText={setAmount} keyboardType="numeric" />
        <FormField placeholder="Enter Description (Optional)" value={description} onChangeText={setDescription} multiline />
        <View style={styles.attachBox}>
          <Text style={styles.attachLabel} allowFontScaling={false}>Attach Image</Text>
          <Ionicons name="add-circle" size={20} color="#0A83D8" style={styles.attachPlus} />
          <Ionicons name="image-outline" size={45} color="#B8BDC7" />
        </View>
      </ScrollView>
      <BottomSaveButton onPress={save} />
    </SafeAreaView>
  );
}

export function CashInHandScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [balance, setBalance] = useState(0);
  const [cashAccountId, setCashAccountId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<CashTransactionRecord[]>([]);
  const [adjustVisible, setAdjustVisible] = useState(false);
  const [adjustMode, setAdjustMode] = useState<'add' | 'reduce'>('add');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustDate, setAdjustDate] = useState(formatInputDate(new Date()));
  const [adjustDescription, setAdjustDescription] = useState('');

  const refresh = useCallback(() => {
    let active = true;
    if (!companyId) return undefined;
    ensureDefaultCashAccount(companyId)
      .then(async (account) => {
        const rows = await listCashTransactions(companyId, { accountId: account.id });
        if (!active) return;
        setCashAccountId(account.id);
        setBalance(Number(account.current_balance ?? 0));
        setTransactions(rows.map(mapCashTransaction));
      })
      .catch((error) => {
        console.warn('Failed to load cash in hand', error);
      });
    return () => {
      active = false;
    };
  }, [companyId]);

  useFocusEffect(refresh);

  const saveAdjustment = async () => {
    if (!companyId || !cashAccountId) return;
    const value = Number(adjustAmount || 0);
    if (value <= 0) {
      Alert.alert('Invalid amount', 'Enter an amount greater than zero.');
      return;
    }
    await recordCashTransaction(companyId, {
      accountId: cashAccountId,
      direction: adjustMode === 'add' ? 'in' : 'out',
      amount: value,
      transactionDate: parseInputDate(adjustDate),
      method: 'adjustment',
      referenceNo: 'Cash Adjustment',
      notes: adjustDescription || 'Cash Adjustment',
    });
    setAdjustVisible(false);
    setAdjustAmount('');
    setAdjustDescription('');
    refresh();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Cash In-Hand" />
      <ScrollView style={styles.list} contentContainerStyle={styles.cashContent} showsVerticalScrollIndicator={false}>
        <View style={styles.cashCard}>
          <View>
            <Text style={styles.cashLabel} allowFontScaling={false}>Current Cash Balance</Text>
            <Text style={[styles.cashAmount, balance < 0 && styles.cashNegative]} allowFontScaling={false}>
              {balance < 0 ? `- ${money(balance)}` : money(balance)}
            </Text>
          </View>
          <Ionicons name="wallet-outline" size={32} color="#344C5C" />
        </View>
        <View style={styles.tableHeadRow}>
          <Text style={styles.tableHeadText} allowFontScaling={false}>Transaction Details</Text>
          <Text style={styles.tableHeadText} allowFontScaling={false}>Amount</Text>
        </View>
        {transactions.map((transaction) => (
          <TouchableOpacity
            key={transaction.id}
            style={styles.cashRow}
            activeOpacity={0.76}
            onPress={() => transaction.route && navigation.navigate(transaction.route, transaction.params)}
          >
            <View style={styles.transactionMain}>
              <Text style={styles.transactionTitle} numberOfLines={1} allowFontScaling={false}>{transaction.title}</Text>
              <Text style={styles.transactionDate} allowFontScaling={false}>{transaction.date}</Text>
            </View>
            <Text style={[styles.cashRowAmount, transaction.direction === 'out' ? styles.redAmount : styles.inAmount]} allowFontScaling={false}>
              {money(transaction.amount)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={styles.twoButtonBar}>
        <TouchableOpacity style={styles.outlinePill} activeOpacity={0.82} onPress={() => navigation.navigate('BankTransfer')}>
          <Text style={styles.outlinePillText} allowFontScaling={false}>Bank Transfer</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.redPill} activeOpacity={0.82} onPress={() => setAdjustVisible(true)}>
          <Text style={styles.redPillText} allowFontScaling={false}>Adjust Cash</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={adjustVisible} transparent animationType="fade" onRequestClose={() => setAdjustVisible(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setAdjustVisible(false)}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} allowFontScaling={false}>Adjust Cash</Text>
                <TouchableOpacity onPress={() => setAdjustVisible(false)}>
                  <Ionicons name="close" size={24} color="#8A91A0" />
                </TouchableOpacity>
              </View>
              <View style={styles.radioRow}>
                <RadioOption label="Add Cash" active={adjustMode === 'add'} onPress={() => setAdjustMode('add')} />
                <RadioOption label="Reduce Cash" active={adjustMode === 'reduce'} onPress={() => setAdjustMode('reduce')} />
              </View>
              <FormField label="Adjustment date" value={adjustDate} onChangeText={setAdjustDate} rightIcon="calendar-outline" />
              <FormField placeholder="Amount" value={adjustAmount} onChangeText={setAdjustAmount} keyboardType="numeric" />
              <FormField placeholder="Description" value={adjustDescription} onChangeText={setAdjustDescription} multiline />
              <TouchableOpacity style={styles.sheetSaveButton} activeOpacity={0.82} onPress={saveAdjustment}>
                <Text style={styles.sheetSaveText} allowFontScaling={false}>{adjustMode === 'add' ? 'Add Cash' : 'Reduce Cash'}</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

export function LoanAccountListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [loans, setLoans] = useState<LoanAccountRecord[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listCashAccounts(companyId, 'loan')
        .then((rows) => {
          if (active) setLoans(rows.map(mapLoanAccount));
        })
        .catch((error) => {
          console.warn('Failed to load loan accounts', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Loan Account" />
      <ScrollView style={styles.list} contentContainerStyle={[styles.listContent, !loans.length && styles.loanEmptyContent]} showsVerticalScrollIndicator={false}>
        {loans.length ? (
          loans.map((loan) => (
            <View key={loan.id} style={styles.loanCard}>
              <Text style={styles.cardTitle} allowFontScaling={false}>{loan.accountName}</Text>
              <Text style={styles.accountNo} allowFontScaling={false}>{loan.accountNumber || loan.lenderBank}</Text>
              <Text style={styles.redLoanAmount} allowFontScaling={false}>{money(loan.openingBalance)}</Text>
            </View>
          ))
        ) : (
          <View style={styles.emptyLoan}>
            <Ionicons name="cash-outline" size={74} color="#D8DCE3" />
            <Text style={styles.emptyLoanText} allowFontScaling={false}>Add your loan accounts and manage your Business Loans</Text>
          </View>
        )}
      </ScrollView>
      <TouchableOpacity style={styles.addLoanButton} activeOpacity={0.86} onPress={() => navigation.navigate('AddLoanAccount')}>
        <View style={styles.addIconCircle}>
          <Ionicons name="add" size={23} color="#EF1744" />
        </View>
        <Text style={styles.redPillText} allowFontScaling={false}>Add Loan Account</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

export function AddLoanAccountScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [lenderBank, setLenderBank] = useState('');
  const [description, setDescription] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [balanceDate, setBalanceDate] = useState(formatInputDate(new Date()));
  const [receivedIn, setReceivedIn] = useState('Cash');
  const [interestRate, setInterestRate] = useState('');
  const [durationMonths, setDurationMonths] = useState('');
  const [processingFee, setProcessingFee] = useState('');

  const save = async () => {
    if (!companyId) {
      Alert.alert('Offline DB not ready', 'Please login again before saving loan.');
      return;
    }
    try {
      await saveCashAccount(companyId, {
        type: 'loan',
        name: accountName.trim() || 'Loan Account',
        bankName: lenderBank.trim(),
        accountNo: accountNumber.trim(),
        openingBalance: Number(openingBalance || 0),
        currentBalance: Number(openingBalance || 0),
        status: 'active',
        notes: [
          description,
          `Received in: ${receivedIn}`,
          interestRate ? `Interest: ${interestRate}%` : '',
          durationMonths ? `Duration: ${durationMonths} months` : '',
          processingFee ? `Fee: ${processingFee}` : '',
          `Date: ${balanceDate}`,
        ].filter(Boolean).join(' | '),
      });
      navigation.navigate('LoanAccountList');
    } catch (error) {
      console.warn('Failed to save loan account', error);
      Alert.alert('Could not save loan', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Add Loan Account" />
      <ScrollView style={styles.formScreen} contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <FormField placeholder="Account Name *" value={accountName} onChangeText={setAccountName} />
        <FormField placeholder="Account Number" value={accountNumber} onChangeText={setAccountNumber} keyboardType="numeric" />
        <FormField placeholder="Lender Bank" value={lenderBank} onChangeText={setLenderBank} />
        <FormField placeholder="Description" value={description} onChangeText={setDescription} />
        <View style={styles.formDivider} />
        <View style={styles.twoFields}>
          <FormField placeholder="Opening Balance" value={openingBalance} onChangeText={setOpeningBalance} keyboardType="numeric" half />
          <FormField label="Balance as of" value={balanceDate} onChangeText={setBalanceDate} rightIcon="calendar-outline" half />
        </View>
        <FormField label="Loan Received in" value={receivedIn} onChangeText={setReceivedIn} rightIcon="chevron-down" />
        <View style={styles.twoFields}>
          <FormField placeholder="Interest Rate... %" value={interestRate} onChangeText={setInterestRate} keyboardType="numeric" half />
          <FormField placeholder="Duration (Months)" value={durationMonths} onChangeText={setDurationMonths} keyboardType="numeric" half />
        </View>
        <FormField placeholder="Processing Fee" value={processingFee} onChangeText={setProcessingFee} keyboardType="numeric" />
      </ScrollView>
      <BottomSaveButton onPress={save} />
    </SafeAreaView>
  );
}

export function ChequeListScreen({ navigation }: any) {
  const companyId = useAuthStore((state) => state.companyId);
  const [chequeList, setChequeList] = useState<ChequeRecord[]>([]);

  const updateStatus = async (id: string, status: ChequeStatus) => {
    await updateChequeStatus(id, status);
    if (companyId) setChequeList((await listCheques(companyId)).map(mapCheque));
  };

  const remove = async (id: string) => {
    await deleteCheque(id);
    if (companyId) setChequeList((await listCheques(companyId)).map(mapCheque));
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (!companyId) return undefined;
      listCheques(companyId)
        .then((rows) => {
          if (active) setChequeList(rows.map(mapCheque));
        })
        .catch((error) => {
          console.warn('Failed to load cheques', error);
        });
      return () => {
        active = false;
      };
    }, [companyId]),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header navigation={navigation} title="Cheque" rightIcon="search-outline" />
      <View style={styles.blueScreen}>
        <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          {chequeList.map((cheque) => (
            <View key={cheque.id} style={styles.chequeCard}>
              <View style={styles.cardTop}>
                <View style={styles.transactionMain}>
                  <Text style={styles.cardTitle} numberOfLines={1} allowFontScaling={false}>{cheque.party}</Text>
                  <Text style={styles.accountNo} allowFontScaling={false}>{cheque.chequeNo} • {cheque.bank}</Text>
                </View>
                <ChequeBadge status={cheque.status} />
              </View>
              <View style={styles.chequeMetaRow}>
                <Text style={styles.transactionDate} allowFontScaling={false}>{cheque.date}</Text>
                <Text style={cheque.direction === 'incoming' ? styles.inAmount : styles.redAmount} allowFontScaling={false}>{money(cheque.amount)}</Text>
              </View>
              <View style={styles.chequeActions}>
                <SmallAction label="Cleared" onPress={() => updateStatus(cheque.id, 'cleared')} />
                <SmallAction label="Bounced" onPress={() => updateStatus(cheque.id, 'bounced')} />
                <SmallAction label="Delete" danger onPress={() => remove(cheque.id)} />
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function Header({
  navigation,
  title,
  rightIcon,
  secondIcon,
  onRightPress,
  onSecondPress,
}: {
  navigation: any;
  title: string;
  rightIcon?: string;
  secondIcon?: string;
  onRightPress?: () => void;
  onSecondPress?: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={25} color="#29475B" />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>{title}</Text>
      {rightIcon ? (
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onRightPress}>
          <Ionicons name={rightIcon as any} size={26} color="#747B8E" />
        </TouchableOpacity>
      ) : null}
      {secondIcon ? (
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={onSecondPress}>
          <Ionicons name={secondIcon as any} size={26} color="#747B8E" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function FormField({
  placeholder,
  label,
  value,
  onChangeText,
  keyboardType,
  multiline,
  rightIcon,
  half,
  editable = true,
}: {
  placeholder?: string;
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType?: 'default' | 'numeric';
  multiline?: boolean;
  rightIcon?: string;
  half?: boolean;
  editable?: boolean;
}) {
  return (
    <View style={[styles.fieldBox, half && styles.halfField, multiline && styles.multilineField]}>
      {label ? <Text style={styles.fieldLabel} allowFontScaling={false}>{label}</Text> : null}
      <TextInput
        style={[styles.fieldInput, multiline && styles.multilineInput, !editable && styles.disabledInput]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#7F858F"
        keyboardType={keyboardType || 'default'}
        multiline={multiline}
        editable={editable}
        allowFontScaling={false}
      />
      {rightIcon ? <Ionicons name={rightIcon as any} size={24} color="#087EA3" style={styles.fieldIcon} /> : null}
    </View>
  );
}

function RadioOption({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.radioOption} activeOpacity={0.75} onPress={onPress}>
      <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
        {active ? <View style={styles.radioInner} /> : null}
      </View>
      <Text style={styles.radioText} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function BottomSaveButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.bottomSave} activeOpacity={0.84} onPress={onPress}>
      <Text style={styles.bottomSaveText} allowFontScaling={false}>Save</Text>
    </TouchableOpacity>
  );
}

function PrintingSheet({ visible, enabled, onClose, onToggle }: { visible: boolean; enabled: boolean; onClose: () => void; onToggle: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>Printing Option</Text>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color="#8A91A0" />
              </TouchableOpacity>
            </View>
            <View style={styles.previewIllustration}>
              <Ionicons name="document-text-outline" size={58} color="#0A83D8" />
              <View style={styles.previewLines}>
                <View style={styles.previewLine} />
                <View style={[styles.previewLine, styles.previewLineShort]} />
              </View>
            </View>
            <Text style={styles.sheetBody} allowFontScaling={false}>Bank details will appear on invoice when this option is enabled.</Text>
            <TouchableOpacity style={styles.toggleRow} activeOpacity={0.75} onPress={onToggle}>
              <Text style={styles.toggleText} allowFontScaling={false}>Print bank details on invoices</Text>
              <View style={[styles.switchTrack, enabled && styles.switchTrackOn]}>
                <View style={[styles.switchKnob, enabled && styles.switchKnobOn]} />
              </View>
            </TouchableOpacity>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function ShareSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <OptionSheet
      visible={visible}
      title="Share Bank Details"
      onClose={onClose}
      rows={[
        { label: 'WhatsApp', icon: 'logo-whatsapp', onPress: onClose },
        { label: 'SMS', icon: 'chatbox-ellipses-outline', onPress: onClose },
        { label: 'More', icon: 'ellipsis-horizontal', onPress: onClose },
      ]}
    />
  );
}

function OptionSheet({
  visible,
  title,
  rows,
  onClose,
}: {
  visible: boolean;
  title: string;
  rows: { label: string; icon: string; onPress: () => void }[];
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableWithoutFeedback>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle} allowFontScaling={false}>{title}</Text>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color="#8A91A0" />
              </TouchableOpacity>
            </View>
            {rows.map((row) => (
              <TouchableOpacity key={row.label} style={styles.sheetRow} activeOpacity={0.75} onPress={row.onPress}>
                <Ionicons name={row.icon as any} size={22} color="#087EA3" />
                <Text style={styles.sheetRowText} allowFontScaling={false}>{row.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

function ChequeBadge({ status }: { status: ChequeStatus }) {
  const color = status === 'cleared' ? '#16A873' : status === 'bounced' ? '#D85656' : '#C78011';
  const bg = status === 'cleared' ? '#DDF8EE' : status === 'bounced' ? '#FFF0F0' : '#FFF2D8';
  return (
    <View style={[styles.chequeBadge, { backgroundColor: bg }]}>
      <Text style={[styles.chequeBadgeText, { color }]} allowFontScaling={false}>{status.toUpperCase()}</Text>
    </View>
  );
}

function SmallAction({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.smallAction, danger && styles.smallActionDanger]} activeOpacity={0.75} onPress={onPress}>
      <Text style={[styles.smallActionText, danger && styles.smallActionTextDanger]} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: {
    height: 72,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E7EDF3',
  },
  headerIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: '#29475B', fontSize: 21, fontWeight: '900', marginLeft: 8 },
  blueScreen: { flex: 1, backgroundColor: '#DFF1FF' },
  list: { flex: 1, backgroundColor: COLORS.white },
  listContent: { padding: 14, paddingBottom: 112 },
  detailContent: { paddingBottom: 104 },
  bankCard: {
    minHeight: 132,
    backgroundColor: COLORS.white,
    borderRadius: 10,
    padding: 20,
    elevation: 2,
    shadowColor: '#6B8EA6',
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  cardTitle: { flexShrink: 1, color: '#2D3340', fontSize: 17, fontWeight: '900' },
  greenAmount: { color: '#16A873', fontSize: 17, fontWeight: '900' },
  accountNo: { color: '#7F8492', fontSize: 14, fontWeight: '800', marginTop: 24 },
  bankBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24 },
  printBadge: { height: 30, borderRadius: 15, backgroundColor: '#F1F2F6', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  printBadgeText: { color: '#7E8491', fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  shareButton: { width: 42, height: 38, alignItems: 'center', justifyContent: 'center' },
  twoButtonBar: { position: 'absolute', left: 18, right: 18, bottom: 18, height: 58, flexDirection: 'row', gap: 16 },
  outlinePill: { flex: 1, borderRadius: 29, borderWidth: 1.6, borderColor: '#EF1744', backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  outlinePillText: { color: '#D91D46', fontSize: 16, fontWeight: '900' },
  redPill: { flex: 1, borderRadius: 29, backgroundColor: '#EF1744', alignItems: 'center', justifyContent: 'center', elevation: 5 },
  redPillText: { color: COLORS.white, fontSize: 16, fontWeight: '900', textAlign: 'center' },
  centerBottomButton: { position: 'absolute', alignSelf: 'center', bottom: 20, minWidth: 280, height: 58, borderRadius: 29, backgroundColor: '#EF1744', alignItems: 'center', justifyContent: 'center', elevation: 6 },
  bankNameStrip: { minHeight: 78, backgroundColor: COLORS.white, justifyContent: 'center', paddingHorizontal: 30, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  bankStripName: { color: COLORS.textDark, fontSize: 18, fontWeight: '900' },
  balanceCard: { minHeight: 148, backgroundColor: COLORS.white, borderRadius: 12, margin: 15, padding: 24, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  mutedLabel: { color: '#7F8492', fontSize: 15, fontWeight: '900' },
  bigGreenAmount: { color: '#16A873', fontSize: 23, fontWeight: '900', marginTop: 28 },
  transactionPanel: { backgroundColor: COLORS.white, borderRadius: 10, marginHorizontal: 15, overflow: 'hidden', minHeight: 420 },
  tableHeadRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  tableHeadText: { color: '#596170', fontSize: 14, fontWeight: '900' },
  transactionRow: { minHeight: 86, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: '#EEF2F5' },
  transactionMain: { flex: 1, minWidth: 0, marginRight: 14 },
  transactionTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: '900' },
  transactionDate: { color: '#8C93A0', fontSize: 13, fontWeight: '700', marginTop: 10 },
  transactionAmount: { color: '#16A873', fontSize: 16, fontWeight: '900' },
  redAmount: { color: '#E05B75' },
  inAmount: { color: '#16A873' },
  formScreen: { flex: 1, backgroundColor: '#F5F6F8' },
  formContent: { padding: 22, paddingBottom: 92 },
  fieldBox: { minHeight: 58, borderRadius: 6, borderWidth: 1.2, borderColor: '#9BA3AE', backgroundColor: COLORS.white, justifyContent: 'center', marginBottom: 18 },
  halfField: { flex: 1 },
  multilineField: { minHeight: 112, justifyContent: 'flex-start' },
  fieldLabel: { position: 'absolute', top: -11, left: 14, backgroundColor: COLORS.white, color: '#6A7280', fontSize: 12, fontWeight: '800', paddingHorizontal: 5 },
  fieldInput: { color: '#29475B', fontSize: 16, fontWeight: '800', paddingHorizontal: 18, paddingRight: 48, minHeight: 56 },
  disabledInput: { color: '#B0B5BE' },
  multilineInput: { minHeight: 104, paddingTop: 18, textAlignVertical: 'top' },
  fieldIcon: { position: 'absolute', right: 16, top: 16 },
  twoFields: { flexDirection: 'row', gap: 18 },
  toggleRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, gap: 18 },
  toggleText: { flex: 1, color: '#2D3340', fontSize: 14, fontWeight: '800' },
  switchTrack: { width: 44, height: 24, borderRadius: 12, backgroundColor: '#D7DAE0', padding: 2, justifyContent: 'center' },
  switchTrackOn: { backgroundColor: '#BDEEDB' },
  switchKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#858A93' },
  switchKnobOn: { backgroundColor: '#16A873', transform: [{ translateX: 20 }] },
  bottomSave: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 58, backgroundColor: '#0A83D8', alignItems: 'center', justifyContent: 'center' },
  bottomSaveText: { color: COLORS.white, fontSize: 17, fontWeight: '900' },
  radioRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 30, gap: 20 },
  radioOption: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  radioOuter: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#A4ABB5', alignItems: 'center', justifyContent: 'center' },
  radioOuterActive: { borderColor: '#0A83D8' },
  radioInner: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#0A83D8' },
  radioText: { color: COLORS.textDark, fontSize: 17, fontWeight: '900' },
  attachBox: { height: 150, borderRadius: 6, borderWidth: 1.2, borderColor: '#9BA3AE', backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  attachLabel: { position: 'absolute', top: -11, left: 14, backgroundColor: COLORS.white, color: '#6A7280', fontSize: 12, fontWeight: '800', paddingHorizontal: 5 },
  attachPlus: { position: 'absolute', top: 58, left: '45%' },
  cashContent: { paddingBottom: 102 },
  cashCard: { minHeight: 136, margin: 30, marginBottom: 18, backgroundColor: '#D9FFF4', borderRadius: 8, padding: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cashLabel: { color: '#596170', fontSize: 16, fontWeight: '800' },
  cashAmount: { color: '#16A873', fontSize: 23, fontWeight: '900', marginTop: 22 },
  cashNegative: { color: '#E05B75' },
  cashRow: { minHeight: 102, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 30, borderBottomWidth: 1, borderBottomColor: '#E8EDF2' },
  cashRowAmount: { fontSize: 18, fontWeight: '900' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 22, paddingBottom: 20 },
  sheetHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EEF2F5' },
  sheetTitle: { color: COLORS.textDark, fontSize: 18, fontWeight: '900' },
  sheetBody: { color: '#687080', fontSize: 13, fontWeight: '700', lineHeight: 20, marginVertical: 16 },
  sheetRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: '#F0F2F5' },
  sheetRowText: { color: COLORS.textDark, fontSize: 15, fontWeight: '900' },
  sheetSaveButton: { height: 52, borderRadius: 10, backgroundColor: '#0A83D8', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  sheetSaveText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  previewIllustration: { height: 110, borderRadius: 12, backgroundColor: '#EAF6FF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 18 },
  previewLines: { width: 120, gap: 12 },
  previewLine: { height: 10, borderRadius: 5, backgroundColor: '#9ED4FF' },
  previewLineShort: { width: 84 },
  loanEmptyContent: { flexGrow: 1, justifyContent: 'center', paddingBottom: 150 },
  emptyLoan: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 52 },
  emptyLoanText: { color: '#7E8491', fontSize: 17, fontWeight: '800', textAlign: 'center', lineHeight: 28, marginTop: 18 },
  addLoanButton: { position: 'absolute', alignSelf: 'center', bottom: 28, minWidth: 280, height: 58, borderRadius: 29, backgroundColor: '#EF1744', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, elevation: 6 },
  addIconCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  loanCard: { minHeight: 118, borderRadius: 12, backgroundColor: COLORS.white, padding: 18, marginBottom: 14, elevation: 2 },
  redLoanAmount: { color: '#E05B75', fontSize: 16, fontWeight: '900', marginTop: 18 },
  formDivider: { height: 12, marginHorizontal: -22, backgroundColor: '#EEF1F5', marginBottom: 18 },
  chequeCard: { minHeight: 152, borderRadius: 12, backgroundColor: COLORS.white, padding: 18, marginBottom: 14, elevation: 2 },
  chequeBadge: { height: 30, borderRadius: 15, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  chequeBadgeText: { fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
  chequeMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  chequeActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  smallAction: { height: 34, borderRadius: 17, paddingHorizontal: 13, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center' },
  smallActionDanger: { backgroundColor: '#FFF0F0' },
  smallActionText: { color: '#087EA3', fontSize: 12, fontWeight: '900' },
  smallActionTextDanger: { color: COLORS.danger },
});
