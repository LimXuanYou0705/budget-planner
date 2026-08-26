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

export type TxnType = 'expense' | 'income';

export type Txn = {
  id: string;
  amount: number;
  categoryId: string | null;
  type: TxnType;
  note: string;
  date: number;
};

// A budget change, effective from its month until the next entry.
export type BudgetEntry = { month: number; budget: number }; // monthKey, sen

export type Category = {
  id: string;
  name: string;
  icon: string;   // MaterialCommunityIcons name (e.g. 'cart', 'gas-station')
  color: string;
  budget: number; // current monthly budget (sen) — mirrors the latest budgetHistory entry
  // Dated budget changes, sorted ascending. The first entry doubles as the
  // month the category came into existence, so past months before it have no
  // budget (and can't accrue "saved from budget").
  budgetHistory: BudgetEntry[];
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
};

// A dated savings contribution toward a goal. Bucketed by month so we can show
// "saved this month" and reduce that month's left-to-spend.
export type SavingEntry = {
  id: string;
  goalId: string;
  amount: number; // sen
  month: number;  // monthKey (year*12 + month) the saving was made in
  // 'sweep' = created automatically at month end from unassigned income;
  // absent = you added it yourself. Sweeps are recomputed, so they must be
  // tellable apart from your own contributions.
  source?: 'sweep';
};

export type Recurring = {
  id: string;
  name: string;
  amount: number;        // sen
  type: TxnType;
  categoryId: string | null;
  dayOfMonth: number;    // 1–28
  lastPostedMonth: number | null; // monthKey (year*12+month) last auto-posted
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
};

// starts completely empty — you fill it with your own numbers
const initialState: State = { income: 0, grossSalary: 0, incomeHistory: [], categories: [], transactions: [], goals: [], recurring: [], savings: [], sweepEnabled: true, sweepGoalId: null, sweptThrough: 0 };

// monthKey: a single comparable integer per calendar month (year*12 + month).
const mk = (ts: number) => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); };

const STORAGE_KEY = 'budgetPlanner.state.v1';
// Bumped when the month-end rule changed to let categories keep unspent budget
// (kept version 1). Saves from before are migrated once in loadState.
const KEPT_VERSION = 1;

type Action =
  | { type: 'hydrate'; state: Partial<State> }
  | { type: 'setIncome'; month: number; amount: number }
  | { type: 'setSalary'; month: number; gross: number; net: number }
  | { type: 'updateIncomeEntry'; oldMonth: number; month: number; income: number; grossSalary: number }
  | { type: 'deleteIncomeEntry'; month: number }
  | { type: 'addCategory'; category: Category }
  // `budgetFrom`: the month a changed budget takes effect (defaults to now)
  | { type: 'updateCategory'; id: string; patch: Partial<Omit<Category, 'budgetHistory'>>; budgetFrom?: number }
  | { type: 'deleteCategory'; id: string }
  | { type: 'addTransaction'; txn: Txn }
  | { type: 'updateTransaction'; id: string; patch: Partial<Txn> }
  | { type: 'deleteTransaction'; id: string }
  | { type: 'addGoal'; goal: Goal }
  | { type: 'updateGoal'; id: string; patch: Partial<Goal> }
  | { type: 'deleteGoal'; id: string }
  | { type: 'addSaving'; entry: SavingEntry }
  | { type: 'deleteSaving'; id: string }
  | { type: 'applySweep'; entries: SavingEntry[]; newGoal: Goal | null; sweptThrough: number }
  | { type: 'setSweepEnabled'; value: boolean }
  | { type: 'addRecurring'; rule: Recurring }
  | { type: 'updateRecurring'; id: string; patch: Partial<Recurring> }
  | { type: 'deleteRecurring'; id: string }
  | { type: 'postRecurring'; txns: Txn[]; ids: string[]; month: number }
  | { type: 'importState'; raw: any }
  | { type: 'reset' };

// Insert/replace the income entry for a month (one entry per effective-month),
// keeping the list sorted ascending by month.
function upsertIncome(history: IncomeEntry[], month: number, income: number, grossSalary: number): IncomeEntry[] {
  return [...history.filter((e) => e.month !== month), { month, income, grossSalary }].sort((a, b) => a.month - b.month);
}

// Insert/replace a category's budget entry for a month, keeping the list
// sorted. Entries after `month` are dropped: a change made "from June" is the
// budget from June onward, so a later (now stale) entry would contradict it.
function upsertBudget(history: BudgetEntry[], month: number, budget: number): BudgetEntry[] {
  return [...history.filter((e) => e.month < month), { month, budget }];
}

// Sync the convenience `income`/`grossSalary` fields to the most recent entry.
function withCurrentIncome(state: State, history: IncomeEntry[]): State {
  const latest = history.length ? history[history.length - 1] : null;
  return { ...state, incomeHistory: history, income: latest ? latest.income : 0, grossSalary: latest ? latest.grossSalary : 0 };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'hydrate':
      // merge saved data over defaults so older saves missing new fields still work
      return { ...initialState, ...action.state };
    case 'setIncome':
      return withCurrentIncome(state, upsertIncome(state.incomeHistory, action.month, action.amount, 0));
    case 'setSalary':
      return withCurrentIncome(state, upsertIncome(state.incomeHistory, action.month, action.net, action.gross));
    case 'updateIncomeEntry':
      return withCurrentIncome(state, upsertIncome(state.incomeHistory.filter((e) => e.month !== action.oldMonth), action.month, action.income, action.grossSalary));
    case 'deleteIncomeEntry':
      return withCurrentIncome(state, state.incomeHistory.filter((e) => e.month !== action.month));
    case 'addCategory':
      return { ...state, categories: [...state.categories, action.category] };
    case 'updateCategory':
      return {
        ...state,
        categories: state.categories.map((c) => {
          if (c.id !== action.id) return c;
          const next = { ...c, ...action.patch };
          if (action.patch.budget != null && action.patch.budget !== c.budget) {
            next.budgetHistory = upsertBudget(c.budgetHistory, action.budgetFrom ?? mk(Date.now()), action.patch.budget);
            next.budget = next.budgetHistory[next.budgetHistory.length - 1].budget;
          }
          return next;
        }),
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
    case 'updateTransaction':
      return {
        ...state,
        transactions: state.transactions.map((t) =>
          t.id === action.id ? { ...t, ...action.patch } : t
        ),
      };
    case 'deleteTransaction':
      return {
        ...state,
        transactions: state.transactions.filter((t) => t.id !== action.id),
      };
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
    case 'addSaving':
      return {
        ...state,
        savings: [action.entry, ...state.savings],
        goals: state.goals.map((g) => (g.id === action.entry.goalId ? { ...g, saved: g.saved + action.entry.amount } : g)),
      };
    case 'deleteSaving': {
      const entry = state.savings.find((s) => s.id === action.id);
      if (!entry) return state;
      return {
        ...state,
        savings: state.savings.filter((s) => s.id !== action.id),
        goals: state.goals.map((g) => (g.id === entry.goalId ? { ...g, saved: Math.max(0, g.saved - entry.amount) } : g)),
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
        savings: [...action.entries, ...state.savings],
        sweepGoalId: action.newGoal ? action.newGoal.id : state.sweepGoalId,
        sweptThrough: action.sweptThrough,
      };
    }
    case 'setSweepEnabled':
      return { ...state, sweepEnabled: action.value };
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
  const old = parsed.version !== 2;
  const amt = (v: any) => {
    const n = Number(v);
    if (!isFinite(n) || n < 0) return 0;
    return old ? Math.round(n * 100) : Math.round(n);
  };
  const transactions: Txn[] = Array.isArray(parsed.transactions)
    ? parsed.transactions
        .filter((t: any) => t && typeof t.id === 'string' && (t.type === 'income' || t.type === 'expense'))
        .map((t: any) => ({
          id: t.id,
          amount: amt(t.amount),
          categoryId: typeof t.categoryId === 'string' ? t.categoryId : null,
          type: t.type,
          note: typeof t.note === 'string' ? t.note : '',
          date: typeof t.date === 'number' && isFinite(t.date) ? t.date : Date.now(),
        }))
    : [];
  // Categories saved before budget history existed get one entry starting at the
  // first month with any data, so their past months keep counting as budgeted.
  const firstDataMonth = transactions.length ? Math.min(...transactions.map((t) => mk(t.date))) : mk(Date.now());
  const categories: Category[] = Array.isArray(parsed.categories)
    ? parsed.categories
        .filter((c: any) => c && typeof c.id === 'string')
        .map((c: any) => {
          const budget = amt(c.budget);
          const history: BudgetEntry[] = Array.isArray(c.budgetHistory)
            ? c.budgetHistory
                .filter((e: any) => e && typeof e.month === 'number' && isFinite(e.month))
                .map((e: any) => ({ month: Math.round(e.month), budget: amt(e.budget) }))
                .sort((a: BudgetEntry, b: BudgetEntry) => a.month - b.month)
            : [];
          return {
            id: c.id,
            name: String(c.name ?? 'Category').slice(0, 40),
            icon: typeof c.icon === 'string' ? c.icon : 'shape-outline',
            color: typeof c.color === 'string' ? c.color : '#5D6AF0',
            budget: history.length ? history[history.length - 1].budget : budget,
            budgetHistory: history.length ? history : [{ month: firstDataMonth, budget }],
          };
        })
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
          saved: amt(g.saved),
          kind: g.kind === 'sinking' ? 'sinking' : 'savings',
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
  let savings: SavingEntry[] = Array.isArray(parsed.savings)
    ? parsed.savings
        .filter((s: any) => s && typeof s.id === 'string' && typeof s.goalId === 'string' && goalIds.has(s.goalId))
        .map((s: any) => ({
          id: s.id,
          goalId: s.goalId,
          amount: amt(s.amount),
          month: typeof s.month === 'number' && isFinite(s.month) ? Math.round(s.month) : mk(Date.now()),
          ...(s.source === 'sweep' ? { source: 'sweep' as const } : {}),
        }))
    : [];
  const latest = incomeHistory.length ? incomeHistory[incomeHistory.length - 1] : null;
  const sweepGoalId = typeof parsed.sweepGoalId === 'string' && goalIds.has(parsed.sweepGoalId) ? parsed.sweepGoalId : null;
  let sweptThrough = typeof parsed.sweptThrough === 'number' && isFinite(parsed.sweptThrough) ? Math.round(parsed.sweptThrough) : mk(Date.now()) - 1;

  // One-time migration to the "categories keep unspent budget" rule. Old sweeps
  // moved ALL leftover into the Savings goal, including what categories should
  // now have kept — so they are removed here and every finished month is swept
  // again by the new rule on the next launch. Old sweep entries carry no tag;
  // one is recognised as the month's only entry into the sweep goal whose
  // amount equals that month's leftover exactly. Anything ambiguous is left as
  // a manual contribution, so nothing you added by hand is ever removed.
  if (parsed.keptVersion !== KEPT_VERSION && sweepGoalId) {
    const incByM = new Map<number, number>();
    const expByM = new Map<number, number>();
    for (const t of transactions) {
      const m = mk(t.date);
      if (t.type === 'income') incByM.set(m, (incByM.get(m) ?? 0) + t.amount);
      else expByM.set(m, (expByM.get(m) ?? 0) + t.amount);
    }
    const incomeFor = (m: number) => {
      let best: IncomeEntry | null = null;
      let earliest: IncomeEntry | null = null;
      for (const e of incomeHistory) {
        if (e.month <= m && (!best || e.month > best.month)) best = e;
        if (!earliest || e.month < earliest.month) earliest = e;
      }
      return (best ?? earliest)?.income ?? 0;
    };
    const removed = new Map<string, number>(); // goalId → sen taken back out
    const keep: SavingEntry[] = [];
    const byMonth = new Map<number, SavingEntry[]>();
    for (const s of savings) { const arr = byMonth.get(s.month) ?? []; arr.push(s); byMonth.set(s.month, arr); }
    for (const [m, entries] of byMonth) {
      const candidates = entries.filter((s) => s.goalId === sweepGoalId && !s.source);
      const others = entries.filter((s) => !candidates.includes(s));
      const leftover = incomeFor(m) + (incByM.get(m) ?? 0) - (expByM.get(m) ?? 0) - others.reduce((a, s) => a + s.amount, 0);
      const isSweep = m <= sweptThrough && candidates.length === 1 && candidates[0].amount === leftover;
      for (const s of entries) {
        if (isSweep && s === candidates[0]) removed.set(s.goalId, (removed.get(s.goalId) ?? 0) + s.amount);
        else keep.push(s);
      }
    }
    savings = keep;
    for (const g of goals) if (removed.has(g.id)) g.saved = Math.max(0, g.saved - removed.get(g.id)!);
    // re-sweep everything from the start under the new rule
    const first = transactions.length ? Math.min(...transactions.map((t) => mk(t.date))) : mk(Date.now());
    sweptThrough = Math.min(sweptThrough, first - 1);
  }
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
    sweptThrough,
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
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: 2, keptVersion: KEPT_VERSION })).catch(() => {});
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

// The budget a category had in a given month: the latest entry on/before that
// month, or 0 before the category existed.
export const budgetAt = (c: Category, month: number): number => {
  let best: BudgetEntry | null = null;
  for (const e of c.budgetHistory) if (e.month <= month && (!best || e.month > best.month)) best = e;
  return best ? best.budget : 0;
};

// A brand-new category: its history starts this month.
export const newCategory = (fields: Omit<Category, 'budgetHistory'>): Category => ({
  ...fields,
  budgetHistory: [{ month: mk(Date.now()), budget: fields.budget }],
});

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

// How much was saved toward a goal in a given month (sum of that month's contributions).
export const savedInMonth = (s: State, goalId: string, month: number) =>
  s.savings.filter((e) => e.goalId === goalId && e.month === month).reduce((a, e) => a + e.amount, 0);

// Total saved across all goals in a given month — this reduces that month's left-to-spend.
export const savingsForMonth = (s: State, month: number) =>
  s.savings.filter((e) => e.month === month).reduce((a, e) => a + e.amount, 0);

// Only what you contributed yourself that month (month-end sweeps excluded).
export const manualSavingsForMonth = (s: State, month: number) =>
  s.savings.filter((e) => e.month === month && e.source !== 'sweep').reduce((a, e) => a + e.amount, 0);

// Everything in goals, whatever its source.
export const goalsTotal = (s: State) => s.goals.reduce((a, g) => a + g.saved, 0);

export { KEPT_VERSION, loadState };
