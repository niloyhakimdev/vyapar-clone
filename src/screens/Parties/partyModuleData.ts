export type PartyKind = 'customer' | 'supplier';
export type BalanceType = 'receivable' | 'payable' | 'zero';

export type PartyModuleRecord = {
  id: string;
  name: string;
  kind: PartyKind;
  phone: string;
  email?: string;
  address: string;
  balance: number;
  balanceType: BalanceType;
  lastTransactionDate: string;
  lastPurchaseDate?: string;
  active: boolean;
  creditLimit?: number;
};

export type StatementRecord = {
  id: string;
  date: string;
  partyName: string;
  transactionNo: string;
  type: string;
  debit: number;
  credit: number;
  balance: number;
};

export const money = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const compactMoney = (amount: number) =>
  `\u09F3 ${Number(amount || 0).toLocaleString('en-US')}`;

export const summarizeParties = (parties: PartyModuleRecord[]) => {
  const receivable = parties
    .filter((party) => party.balanceType === 'receivable')
    .reduce((sum, party) => sum + party.balance, 0);
  const payable = parties
    .filter((party) => party.balanceType === 'payable')
    .reduce((sum, party) => sum + party.balance, 0);

  return {
    total: parties.length,
    active: parties.filter((party) => party.active).length,
    receivable,
    payable,
    net: receivable - payable,
  };
};
