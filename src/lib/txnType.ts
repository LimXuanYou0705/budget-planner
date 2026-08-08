import type { Txn, TxnType } from '../../store';

// Classify a transaction exhaustively.
//
// The bug this exists to prevent: `if (t.type === 'expense') … else …` silently
// treats a transfer as income (or the reverse), which quietly corrupts every
// total that pattern feeds. Because the handler object requires a branch for
// every type, adding a new transaction type breaks each call site at compile
// time instead of producing wrong numbers at runtime.
export function byType<T>(t: { type: TxnType }, h: { expense: () => T; income: () => T; transfer: () => T }): T {
  switch (t.type) {
    case 'expense':
      return h.expense();
    case 'income':
      return h.income();
    case 'transfer':
      return h.transfer();
    default: {
      // a new TxnType makes this line fail to compile
      const unreachable: never = t.type;
      return unreachable;
    }
  }
}

// Signed effect on spendable money: expenses take, income gives, transfers do
// neither because the money is still yours.
export const flowSign = (t: { type: TxnType }): -1 | 0 | 1 =>
  byType(t, { expense: () => -1 as const, income: () => 1 as const, transfer: () => 0 as const });

// Does this transaction move money in or out of `accountId`? Returns the signed
// amount for that account: a transfer is negative for its source and positive
// for its destination, so both sides of one row are handled here.
export function accountDelta(t: Txn, accountId: string): number {
  return byType(t, {
    expense: () => (t.accountId === accountId ? -t.amount : 0),
    income: () => (t.accountId === accountId ? t.amount : 0),
    transfer: () => {
      if (t.accountId === accountId) return -t.amount;
      if (t.toAccountId === accountId) return t.amount;
      return 0;
    },
  });
}
