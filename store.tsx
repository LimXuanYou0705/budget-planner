// App state — your real budget data lives here, and is saved on-device with
// AsyncStorage so it survives closing and reopening the app.

import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Two of these are not money leaving you, and must never reach a spending total:
//   'transfer' moves money between your own accounts — it changes per-account
//              balances and nothing else.
//   'save'     sets money aside into a goal. It changes NO account balance (the
//              money is still sitting in the same bank), but it does take the
//              amount out of what you have left to spend — which is done by the
//              savings record paired to it, never by this row.
// Classify with byType() from src/lib/txnType so a missed case is a compile error.
export type TxnType = 'expense' | 'income' | 'transfer' | 'save';

export type Txn = {
  id: string;
  amount: number;
  categoryId: string | null;
  type: TxnType;
  note: string;
  date: number;
  // Which AssetAccount the money left from / landed in. Optional: null means
  // "unassigned", which still counts toward every total — it just can't be
  // placed in a particular account when breaking the money down by location.
  accountId: string | null;
  // Destination account; only meaningful on a transfer, null otherwise.
  toAccountId: string | null;
  // Set only on an expense in a category flagged for fuel tracking. Nested
  // rather than four nullable columns, so "is this a fill" is one check and
  // deleting the transaction takes the measurement with it — nothing to pair.
  fuel: FuelFill | null;
  // Non-null when the app created this row rather than you logging it. 'salary'
  // is the monthly income posted on the 1st: making it a real record is what
  // lets your income be seen, edited, deleted and reconciled like anything else,
  // instead of being a constant added behind the scenes.
  origin: 'salary' | null;
};

export type Category = {
  id: string;
  name: string;
  icon: string;   // MaterialCommunityIcons name (e.g. 'cart', 'gas-station')
  color: string;
  budget: number; // sen — only meaningful on an expense category
  // What it labels. Expense and income barely overlap in practice (Food, Rent vs
  // Salary, Bonus), and a monthly budget means nothing on income — so the two
  // lists are kept apart. One array with a flag rather than two arrays, so
  // Txn.categoryId stays a single field with one place to look it up.
  kind: 'expense' | 'income';
  // Turns an expense in this category into a fuel fill: the Add form starts
  // asking for the odometer and the litres, which is the only way km/L can be
  // known — it cannot be derived from what the fuel cost.
  fuel: boolean;
  // Retired rather than removed. A category with transactions filed under it
  // can't be deleted without rewriting what those records say, so it is hidden
  // from the pickers instead and can be brought back at any time.
  archived: boolean;
};

export type Goal = {
  id: string;
  name: string;
  icon: string;   // MaterialCommunityIcons name
  color: string;
  target: number;        // sen — overall target (optional, 0 = none)
  monthlyTarget: number; // sen — how much you aim to save each month (0 = none)
  saved: number;         // sen accumulated so far (carries forward across months)
  kind: 'savings' | 'sinking'; // sinking = saving up for an annual / one-off bill
  // What this is actually for, in your own words — "3 months of expenses",
  // "renewal every January". A name has to stay short enough to fit a card; this
  // is where the reason lives.
  note: string;
  // Retired rather than removed. A goal with savings records behind it can't be
  // deleted without orphaning the transactions paired to them, so it is hidden
  // from the pickers instead. Its balance still counts toward what you own — the
  // money didn't go anywhere.
  archived: boolean;
  // Tracked, but not part of what you can actually get at — EPF, a locked
  // deposit, anything you're saving into and watching grow but can't spend.
  // Its balance is kept and shown; it just stays out of computed assets, so the
  // figure you reconcile against your accounts is money you could really move.
  excluded: boolean;
};

// A savings contribution toward a goal — a record in its own right, with a date
// and a note, exactly like a transaction. Negative when money came back out.
//
// `month` stays the bucket every selector reads (it is what reduces that month's
// left-to-spend); it is derived from `date` whenever one is written, so the two
// can't drift.
export type SavingEntry = {
  id: string;
  goalId: string;
  amount: number; // sen; negative when money left the goal
  month: number;  // monthKey (year*12 + month) the saving belongs to
  date: number;   // epoch ms — the day it happened
  note: string;
  // what created it: you, the month-end sweep, or paying a fund out
  source: 'manual' | 'sweep' | 'payout';
  // The transaction this is paired with — the 'save' row that set the money
  // aside, or the expense a pay-out went on. The two rows are one event and must
  // be deleted and edited together, or the goal would claim money that has
  // already been spent. null for a swept leftover, which has no transaction.
  txnId: string | null;
};

// --- fuel tracking ---
// One tank of fuel, attached to the expense that paid for it.
//
// price per litre is deliberately NOT here. It is amount ÷ litres, and storing a
// third copy of the same fact is how a record ends up disagreeing with the money
// it is attached to the first time either is edited.
export type FuelFill = {
  vehicleId: string | null;
  odometer: number; // km, whole
  litres: number;   // litres, 2dp
  // Filled to the top. Only the stretch between two FULL tanks can be measured:
  // a part-fill leaves an unknown amount already in the tank, so its litres
  // count toward the next full one rather than making a reading of their own.
  full: boolean;
};

// Something you put fuel in. Identified by its plate, because that is what is
// written on the pump receipt.
export type Vehicle = {
  id: string;
  plate: string;
  brand: string;
  model: string;
  note: string;
  // Retired rather than removed. Fills already recorded against it are real
  // measurements, so it is hidden from the pickers instead of deleted.
  archived: boolean;
  createdAt: number;
};

export type Recurring = {
  id: string;
  name: string;
  amount: number;        // sen
  type: 'expense' | 'income'; // deliberately narrower than TxnType — no recurring transfers
  categoryId: string | null;
  accountId: string | null; // stamped onto each transaction this rule posts
  dayOfMonth: number;    // 1–28
  lastPostedMonth: number | null; // monthKey (year*12+month) last auto-posted
};

// --- assets register ---
// What you actually own, recorded by hand every so often, so the real total can
// be checked against the savings the app computes.

// A user-defined grouping for asset accounts (Bank, E-wallet, Cash, Investment…).
export type AssetCategory = {
  id: string;
  name: string;
  icon: string;   // MaterialCommunityIcons name
  color: string;
};

// One place your money sits (Maybank, Touch 'n Go, Stashaway). `archived` keeps
// a closed account out of new records without erasing it from the old ones.
export type AssetAccount = {
  id: string;
  categoryId: string; // AssetCategory.id
  name: string;
  archived: boolean;
};

// One account's balance inside a record. It has no id of its own — it is created,
// edited and deleted with its record, and nothing ever queries across records.
export type AssetBalance = {
  accountId: string;
  amount: number; // sen
};

// A dated snapshot of what you owned. `date` is the as-of date you picked;
// `createdAt` only breaks ties when two records share a date, so it is stamped
// once and never changed.
//
// `computedSaved` + `computedLeft` are what the record reconciles against, both
// frozen at save time because each is a running figure that can't be
// reconstructed for a past date. The money in your accounts is the money set
// aside in goals PLUS the month's income you haven't spent yet, so comparing
// against goals alone would always look like a large unexplained surplus.
export type AssetRecord = {
  id: string;
  name: string;          // label, e.g. "End of June"
  date: number;          // epoch ms
  createdAt: number;     // epoch ms
  computedSaved: number; // sen — total saved across goals when this was recorded
  computedLeft: number;  // sen — that month's left-to-spend; negative when overspent
  balances: AssetBalance[];
};

// --- risk calculator ---
// A self-contained sub-app for leveraged trading, deliberately wired to nothing
// else in this file. A trading account is broker equity, not money you can
// spend, so it is NOT an AssetAccount and never reaches computed assets, a goal
// or a transaction — folding margin into the budget would overstate what you can
// actually spend by the whole leveraged amount. It lives here only because this
// is where saving to the device happens.

// What a trading account is denominated in. Display only: balances and prices
// are still stored as integer minor units and NEVER converted, because every
// figure the calculator compares — margin against balance — lives inside one
// account. Mixing rates in would be the only way to get that wrong.
export type RiskCurrency = 'MYR' | 'USD';

// One trading account: a name, a note, and the equity backing every position in
// it. Updated by hand, as often as the account moves.
export type RiskAccount = {
  id: string;
  name: string;
  note: string;
  balance: number;       // minor units of `currency`
  currency: RiskCurrency;
  createdAt: number;     // epoch ms
};

// One open position. Its margin is price × multiplier × quantity, computed by
// positionMargin() on every read and never stored — a stored total would go
// stale the moment any of the three was edited.
export type RiskPosition = {
  id: string;
  accountId: string;  // RiskAccount.id
  name: string;
  price: number;      // sen per unit
  multiplier: number; // contract size — 30 unless you change it
  quantity: number;   // how many lots
  note: string;
  createdAt: number;  // epoch ms — shown on the record
};

// Income is dated history: each entry takes effect from its month and carries
// forward until the next change. `income`/`grossSalary` mirror the latest entry
// (your current income) for convenience; use incomeAt(state, month) for a
// specific month so past months keep what they actually earned.
export type IncomeEntry = {
  month: number;       // monthKey (year*12 + month) this income takes effect from
  income: number;      // monthly net / take-home (sen)
  grossSalary: number; // full salary before deductions (sen; 0 when entered as net)
};

export type State = {
  income: number;        // current monthly net (mirrors the latest incomeHistory entry)
  grossSalary: number;   // current gross (mirrors the latest entry; 0 when entered as net)
  incomeHistory: IncomeEntry[]; // dated income changes, sorted ascending by month
  categories: Category[];
  transactions: Txn[];
  goals: Goal[];
  recurring: Recurring[];
  savings: SavingEntry[]; // dated savings contributions toward goals
  sweepEnabled: boolean;      // auto-move each finished month's leftover into savings
  sweepGoalId: string | null; // the goal leftover sweeps into (auto-created on first sweep)
  sweptThrough: number;       // monthKey of the latest month already swept
  salaryAccountId: string | null; // where the monthly income lands
  // Months whose salary has been posted as its own income record. Those months
  // must NOT also count the standing income figure, or you'd be paid twice — and
  // once a month is listed here it stays listed, so deleting the record really
  // does remove the income instead of quietly falling back to the constant.
  salaryPosted: number[];
  assetCategories: AssetCategory[]; // groupings for the assets register
  assetAccounts: AssetAccount[];    // the individual places money sits
  assetRecords: AssetRecord[];      // dated snapshots of what you own
  riskAccounts: RiskAccount[];      // trading accounts — risk calculator only
  riskPositions: RiskPosition[];    // open positions; their margin is derived
  vehicles: Vehicle[];              // things you put fuel in
};

// starts completely empty — you fill it with your own numbers
const initialState: State = { income: 0, grossSalary: 0, incomeHistory: [], categories: [], transactions: [], goals: [], recurring: [], savings: [], sweepEnabled: true, sweepGoalId: null, sweptThrough: 0, salaryAccountId: null, salaryPosted: [], assetCategories: [], assetAccounts: [], assetRecords: [], riskAccounts: [], riskPositions: [], vehicles: [] };

// monthKey: a single comparable integer per calendar month (year*12 + month).
const mk = (ts: number) => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); };
// Noon on the 1st / last day of a month. Noon, not midnight, because every date
// the app writes is a day marker — see startOfDay below.
export const monthStartTs = (m: number) => new Date(Math.floor(m / 12), ((m % 12) + 12) % 12, 1, 12).getTime();
export const monthEndTs = (m: number) => new Date(Math.floor(m / 12), ((m % 12) + 12) % 12 + 1, 0, 12).getTime();

const STORAGE_KEY = 'budgetPlanner.state.v1';

type Action =
  | { type: 'hydrate'; state: Partial<State> }
  | { type: 'setIncome'; month: number; amount: number }
  | { type: 'setSalary'; month: number; gross: number; net: number }
  | { type: 'updateIncomeEntry'; oldMonth: number; month: number; income: number; grossSalary: number }
  | { type: 'deleteIncomeEntry'; month: number }
  | { type: 'addCategory'; category: Category }
  | { type: 'updateCategory'; id: string; patch: Partial<Category> }
  | { type: 'deleteCategory'; id: string }
  | { type: 'addTransaction'; txn: Txn }
  // `link` present re-aims which goal this row belongs to: an id to pair it (or
  // move it to another goal), null to unpair it. `entryId` is only used when a
  // pairing has to be created. Omit `link` entirely to leave the pairing alone.
  | { type: 'updateTransaction'; id: string; patch: Partial<Txn>; link?: { goalId: string | null; entryId: string } }
  | { type: 'deleteTransaction'; id: string }
  | { type: 'addGoal'; goal: Goal }
  | { type: 'updateGoal'; id: string; patch: Partial<Goal> }
  | { type: 'deleteGoal'; id: string }
  | { type: 'deleteSaving'; id: string }
  // the two paired movements: money into a goal, money back out of one
  | { type: 'saveToGoal'; txn: Txn; entry: SavingEntry }
  | { type: 'payFromGoal'; txn: Txn; entry: SavingEntry }
  | { type: 'applySweep'; entries: SavingEntry[]; txns: Txn[]; newGoal: Goal | null; sweptThrough: number }
  | { type: 'setSweepEnabled'; value: boolean }
  | { type: 'setSweepGoal'; goalId: string | null }
  | { type: 'postSalary'; txns: Txn[] }
  | { type: 'setSalaryAccount'; accountId: string | null }
  | { type: 'addRecurring'; rule: Recurring }
  | { type: 'updateRecurring'; id: string; patch: Partial<Recurring> }
  | { type: 'deleteRecurring'; id: string }
  | { type: 'postRecurring'; txns: Txn[]; ids: string[]; month: number }
  | { type: 'addVehicle'; vehicle: Vehicle }
  | { type: 'updateVehicle'; id: string; patch: Partial<Vehicle> }
  | { type: 'deleteVehicle'; id: string }
  | { type: 'addAssetCategory'; category: AssetCategory }
  | { type: 'updateAssetCategory'; id: string; patch: Partial<AssetCategory> }
  | { type: 'deleteAssetCategory'; id: string }
  | { type: 'addAssetAccount'; account: AssetAccount }
  | { type: 'updateAssetAccount'; id: string; patch: Partial<AssetAccount> }
  | { type: 'deleteAssetAccount'; id: string }
  | { type: 'addAssetRecord'; record: AssetRecord }
  | { type: 'updateAssetRecord'; id: string; patch: Partial<AssetRecord> }
  | { type: 'deleteAssetRecord'; id: string }
  | { type: 'addRiskAccount'; account: RiskAccount }
  | { type: 'updateRiskAccount'; id: string; patch: Partial<RiskAccount> }
  | { type: 'deleteRiskAccount'; id: string }
  | { type: 'addRiskPosition'; position: RiskPosition }
  | { type: 'updateRiskPosition'; id: string; patch: Partial<RiskPosition> }
  | { type: 'deleteRiskPosition'; id: string }
  | { type: 'importState'; raw: any }
  | { type: 'reset' };

// Insert/replace the income entry for a month (one entry per effective-month),
// keeping the list sorted ascending by month.
function upsertIncome(history: IncomeEntry[], month: number, income: number, grossSalary: number): IncomeEntry[] {
  return [...history.filter((e) => e.month !== month), { month, income, grossSalary }].sort((a, b) => a.month - b.month);
}

// Sync the convenience `income`/`grossSalary` fields to the most recent entry.
function withCurrentIncome(state: State, history: IncomeEntry[]): State {
  const latest = history.length ? history[history.length - 1] : null;
  return { ...state, incomeHistory: history, income: latest ? latest.income : 0, grossSalary: latest ? latest.grossSalary : 0 };
}

// Changing what you earn has to reach the income records already posted for the
// affected months, or the figure in Profile and the record on Home would disagree.
// Income dropped to nothing takes the record with it. Nothing is ever created
// here — a record you deleted stays deleted.
function syncSalaryTxns(state: State): State {
  let changed = false;
  const transactions: Txn[] = [];
  for (const t of state.transactions) {
    if (t.origin !== 'salary') { transactions.push(t); continue; }
    const inc = incomeAt(state, mk(t.date)).income;
    if (inc <= 0) { changed = true; continue; }
    if (inc !== t.amount) { changed = true; transactions.push({ ...t, amount: inc }); continue; }
    transactions.push(t);
  }
  return changed ? { ...state, transactions } : state;
}

// Setting money aside, and spending it again, are each one event stored as two
// rows. Drop the savings record that belongs to a transaction and put the goal
// back where it was.
function unpairSaving(state: State, txnId: string): State {
  const entry = state.savings.find((e) => e.txnId === txnId);
  if (!entry) return state;
  return {
    ...state,
    savings: state.savings.filter((e) => e.id !== entry.id),
    goals: state.goals.map((g) => (g.id === entry.goalId ? { ...g, saved: g.saved - entry.amount } : g)),
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrate':
      // merge saved data over defaults so older saves missing new fields still work
      return { ...initialState, ...action.state };
    // every income change flows through syncSalaryTxns so the posted records
    // follow the figure they were created from
    case 'setIncome':
      return syncSalaryTxns(withCurrentIncome(state, upsertIncome(state.incomeHistory, action.month, action.amount, 0)));
    case 'setSalary':
      return syncSalaryTxns(withCurrentIncome(state, upsertIncome(state.incomeHistory, action.month, action.net, action.gross)));
    case 'updateIncomeEntry':
      return syncSalaryTxns(withCurrentIncome(state, upsertIncome(state.incomeHistory.filter((e) => e.month !== action.oldMonth), action.month, action.income, action.grossSalary)));
    case 'deleteIncomeEntry':
      return syncSalaryTxns(withCurrentIncome(state, state.incomeHistory.filter((e) => e.month !== action.month)));
    case 'addCategory':
      return { ...state, categories: [...state.categories, action.category] };
    case 'updateCategory':
      return {
        ...state,
        categories: state.categories.map((c) =>
          c.id === action.id ? { ...c, ...action.patch } : c
        ),
      };
    case 'deleteCategory':
      return {
        ...state,
        categories: state.categories.filter((c) => c.id !== action.id),
        transactions: state.transactions.map((t) =>
          t.categoryId === action.id ? { ...t, categoryId: null } : t
        ),
      };
    case 'addTransaction':
      return { ...state, transactions: [action.txn, ...state.transactions] };
    case 'updateTransaction': {
      const transactions = state.transactions.map((t) =>
        t.id === action.id ? { ...t, ...action.patch } : t
      );
      const t = transactions.find((x) => x.id === action.id);
      if (!t) return { ...state, transactions };
      const old = state.savings.find((e) => e.txnId === action.id) ?? null;
      // Which goal this row should belong to: the one just chosen, or whichever
      // it already belonged to.
      const wantId = action.link ? action.link.goalId : old ? old.goalId : null;
      // A row can only stay paired while its type still has a direction that
      // means something: money into a goal is a 'save', money out of one is an
      // expense. Turn it into income or a transfer and the pairing is dropped.
      const mirror = t.type === 'save' ? t.amount : t.type === 'expense' ? -t.amount : null;
      const goal = wantId ? state.goals.find((g) => g.id === wantId) ?? null : null;
      const next: SavingEntry | null = mirror != null && goal
        ? {
            id: old ? old.id : action.link ? action.link.entryId : t.id + '-s',
            goalId: goal.id,
            amount: mirror,
            month: mk(t.date),
            date: t.date,
            note: t.note || (old ? old.note : goal.name),
            source: old ? old.source : t.type === 'save' ? 'manual' : 'payout',
            txnId: t.id,
          }
        : null;
      if (!old && !next) return { ...state, transactions };
      // move every goal involved by what it gained or lost — which is two goals
      // when a record is dragged from one fund to another
      const delta: Record<string, number> = {};
      if (old) delta[old.goalId] = (delta[old.goalId] ?? 0) - old.amount;
      if (next) delta[next.goalId] = (delta[next.goalId] ?? 0) + next.amount;
      const savings = next
        ? old
          ? state.savings.map((e) => (e.id === old.id ? next : e))
          : [next, ...state.savings]
        : state.savings.filter((e) => e.id !== (old as SavingEntry).id);
      return {
        ...state,
        transactions,
        savings,
        goals: state.goals.map((g) => (delta[g.id] ? { ...g, saved: g.saved + delta[g.id] } : g)),
      };
    }
    case 'deleteTransaction': {
      // the paired savings record goes with it, so a goal never keeps claiming
      // money whose transaction no longer exists
      const s = unpairSaving(state, action.id);
      return { ...s, transactions: s.transactions.filter((t) => t.id !== action.id) };
    }
    case 'addGoal':
      return { ...state, goals: [...state.goals, action.goal] };
    case 'updateGoal':
      return {
        ...state,
        goals: state.goals.map((g) => (g.id === action.id ? { ...g, ...action.patch } : g)),
      };
    case 'deleteGoal':
      return {
        ...state,
        goals: state.goals.filter((g) => g.id !== action.id),
        savings: state.savings.filter((s) => s.goalId !== action.id),
      };
    // Money into a goal, and money back out of one. Both are one event written
    // as two rows, dispatched together so the halves can never drift apart:
    //
    //  saveToGoal   a 'save' transaction (which moves no account balance) plus a
    //               positive contribution. The contribution is what takes the
    //               money out of left-to-spend; the row itself takes nothing, so
    //               setting money aside is never counted twice.
    //  payFromGoal  a normal expense, which does leave your account, plus a
    //               matching negative contribution. Left-to-spend is deliberately
    //               unchanged: the expense pushes it down and the contribution
    //               lifts it back, because this money was set aside in an earlier
    //               month and mustn't be charged to this one as well. The goal is
    //               only reduced by what you paid — never emptied or removed.
    case 'saveToGoal':
    case 'payFromGoal':
      return {
        ...state,
        transactions: [action.txn, ...state.transactions],
        savings: [action.entry, ...state.savings],
        goals: state.goals.map((g) => (g.id === action.entry.goalId ? { ...g, saved: g.saved + action.entry.amount } : g)),
      };
    case 'deleteSaving': {
      const entry = state.savings.find((s) => s.id === action.id);
      if (!entry) return state;
      return {
        ...state,
        savings: state.savings.filter((s) => s.id !== action.id),
        // A pay-out's expense goes with it. Left behind, the money would be gone
        // twice over — once from the goal and once from left-to-spend.
        transactions: entry.txnId ? state.transactions.filter((t) => t.id !== entry.txnId) : state.transactions,
        // no clamp: savings may legitimately go negative once an overspent month
        // is swept out of it
        goals: state.goals.map((g) => (g.id === entry.goalId ? { ...g, saved: g.saved - entry.amount } : g)),
      };
    }
    case 'applySweep': {
      const goals0 = action.newGoal ? [...state.goals, action.newGoal] : state.goals;
      const addByGoal: Record<string, number> = {};
      for (const e of action.entries) addByGoal[e.goalId] = (addByGoal[e.goalId] || 0) + e.amount;
      const goals = goals0.map((g) => (addByGoal[g.id] ? { ...g, saved: g.saved + addByGoal[g.id] } : g));
      return {
        ...state,
        goals,
        // A swept leftover reads as a 'save' transaction like any other, so it
        // appears in your records instead of just showing up in the goal. Only
        // the positive ones: an overspend swept OUT is a correction, not money
        // set aside, and there is nothing to record a second time.
        transactions: [...action.txns, ...state.transactions],
        savings: [...action.entries, ...state.savings],
        sweepGoalId: action.newGoal ? action.newGoal.id : state.sweepGoalId,
        sweptThrough: action.sweptThrough,
      };
    }
    case 'setSweepEnabled':
      return { ...state, sweepEnabled: action.value };
    // null puts it back to "create a Savings goal on the next sweep"
    case 'setSweepGoal':
      return { ...state, sweepGoalId: action.goalId };
    // Turning the month's salary into a real income record. Months already
    // posted are skipped here as well as at the call site, so a re-render or a
    // restored backup can never pay you twice.
    case 'postSalary': {
      const known = new Set(state.salaryPosted);
      const fresh = action.txns.filter((t) => !known.has(mk(t.date)));
      if (fresh.length === 0) return state;
      return {
        ...state,
        transactions: [...fresh, ...state.transactions],
        salaryPosted: [...state.salaryPosted, ...fresh.map((t) => mk(t.date))].sort((a, b) => a - b),
      };
    }
    case 'setSalaryAccount':
      return {
        ...state,
        salaryAccountId: action.accountId,
        // Salary records that were never tagged adopt the new choice, so picking
        // an account also settles the history. Ones you tagged yourself — after
        // switching banks, say — are left exactly as you left them.
        transactions: state.transactions.map((t) =>
          t.origin === 'salary' && t.accountId === null ? { ...t, accountId: action.accountId } : t
        ),
      };
    case 'addRecurring':
      return { ...state, recurring: [...state.recurring, action.rule] };
    case 'updateRecurring':
      return {
        ...state,
        recurring: state.recurring.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r)),
      };
    case 'deleteRecurring':
      return { ...state, recurring: state.recurring.filter((r) => r.id !== action.id) };
    case 'postRecurring':
      return {
        ...state,
        transactions: [...action.txns, ...state.transactions],
        recurring: state.recurring.map((r) =>
          action.ids.includes(r.id) ? { ...r, lastPostedMonth: action.month } : r
        ),
      };
    // Assets register. No cascades here: the UI only offers a real delete when
    // nothing references the row (an account still used by a record is archived
    // instead), so stripping balances out of past records can never happen.
    // Vehicles. A fill records an odometer and a number of litres — facts that
    // stay true whether or not the car is still yours — so removing one only
    // detaches the fills, it never deletes them.
    case 'addVehicle':
      return { ...state, vehicles: [...state.vehicles, action.vehicle] };
    case 'updateVehicle':
      return { ...state, vehicles: state.vehicles.map((v) => (v.id === action.id ? { ...v, ...action.patch } : v)) };
    case 'deleteVehicle':
      return {
        ...state,
        vehicles: state.vehicles.filter((v) => v.id !== action.id),
        transactions: state.transactions.map((t) =>
          t.fuel && t.fuel.vehicleId === action.id ? { ...t, fuel: { ...t.fuel, vehicleId: null } } : t
        ),
      };
    case 'addAssetCategory':
      return { ...state, assetCategories: [...state.assetCategories, action.category] };
    case 'updateAssetCategory':
      return {
        ...state,
        assetCategories: state.assetCategories.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
      };
    case 'deleteAssetCategory':
      return { ...state, assetCategories: state.assetCategories.filter((c) => c.id !== action.id) };
    case 'addAssetAccount':
      return { ...state, assetAccounts: [...state.assetAccounts, action.account] };
    case 'updateAssetAccount':
      return {
        ...state,
        assetAccounts: state.assetAccounts.map((a) => (a.id === action.id ? { ...a, ...action.patch } : a)),
      };
    case 'deleteAssetAccount':
      // Transactions that pointed here fall back to unassigned. Unlike a record
      // balance, dropping the reference changes no total — the money is still
      // counted, it just stops being attributable to an account.
      return {
        ...state,
        assetAccounts: state.assetAccounts.filter((a) => a.id !== action.id),
        transactions: state.transactions.map((t) => (t.accountId === action.id ? { ...t, accountId: null } : t)),
        recurring: state.recurring.map((r) => (r.accountId === action.id ? { ...r, accountId: null } : r)),
        salaryAccountId: state.salaryAccountId === action.id ? null : state.salaryAccountId,
      };
    case 'addAssetRecord':
      return { ...state, assetRecords: [action.record, ...state.assetRecords] };
    case 'updateAssetRecord':
      return {
        ...state,
        assetRecords: state.assetRecords.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r)),
      };
    case 'deleteAssetRecord':
      return { ...state, assetRecords: state.assetRecords.filter((r) => r.id !== action.id) };
    // Risk calculator. Nothing in the budget references a risk row, which is
    // why these cases can stay this plain — there is no total elsewhere to keep
    // in step.
    case 'addRiskAccount':
      return { ...state, riskAccounts: [...state.riskAccounts, action.account] };
    case 'updateRiskAccount':
      return {
        ...state,
        riskAccounts: state.riskAccounts.map((a) => (a.id === action.id ? { ...a, ...action.patch } : a)),
      };
    case 'deleteRiskAccount':
      // Its positions go too. A position is a claim against one account's
      // equity and means nothing without it; left behind, it would be margin
      // sitting in an account that no longer exists.
      return {
        ...state,
        riskAccounts: state.riskAccounts.filter((a) => a.id !== action.id),
        riskPositions: state.riskPositions.filter((p) => p.accountId !== action.id),
      };
    case 'addRiskPosition':
      return { ...state, riskPositions: [action.position, ...state.riskPositions] };
    case 'updateRiskPosition':
      return {
        ...state,
        riskPositions: state.riskPositions.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)),
      };
    case 'deleteRiskPosition':
      return { ...state, riskPositions: state.riskPositions.filter((p) => p.id !== action.id) };
    case 'importState':
      return loadState(action.raw);
    case 'reset':
      return initialState;
    default:
      return state;
  }
}

// Validate + migrate persisted data before it enters state. Pre-v2 saves stored
// money as Ringgit floats; v2 stores integer sen. Malformed records are coerced
// or dropped so a corrupt save can never crash the app.
function loadState(parsed: any): State {
  if (!parsed || typeof parsed !== 'object') return initialState;
  // Pre-v2 only. Written as >= so a future version bump doesn't fall into the
  // migration branch and multiply every stored amount by 100.
  const old = !(Number(parsed.version) >= 2);
  const amt = (v: any) => {
    const n = Number(v);
    if (!isFinite(n) || n < 0) return 0;
    return old ? Math.round(n * 100) : Math.round(n);
  };
  // same migration, but keeps the sign — for figures that can legitimately go
  // negative, like a month where you overspent
  const signed = (v: any) => {
    const n = Number(v);
    if (!isFinite(n)) return 0;
    return old ? Math.round(n * 100) : Math.round(n);
  };
  // No date may be in the future. The pickers already forbid it, but a restored
  // backup or a device whose clock ran ahead could still carry one — and a
  // future-dated record would win every "latest" comparison and hijack the
  // anchor for every account.
  const endToday = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(); })();
  const pastTs = (v: any, fallback: number) => {
    const n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.min(n, endToday);
  };
  // A reading, not money: an odometer in whole km, litres to two places. Both
  // must be real positive numbers or the fill measures nothing, which is why a
  // malformed one drops the whole object rather than keeping half of it.
  const reading = (v: any, dp: number) => {
    const n = Number(v);
    if (!isFinite(n) || n <= 0) return null;
    const p = Math.pow(10, dp);
    return Math.min(Math.round(n * p) / p, 100000000);
  };
  const fuelOf = (v: any): FuelFill | null => {
    if (!v || typeof v !== 'object') return null;
    const odometer = reading(v.odometer, 0);
    const litres = reading(v.litres, 2);
    if (odometer == null || litres == null) return null;
    return {
      // pruned against the vehicles below, so a dangling id becomes "unassigned"
      // rather than taking a real measurement down with it
      vehicleId: typeof v.vehicleId === 'string' ? v.vehicleId : null,
      odometer,
      litres,
      // anything saved before the toggle existed was a full tank — that was the
      // only thing the app could measure at the time
      full: v.full !== false,
    };
  };
  const categories: Category[] = Array.isArray(parsed.categories)
    ? parsed.categories
        .filter((c: any) => c && typeof c.id === 'string')
        .map((c: any) => ({
          id: c.id,
          name: String(c.name ?? 'Category').slice(0, 40),
          icon: typeof c.icon === 'string' ? c.icon : 'shape-outline',
          color: typeof c.color === 'string' ? c.color : '#5D6AF0',
          budget: amt(c.budget),
          // everything saved before income categories existed was an expense one
          kind: c.kind === 'income' ? 'income' : 'expense',
          archived: c.archived === true,
          fuel: c.fuel === true,
        }))
    : [];
  const transactions: Txn[] = Array.isArray(parsed.transactions)
    ? parsed.transactions
        // EVERY type must be listed here — this is a whitelist rebuild, so one
        // left out is deleted from every save on the next app launch
        .filter((t: any) => t && typeof t.id === 'string' && (t.type === 'income' || t.type === 'expense' || t.type === 'transfer' || t.type === 'save'))
        .map((t: any) => ({
          id: t.id,
          amount: amt(t.amount),
          categoryId: typeof t.categoryId === 'string' ? t.categoryId : null,
          type: t.type,
          note: typeof t.note === 'string' ? t.note : '',
          date: pastTs(t.date, Date.now()),
          accountId: typeof t.accountId === 'string' ? t.accountId : null,
          toAccountId: t.type === 'transfer' && typeof t.toAccountId === 'string' ? t.toAccountId : null,
          // a fill only makes sense on money going out
          fuel: t.type === 'expense' ? fuelOf(t.fuel) : null,
          origin: t.origin === 'salary' ? 'salary' : null,
        }))
    : [];
  const goals: Goal[] = Array.isArray(parsed.goals)
    ? parsed.goals
        .filter((g: any) => g && typeof g.id === 'string')
        .map((g: any) => ({
          id: g.id,
          name: String(g.name ?? 'Goal').slice(0, 40),
          icon: typeof g.icon === 'string' ? g.icon : 'piggy-bank',
          color: typeof g.color === 'string' ? g.color : '#2BCB82',
          target: amt(g.target),
          monthlyTarget: amt(g.monthlyTarget),
          // signed: an overspent month swept out of savings can take it negative
          saved: signed(g.saved),
          kind: g.kind === 'sinking' ? 'sinking' : 'savings',
          note: typeof g.note === 'string' ? g.note.slice(0, 80) : '',
          archived: g.archived === true,
          excluded: g.excluded === true,
        }))
    : [];
  const recurring: Recurring[] = Array.isArray(parsed.recurring)
    ? parsed.recurring
        .filter((r: any) => r && typeof r.id === 'string' && (r.type === 'income' || r.type === 'expense'))
        .map((r: any) => ({
          id: r.id,
          name: String(r.name ?? 'Bill').slice(0, 40),
          amount: amt(r.amount),
          type: r.type,
          categoryId: typeof r.categoryId === 'string' ? r.categoryId : null,
          accountId: typeof r.accountId === 'string' ? r.accountId : null,
          dayOfMonth: Math.min(28, Math.max(1, Math.round(Number(r.dayOfMonth) || 1))),
          lastPostedMonth: typeof r.lastPostedMonth === 'number' ? r.lastPostedMonth : null,
        }))
    : [];
  // Income history: use saved entries if present, else migrate the single old
  // income into one entry effective from the earliest data month (so months you
  // already have keep showing the income you had then).
  let incomeHistory: IncomeEntry[];
  if (Array.isArray(parsed.incomeHistory)) {
    incomeHistory = parsed.incomeHistory
      .filter((e: any) => e && typeof e.month === 'number' && isFinite(e.month))
      .map((e: any) => ({ month: Math.round(e.month), income: amt(e.income), grossSalary: amt(e.grossSalary) }))
      .sort((a: IncomeEntry, b: IncomeEntry) => a.month - b.month);
  } else {
    const inc = amt(parsed.income);
    const gross = amt(parsed.grossSalary);
    if (inc > 0 || gross > 0) {
      const firstMonth = transactions.length ? Math.min(...transactions.map((t) => mk(t.date))) : mk(Date.now());
      incomeHistory = [{ month: firstMonth, income: inc, grossSalary: gross }];
    } else {
      incomeHistory = [];
    }
  }
  const goalIds = new Set(goals.map((g) => g.id));
  const txnIds = new Set(transactions.map((t) => t.id));
  const savings: SavingEntry[] = Array.isArray(parsed.savings)
    ? parsed.savings
        .filter((s: any) => s && typeof s.id === 'string' && typeof s.goalId === 'string' && goalIds.has(s.goalId))
        .map((s: any) => {
          const month = typeof s.month === 'number' && isFinite(s.month) ? Math.round(s.month) : mk(Date.now());
          return {
            id: s.id,
            goalId: s.goalId,
            amount: signed(s.amount), // a swept overspend is a negative contribution
            month,
            // Entries saved before contributions had dates get the 1st of their
            // month — the only honest guess, and it keeps them inside the bucket
            // that every total already reads.
            date: pastTs(s.date, monthStartTs(month)),
            note: typeof s.note === 'string' ? s.note.slice(0, 80) : '',
            source: s.source === 'sweep' || s.source === 'payout' ? s.source : 'manual',
            // a link to an expense that no longer exists would keep deleting
            // nothing while pretending the two are still paired
            txnId: typeof s.txnId === 'string' && txnIds.has(s.txnId) ? s.txnId : null,
          };
        })
    : [];
  const assetCategories: AssetCategory[] = Array.isArray(parsed.assetCategories)
    ? parsed.assetCategories
        .filter((c: any) => c && typeof c.id === 'string')
        .map((c: any) => ({
          id: c.id,
          name: String(c.name ?? 'Assets').slice(0, 40),
          icon: typeof c.icon === 'string' ? c.icon : 'bank',
          color: typeof c.color === 'string' ? c.color : '#3B82F6',
        }))
    : [];
  const assetCatIds = new Set(assetCategories.map((c) => c.id));
  const assetAccounts: AssetAccount[] = Array.isArray(parsed.assetAccounts)
    ? parsed.assetAccounts
        .filter((a: any) => a && typeof a.id === 'string' && typeof a.categoryId === 'string' && assetCatIds.has(a.categoryId))
        .map((a: any) => ({
          id: a.id,
          categoryId: a.categoryId,
          name: String(a.name ?? 'Account').slice(0, 40),
          archived: a.archived === true,
        }))
    : [];
  // Balances are deliberately NOT pruned against assetAccounts: dropping a line
  // whose account was removed would silently rewrite a past total. They are
  // rendered as "(removed account)" instead. They are deduped by accountId
  // (last wins) so a malformed backup can't double-count one account.
  const assetRecords: AssetRecord[] = Array.isArray(parsed.assetRecords)
    ? parsed.assetRecords
        .filter((r: any) => r && typeof r.id === 'string')
        .map((r: any) => {
          const date = pastTs(r.date, Date.now());
          const byAccount = new Map<string, number>();
          if (Array.isArray(r.balances)) {
            for (const b of r.balances) {
              if (!b || typeof b.accountId !== 'string') continue;
              byAccount.set(b.accountId, amt(b.amount));
            }
          }
          return {
            id: r.id,
            name: String(r.name ?? 'Record').slice(0, 40),
            date,
            createdAt: pastTs(r.createdAt, date),
            computedSaved: amt(r.computedSaved),
            // signed, not amt(): an overspent month is legitimately negative and
            // amt() would clamp it to zero
            computedLeft: signed(r.computedLeft),
            balances: [...byAccount].map(([accountId, amount]) => ({ accountId, amount })),
          };
        })
    : [];
  const latest = incomeHistory.length ? incomeHistory[incomeHistory.length - 1] : null;
  const vehicles: Vehicle[] = Array.isArray(parsed.vehicles)
    ? parsed.vehicles
        .filter((v: any) => v && typeof v.id === 'string')
        .map((v: any) => ({
          id: v.id,
          plate: String(v.plate ?? 'Vehicle').slice(0, 20),
          brand: typeof v.brand === 'string' ? v.brand.slice(0, 40) : '',
          model: typeof v.model === 'string' ? v.model.slice(0, 40) : '',
          note: typeof v.note === 'string' ? v.note.slice(0, 120) : '',
          archived: v.archived === true,
          createdAt: pastTs(v.createdAt, Date.now()),
        }))
    : [];
  // A fill pointing at a vehicle that no longer exists keeps its numbers and
  // loses only the attribution — the same rule a deleted vehicle follows.
  const vehicleIds = new Set(vehicles.map((v) => v.id));
  for (const t of transactions) {
    if (t.fuel && t.fuel.vehicleId && !vehicleIds.has(t.fuel.vehicleId)) t.fuel = { ...t.fuel, vehicleId: null };
  }
  const sweepGoalId = typeof parsed.sweepGoalId === 'string' && goalIds.has(parsed.sweepGoalId) ? parsed.sweepGoalId : null;
  // Risk calculator — a whitelist rebuild like everything above, so a field left
  // out here is dropped from every save on the next launch.
  const riskAccounts: RiskAccount[] = Array.isArray(parsed.riskAccounts)
    ? parsed.riskAccounts
        .filter((a: any) => a && typeof a.id === 'string')
        .map((a: any) => ({
          id: a.id,
          name: String(a.name ?? 'Account').slice(0, 40),
          note: typeof a.note === 'string' ? a.note.slice(0, 120) : '',
          balance: amt(a.balance),
          // anything unrecognised, and anything saved before currencies existed,
          // is the app's own currency
          currency: a.currency === 'USD' ? 'USD' : 'MYR',
          createdAt: pastTs(a.createdAt, Date.now()),
        }))
    : [];
  const riskAccIds = new Set(riskAccounts.map((a) => a.id));
  // A count, not money — a contract size or a lot size. Bounded because all
  // three are multiplied together: an unbounded pair could produce a margin past
  // the largest integer JavaScript holds exactly, and every figure on the risk
  // page derives from that one product.
  const factor = (v: any, fallback: number) => {
    const n = Number(v);
    if (!isFinite(n) || n <= 0) return fallback;
    return Math.min(Math.round(n * 10000) / 10000, 1000000);
  };
  const riskPositions: RiskPosition[] = Array.isArray(parsed.riskPositions)
    ? parsed.riskPositions
        // an orphan would sit in no account, so nothing would ever count it
        .filter((p: any) => p && typeof p.id === 'string' && typeof p.accountId === 'string' && riskAccIds.has(p.accountId))
        .map((p: any) => ({
          id: p.id,
          accountId: p.accountId,
          name: String(p.name ?? 'Position').slice(0, 40),
          price: amt(p.price),
          multiplier: factor(p.multiplier, 30),
          quantity: factor(p.quantity, 1),
          note: typeof p.note === 'string' ? p.note.slice(0, 120) : '',
          createdAt: pastTs(p.createdAt, Date.now()),
        }))
    : [];
  return {
    income: latest ? latest.income : amt(parsed.income),
    grossSalary: latest ? latest.grossSalary : amt(parsed.grossSalary),
    incomeHistory,
    categories,
    transactions,
    goals,
    recurring,
    savings,
    sweepEnabled: typeof parsed.sweepEnabled === 'boolean' ? parsed.sweepEnabled : true,
    sweepGoalId,
    // existing data: start sweeping from next month-end (no surprise retroactive sweep)
    sweptThrough: typeof parsed.sweptThrough === 'number' && isFinite(parsed.sweptThrough) ? Math.round(parsed.sweptThrough) : mk(Date.now()) - 1,
    salaryAccountId: typeof parsed.salaryAccountId === 'string' && assetAccounts.some((a) => a.id === parsed.salaryAccountId) ? parsed.salaryAccountId : null,
    salaryPosted: Array.isArray(parsed.salaryPosted)
      ? [...new Set<number>(parsed.salaryPosted.filter((m: any) => typeof m === 'number' && isFinite(m)).map((m: any) => Math.round(m)))].sort((a, b) => a - b)
      : [],
    assetCategories,
    assetAccounts,
    assetRecords,
    riskAccounts,
    riskPositions,
    vehicles,
  };
}

const Ctx = createContext<{ state: State; dispatch: React.Dispatch<Action> } | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [hydrated, setHydrated] = useState(false);

  // Load saved data once, before showing the app.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (active && raw) dispatch({ type: 'hydrate', state: loadState(JSON.parse(raw)) });
      } catch (e) {
        // corrupt/missing data — just start fresh
      }
      if (active) setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Auto-save on every change (only after the initial load, so we never
  // overwrite saved data with the empty starting state).
  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: 2 })).catch(() => {});
  }, [state, hydrated]);

  if (!hydrated) return null; // brief blank while reading storage (milliseconds)

  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

// --- helpers / selectors ---
export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const spentFor = (s: State, catId: string) =>
  s.transactions
    .filter((t) => t.type === 'expense' && t.categoryId === catId)
    .reduce((a, t) => a + t.amount, 0);

// The two category lists, archived ones left out. Expense categories carry
// budgets and drive the Budget page; income ones only label where money came
// from. Pass `keep` to hold on to one that is archived but currently selected,
// so opening an old record doesn't silently clear its category.
export const categoriesOf = (s: State, kind: 'expense' | 'income', keep?: string | null) =>
  s.categories.filter((c) => c.kind === kind && (!c.archived || c.id === keep));

// Goals still worth adding to. Archived ones keep their balance and stay in
// every total — only the pickers stop offering them.
export const liveGoals = (s: State, keep?: string | null) =>
  s.goals.filter((g) => !g.archived || g.id === keep);

// How many savings records sit behind a goal. Above zero means deleting it would
// strand the transactions paired to them, so it is archived instead.
export const recordsInGoal = (s: State, goalId: string) =>
  s.savings.filter((e) => e.goalId === goalId).length;

// Everything retired but not thrown away, for the archive screen.
export const archivedGoals = (s: State) => s.goals.filter((g) => g.archived);
export const archivedCategories = (s: State) => s.categories.filter((c) => c.archived);
export const archivedAccounts = (s: State) => s.assetAccounts.filter((a) => a.archived);

// How many transactions are filed under a category — above zero means deleting
// it would change what those records say, so it is archived instead.
export const txnsInCategory = (s: State, catId: string) =>
  s.transactions.filter((t) => t.categoryId === catId).length;

export const totalSpent = (s: State) =>
  s.transactions
    .filter((t) => t.type === 'expense')
    .reduce((a, t) => a + t.amount, 0);

export const extraIncome = (s: State) =>
  s.transactions
    .filter((t) => t.type === 'income')
    .reduce((a, t) => a + t.amount, 0);

export const totalBudgeted = (s: State) =>
  s.categories.reduce((a, c) => a + c.budget, 0);

// Income in effect for a given month = the latest entry on/before that month.
// Past months keep their own income even after a later raise. For months that
// predate your first income entry we fall back to the earliest one, so a month
// you logged spending in before ever setting income doesn't read as RM 0 (which
// made "left to spend" go negative on Home).
export const incomeAt = (s: State, month: number): { income: number; grossSalary: number } => {
  let best: IncomeEntry | null = null;
  let earliest: IncomeEntry | null = null;
  for (const e of s.incomeHistory) {
    if (e.month <= month && (!best || e.month > best.month)) best = e;
    if (!earliest || e.month < earliest.month) earliest = e;
  }
  const pick = best ?? earliest;
  return pick ? { income: pick.income, grossSalary: pick.grossSalary } : { income: 0, grossSalary: 0 };
};

// The month's salary as a figure to add on top of the income rows you can see.
// Once a month's salary has been posted as its own record, that record IS the
// income — adding the standing figure as well would pay you twice. And because
// the month stays marked as posted, deleting the record really does remove the
// income rather than silently falling back to the constant.
export const standingIncomeFor = (s: State, month: number) =>
  (s.salaryPosted ?? []).includes(month) ? 0 : incomeAt(s, month).income;

// How much was saved toward a goal in a given month (sum of that month's contributions).
export const savedInMonth = (s: State, goalId: string, month: number) =>
  s.savings.filter((e) => e.goalId === goalId && e.month === month).reduce((a, e) => a + e.amount, 0);

// Which goal each paired transaction belongs to, keyed by transaction id — the
// 'save' rows that set money aside and the expenses paid out of a fund. Built
// once for a whole list rather than searched per row.
export const goalByTxn = (s: State) => {
  const byId = new Map<string, Goal>();
  for (const g of s.goals) byId.set(g.id, g);
  const out = new Map<string, Goal>();
  for (const e of s.savings) {
    if (!e.txnId) continue;
    const g = byId.get(e.goalId);
    if (g) out.set(e.txnId, g);
  }
  return out;
};

// The same month's individual records, newest first — the history the goal sheet
// lists, in place of keeping a separate list of its own.
export const savingRecords = (s: State, goalId: string, month: number) =>
  s.savings.filter((e) => e.goalId === goalId && e.month === month).sort((a, b) => b.date - a.date);

// Total saved across all goals in a given month — this reduces that month's left-to-spend.
export const savingsForMonth = (s: State, month: number) =>
  s.savings.filter((e) => e.month === month).reduce((a, e) => a + e.amount, 0);

// The same month split into the two directions money moved. Reporting only the
// net makes a month where you paid a fund out look like "saved −RM1,200", which
// reads as a bug; and because the payment also shows up under spending, the
// headline stops obviously adding up unless the returned money is shown too.
export const savingsFlowIn = (s: State, month: number) => {
  let contributed = 0;
  let paidOut = 0;
  for (const e of s.savings) {
    if (e.month !== month) continue;
    if (e.amount >= 0) contributed += e.amount;
    else paidOut += -e.amount;
  }
  return { contributed, paidOut };
};

// --- assets register ---
// What a record adds up to (sen).
export const assetTotal = (r: AssetRecord) => r.balances.reduce((a, b) => a + b.amount, 0);

// Records newest first: latest as-of date wins, and when two share a date the
// one saved later wins. This single ordering decides both the history list and
// which record represents a month.
export const sortedAssetRecords = (s: State): AssetRecord[] =>
  [...s.assetRecords].sort((a, b) => b.date - a.date || b.createdAt - a.createdAt);

// The most recent record overall (what a new record prefills from), or null.
export const latestAssetRecord = (s: State): AssetRecord | null => sortedAssetRecords(s)[0] ?? null;

// The record that represents a month, or null when nothing was recorded then.
// A month with no record is a gap, never a zero.
export const assetRecordForMonth = (s: State, month: number): AssetRecord | null =>
  sortedAssetRecords(s).find((r) => mk(r.date) === month) ?? null;

// Total saved across the goals you can actually reach — the figure frozen onto a
// record as `computedSaved`, so what a record reconciles against is money that
// could really be in an account. Goals marked excluded (EPF and the like) are
// deliberately left out; goalsHeldTotal has the full picture.
export const goalsSavedTotal = (s: State) => s.goals.reduce((a, g) => a + (g.excluded ? 0 : g.saved), 0);

// Everything set aside, reachable or not — what the Savings & Goals card shows,
// since you are still saving it even if you can't spend it.
export const goalsHeldTotal = (s: State) => s.goals.reduce((a, g) => a + g.saved, 0);

// The part held back from computed assets, so the difference can be named rather
// than left as an unexplained gap.
export const goalsExcludedTotal = (s: State) => s.goals.reduce((a, g) => a + (g.excluded ? g.saved : 0), 0);

// Every month's unspent income added together, not just this month's — so
// editing something from three months ago moves the total.
//
// The range starts at your earliest recorded ACTIVITY (a transaction or a
// saving), deliberately not at your earliest income entry: income is a standing
// monthly figure, so an entry effective years before you actually started
// logging would otherwise credit you a full salary for every empty month in
// between. Months already swept contribute ~0, because the sweep books the
// leftover as a saving, so this never double-counts what goals already hold.
export const totalLeftToSpend = (s: State) => {
  const cur = mk(Date.now());
  const inc = new Map<number, number>();
  const exp = new Map<number, number>();
  const sav = new Map<number, number>();
  let first = Infinity;
  for (const t of s.transactions) {
    const m = mk(t.date);
    if (m < first) first = m;
    if (t.type === 'income') inc.set(m, (inc.get(m) ?? 0) + t.amount);
    else if (t.type === 'expense') exp.set(m, (exp.get(m) ?? 0) + t.amount);
  }
  for (const e of s.savings) {
    if (e.month < first) first = e.month;
    sav.set(e.month, (sav.get(e.month) ?? 0) + e.amount);
  }
  if (!isFinite(first)) first = cur;
  // months whose salary is already an income row above — see standingIncomeFor
  const posted = new Set(s.salaryPosted ?? []);
  let total = 0;
  for (let m = Math.min(first, cur); m <= cur; m++) {
    total += (posted.has(m) ? 0 : incomeAt(s, m).income) + (inc.get(m) ?? 0) - (exp.get(m) ?? 0) - (sav.get(m) ?? 0);
  }
  return total;
};

// THE computed-assets figure — the single number the app calls "what you have".
// Money set aside in goals, plus every month's income not yet spent. Per-account
// balances are a breakdown of this, never a competing total. Untagged
// transactions are fully counted here, which is why tagging is optional.
export const computedAssets = (s: State) => goalsSavedTotal(s) + totalLeftToSpend(s);

// What that figure WOULD have said at each of a list of past moments.
//
// There is no stored history to read back: goalsSavedTotal reduces Goal.saved,
// a running balance that keeps no record of what it used to be. So the series
// is reconstructed by starting from today's figure and walking backwards,
// undoing every event as it is passed.
//
// Only four kinds of event move it, and savings are not among them. With locked
// money counted (the default — see src/lib/locked) every contribution adds to
// the goals half exactly what it takes out of the left-to-spend half, so the two
// cancel and what remains is money in minus money out. Leave locked money out
// and only contributions into excluded goals survive that cancellation, because
// those really do leave the total.
//
// Compared by DAY, never by timestamp. Every date the app writes is a noon day
// marker, so a raw compare would put a point taken this morning a whole month's
// salary below the headline sitting beside it on the same screen.
//
// `points` must be ascending; with today as the last one, the last value is
// exactly what computedAssets (or goalsHeldTotal + totalLeftToSpend) reports.
//
// EDIT ALONGSIDE totalLeftToSpend: the month range below mirrors the one there,
// and the standing-income terms only cancel while the two agree.
export const assetSeries = (s: State, points: number[], withLocked: boolean): number[] => {
  if (points.length === 0) return [];
  const cur = mk(Date.now());
  const base = (withLocked ? goalsHeldTotal(s) : goalsSavedTotal(s)) + totalLeftToSpend(s);
  // Midnight AFTER each point's own day. An event falls on a later day than
  // point i exactly when its timestamp has reached that boundary — the same
  // day-granular comparison as startOfDay(ts) > startOfDay(point), but worked
  // out once per point instead of building two Date objects per transaction.
  // That construction, not the arithmetic, is what this function costs.
  const nextDay = points.map((p) => {
    const d = new Date(p);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  });
  const contrib = points.map(() => 0);
  // File an event against the LAST point that falls strictly before its day.
  // Everything at or after that point is then a single backwards running sum.
  const place = (ts: number, delta: number) => {
    let lo = 0;
    let hi = nextDay.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (nextDay[mid] <= ts) lo = mid + 1; else hi = mid; }
    if (lo > 0) contrib[lo - 1] += delta;
  };
  // `first` is seeded by EVERY transaction type, transfers and saves included,
  // because that is how totalLeftToSpend decides where its range starts.
  let first = Infinity;
  for (const t of s.transactions) {
    const m = mk(t.date);
    if (m < first) first = m;
    if (t.type === 'income') place(t.date, -t.amount);
    else if (t.type === 'expense') place(t.date, t.amount);
  }
  const excluded = new Set(s.goals.filter((g) => g.excluded).map((g) => g.id));
  for (const e of s.savings) {
    if (e.month < first) first = e.month;
    if (withLocked || !excluded.has(e.goalId)) continue;
    // An imported entry whose date and month disagree is placed in the month its
    // amount was actually counted in — that is the bucket left-to-spend used.
    place(Math.min(e.date, monthEndTs(e.month)), e.amount);
  }
  if (!isFinite(first)) first = cur;
  const posted = new Set(s.salaryPosted ?? []);
  for (let m = Math.min(first, cur); m <= cur; m++) {
    if (posted.has(m)) continue;
    const inc = incomeAt(s, m).income;
    // Pinned to the 1st, which is where a posted salary record is dated too, so
    // the two ways a month's income can arrive land on the same day.
    if (inc) place(monthStartTs(m), -inc);
  }
  const out = points.map(() => 0);
  let run = 0;
  for (let i = points.length - 1; i >= 0; i--) { run += contrib[i]; out[i] = base + run; }
  return out;
};

// The earliest month the app has any activity in — where a reconstructed series
// has to start. Before it, assetSeries reports 0 rather than a real past figure,
// because totalLeftToSpend clamps its own range the same way.
export const firstActivityMonth = (s: State) => {
  let first = Infinity;
  for (const t of s.transactions) { const m = mk(t.date); if (m < first) first = m; }
  for (const e of s.savings) if (e.month < first) first = e.month;
  return isFinite(first) ? first : mk(Date.now());
};

// The most recent record that actually holds a balance for this account, and
// that balance. Records may deliberately omit accounts, so anchors differ per
// account. null means the account has never been recorded — that is "unknown",
// NOT zero: treating it as zero would show a confidently wrong balance for an
// account you only ever spend from.
export const anchorFor = (s: State, accountId: string): { date: number; amount: number } | null => {
  for (const r of sortedAssetRecords(s)) {
    const b = r.balances.find((x) => x.accountId === accountId);
    if (b) return { date: r.date, amount: b.amount };
  }
  return null;
};

// Start-of-day for a timestamp. Balances are compared by DAY, never by exact
// time: a hand-typed balance means "what I had at the end of that day", and the
// date controls mix noon (calendar pick) with the current time ("today"), so a
// raw timestamp compare would make the hour you happened to tap load-bearing.
const startOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

// What an account holds now: its last recorded balance plus everything tagged to
// it since. With no record to anchor to it still returns the net of what you
// tagged, with `since: null` marking it as a flow rather than a true balance —
// otherwise tagging a transaction would never move it out of the residual, which
// is the whole point of tagging.
export const computedBalance = (s: State, accountId: string): { amount: number; since: number | null } => {
  const anchor = anchorFor(s, accountId);
  // -Infinity when unanchored, so every tagged flow counts
  const cutoff = anchor ? startOfDay(anchor.date) : -Infinity;
  let amount = anchor ? anchor.amount : 0;
  for (const t of s.transactions) {
    if (startOfDay(t.date) <= cutoff) continue; // that day is already inside the snapshot
    // Written out per type on purpose. A catch-all `else` would treat a 'save'
    // as a transfer and quietly drain the account it was tagged to — money that
    // has not gone anywhere.
    switch (t.type) {
      case 'expense':
        if (t.accountId === accountId) amount -= t.amount;
        break;
      case 'income':
        if (t.accountId === accountId) amount += t.amount;
        break;
      case 'transfer': // one row, both sides
        if (t.accountId === accountId) amount -= t.amount;
        if (t.toAccountId === accountId) amount += t.amount;
        break;
      case 'save':
        break; // earmarked, not moved — it is still sitting in the account
      default: {
        const unreachable: never = t.type; // a new type must be handled here
        return unreachable;
      }
    }
  }
  return { amount, since: anchor ? anchor.date : null };
};

// Computed assets split by WHERE the money sits, one entry per asset category
// plus whatever can't be placed. Categories rather than accounts on purpose:
// "62% in banks" is a shape you can act on, "11% in Maybank Savings" is
// bookkeeping — the per-account figures live on the Assets screen.
//
// `residual` completes the picture: categories only cover money that has been
// tagged and anchored, and a split that quietly omitted the rest would not add
// up to the headline it sits under. It can be negative, when tagged balances
// exceed the computed total.
//
// The colour is left to the caller — the store has no business knowing the
// palette, and the residual has no category to take one from.
export const assetSplit = (s: State) => {
  const byCat = s.assetCategories.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    amount: s.assetAccounts.reduce((sum, a) => (a.categoryId === c.id ? sum + computedBalance(s, a.id).amount : sum), 0),
  }));
  const known = byCat.reduce((a, c) => a + c.amount, 0);
  return { byCat, residual: computedAssets(s) - known };
};

// A month's income that hasn't been spent or set aside yet — the same figure Home
// shows as "left to spend". Money still sitting in your accounts, so a record has
// to count it or every reconciliation looks short by a month's float. Goes
// negative when you overspent that month. This month's savings contributions are
// subtracted here and counted in goalsSavedTotal, so nothing is double-counted.
export const leftToSpendIn = (s: State, month: number) => {
  let spent = 0;
  let extra = 0;
  for (const t of s.transactions) {
    if (mk(t.date) !== month) continue;
    // explicit per type: a transfer is neither, it just moves your own money
    if (t.type === 'expense') spent += t.amount;
    else if (t.type === 'income') extra += t.amount;
  }
  return standingIncomeFor(s, month) + extra - spent - savingsForMonth(s, month);
};

// --- risk calculator ---
// The same RM100m ceiling the amount fields enforce (MAX_RM in src/lib/format),
// in sen. Repeated rather than imported: this file is deliberately standalone.
const MAX_SEN = 100000000 * 100;

// What a position ties up: price × contract size × lots. Derived on every read,
// so correcting any one of the three moves every total immediately.
//
// The clamp is unreachable through the form, which refuses anything larger. It
// is only here so a corrupt restore can't turn every figure on the page into a
// number too big to add up.
export const positionMargin = (p: RiskPosition) =>
  Math.min(Math.round(p.price * p.multiplier * p.quantity), MAX_SEN);

// An account's positions, newest first — the order the register lists them in.
export const positionsIn = (s: State, accountId: string) =>
  s.riskPositions.filter((p) => p.accountId === accountId).sort((a, b) => b.createdAt - a.createdAt);

// The whole risk picture for one account, in one place, so the account picker
// and the register can never disagree about whether you are over-committed.
export const riskExposure = (s: State, accountId: string) => {
  const acct = s.riskAccounts.find((a) => a.id === accountId);
  const balance = acct ? acct.balance : 0;
  let used = 0;
  for (const p of s.riskPositions) if (p.accountId === accountId) used += positionMargin(p);
  return {
    balance,
    used,
    // what is left before the margin outgrows the account; negative once it has
    free: balance - used,
    // Share of the balance committed. With no balance there is no denominator,
    // so this reports 0 rather than Infinity — `over` is what the warning reads.
    pct: balance > 0 ? (used / balance) * 100 : 0,
    // A comparison, never pct > 100: an account with no balance but open
    // positions is as over-committed as it gets, and would score 0%.
    over: used > balance,
  };
};

// --- fuel tracking ---
// Vehicles still worth offering. An archived one keeps every fill it already has.
export const liveVehicles = (s: State, keep?: string | null) =>
  s.vehicles.filter((v) => !v.archived || v.id === keep);

// How many fills name this vehicle. Above zero means deleting it would strip the
// attribution off real measurements, so it is archived instead.
export const fillCountFor = (s: State, vehicleId: string) =>
  s.transactions.reduce((a, t) => a + (t.fuel && t.fuel.vehicleId === vehicleId ? 1 : 0), 0);

// Every fill for one vehicle, oldest first — the order the odometer moved in.
// Sorted by DATE, not by odometer: sorting by the reading would quietly repair a
// typo by reordering history, where sorting by date leaves the impossible leg
// visible so it can be reported and dropped.
export type Fill = { txnId: string; date: number; amount: number; odometer: number; litres: number; full: boolean };
export const fillsForVehicle = (s: State, vehicleId: string | null): Fill[] =>
  s.transactions
    .filter((t) => t.fuel != null && t.fuel.vehicleId === vehicleId)
    .map((t) => ({ txnId: t.id, date: t.date, amount: t.amount, odometer: t.fuel!.odometer, litres: t.fuel!.litres, full: t.fuel!.full }))
    .sort((a, b) => a.date - b.date || a.odometer - b.odometer);

// The measurable stretches between two full tanks.
//
// Economy can only be known full-to-full: a part-fill leaves an unknown amount
// already in the tank, so on its own it measures nothing. Its litres and its
// cost are therefore carried forward and charged against the next full tank,
// which is the distance they were actually burned over.
//
// `skipped` counts legs thrown away because the odometer did not move forward.
// Reported rather than swallowed — that is a typo, and silently averaging it in
// would move every figure on the page with no way to see why.
export type FuelLeg = { at: number; txnId: string; distance: number; litres: number; cost: number };
export const fuelLegs = (s: State, vehicleId: string | null): { legs: FuelLeg[]; skipped: number } => {
  const legs: FuelLeg[] = [];
  let skipped = 0;
  let litres = 0;
  let cost = 0;
  let lastFull: Fill | null = null;
  for (const f of fillsForVehicle(s, vehicleId)) {
    // before the full-tank check: everything added since the last full tank
    // belongs to the stretch that ends at the next one
    litres += f.litres;
    cost += f.amount;
    if (!f.full) continue;
    if (lastFull) {
      const distance = f.odometer - lastFull.odometer;
      if (distance > 0) legs.push({ at: f.date, txnId: f.txnId, distance, litres, cost });
      else skipped++;
    }
    // the first full tank opens the first stretch and measures nothing itself
    lastFull = f;
    litres = 0;
    cost = 0;
  }
  return { legs, skipped };
};

// Everything the hero card needs, over whichever legs are in scope.
//
// The totals are summed and THEN divided — never the mean of the per-leg
// figures. Averaging ratios gives a 40km leg the same say as a 600km one, which
// is a different question from "how far does a litre take me", and the answer is
// wrong by however much the legs differ in length.
export const fuelSummary = (legs: FuelLeg[]) => {
  let distance = 0;
  let litres = 0;
  let cost = 0;
  let best: FuelLeg | null = null;
  let worst: FuelLeg | null = null;
  for (const l of legs) {
    distance += l.distance;
    litres += l.litres;
    cost += l.cost;
    const e = l.distance / l.litres;
    if (!best || e > best.distance / best.litres) best = l;
    if (!worst || e < worst.distance / worst.litres) worst = l;
  }
  return {
    legs: legs.length,
    distance,
    litres,
    cost,
    // null rather than 0 when there is nothing to divide: no reading yet is a
    // different fact from a reading of zero, and only one of them is true here.
    kmPerL: litres > 0 ? distance / litres : null,
    lPer100km: distance > 0 ? (litres / distance) * 100 : null,
    senPerKm: distance > 0 ? cost / distance : null,
    best: best ? best.distance / best.litres : null,
    worst: worst ? worst.distance / worst.litres : null,
  };
};
