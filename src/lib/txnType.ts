import { colors as C } from '../../theme';
import type { Txn, TxnType } from '../../store';

// 'payout' isn't a stored type — it is an ordinary expense linked to the goal it
// came out of — but everywhere you CHOOSE what to record, it is a sixth option
// alongside the four real ones.
export type AddMode = TxnType | 'payout';

// One colour per kind of money movement, used everywhere that kind appears: the
// type picker, the amount in a transaction row, the records inside a goal. Learn
// it once and it reads the same on every screen.
//   red    money leaving you        green  money arriving
//   grey   moved between accounts   blue   set aside into a goal
//   orange spent out of a goal
//
// A function, not a frozen table: `colors` is swapped wholesale when the theme
// changes, so a table built once at import would keep the light palette in dark
// mode. This reads the live value on every call.
export const typeColor = (t: AddMode): string =>
  ({ expense: C.danger, income: C.positive, transfer: C.inkSoft, save: C.primary, payout: C.warn }[t]);

// Label and glyph never change with the theme, so these can be a plain table.
export const TYPE_META: Record<AddMode, { label: string; icon: string }> = {
  expense: { label: 'Expense', icon: 'arrow-up-circle-outline' },
  income: { label: 'Income', icon: 'arrow-down-circle-outline' },
  transfer: { label: 'Transfer', icon: 'swap-horizontal' },
  save: { label: 'Save', icon: 'piggy-bank-outline' },
  payout: { label: 'Pay out', icon: 'hand-coin-outline' },
};

// Classify a transaction exhaustively.
//
// The bug this exists to prevent: `if (t.type === 'expense') … else …` silently
// treats a transfer as income (or the reverse), which quietly corrupts every
// total that pattern feeds. Because the handler object requires a branch for
// every type, adding a new transaction type breaks each call site at compile
// time instead of producing wrong numbers at runtime.
export function byType<T>(t: { type: TxnType }, h: { expense: () => T; income: () => T; transfer: () => T; save: () => T }): T {
  switch (t.type) {
    case 'expense':
      return h.expense();
    case 'income':
      return h.income();
    case 'transfer':
      return h.transfer();
    case 'save':
      return h.save();
    default: {
      // a new TxnType makes this line fail to compile
      const unreachable: never = t.type;
      return unreachable;
    }
  }
}

// Signed effect on the spending totals: expenses take, income gives, transfers
// and saves do neither. A save DOES reduce what you have left to spend, but that
// is done by the savings record paired with it — counting the row here as well
// would take the money twice.
export const flowSign = (t: { type: TxnType }): -1 | 0 | 1 =>
  byType(t, { expense: () => -1 as const, income: () => 1 as const, transfer: () => 0 as const, save: () => 0 as const });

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
    // Earmarking money doesn't move it. The account it is tagged to is where the
    // set-aside money still sits, which is why the balance must not change.
    save: () => 0,
  });
}
