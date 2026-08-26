// "Kept in categories": every category keeps the budget it didn't spend, month
// after month, and that money is still yours to spend on that category later.
//
//   Shopping RM150/month, nothing spent in Jun or Jul → RM300 kept going into
//   August, so August has RM150 + RM300 = RM450 available. Buy a RM400 jacket
//   and log it as Shopping: RM50 available, not "over budget".
//
// Rules
//   • Only finished months add to the kept balance; the month in progress is
//     shown as "available" (kept so far + this month's budget − spent).
//   • Each month uses the budget that was in force then (budgetAt).
//   • A category can't go into debt: spending past what it had available is
//     simply paid from that month's unassigned income, and the balance restarts
//     at zero. (The month-end sweep already sees the spend, so nothing is
//     double-counted.)
//   • Kept money is savings. Home's "Total saved" = goals + kept, and the
//     month-end sweep to the Savings goal excludes whatever categories kept.

import type { State, Category } from '../../store';
import { budgetAt } from '../../store';

type KeptSeries = {
  // kept balance per category after each finished month: month → (categoryId → sen)
  byMonth: Map<number, Map<string, number>>;
  // total kept across categories after each finished month: month → sen
  totals: Map<number, number>;
  fromMonth: number | null; // first month counted, or null with no history
};

const mk = (ts: number) => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); };

// Earliest month with any activity — the first transaction, income entry or category.
function firstActivityMonth(state: State): number | null {
  let first: number | null = null;
  const consider = (m: number) => { if (first == null || m < first) first = m; };
  for (const t of state.transactions) consider(mk(t.date));
  for (const e of state.incomeHistory) consider(e.month);
  for (const c of state.categories) if (c.budgetHistory[0]) consider(c.budgetHistory[0].month);
  return first;
}

// expense per category per month, one pass: `${catId}:${month}` → sen
function spendIndex(state: State): Map<string, number> {
  const spent = new Map<string, number>();
  for (const t of state.transactions) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    const key = `${t.categoryId}:${mk(t.date)}`;
    spent.set(key, (spent.get(key) ?? 0) + t.amount);
  }
  return spent;
}

// Kept balances after every finished month up to `throughMonth` (inclusive).
function keptSeries(state: State, throughMonth: number): KeptSeries {
  const fromMonth = firstActivityMonth(state);
  const byMonth = new Map<number, Map<string, number>>();
  const totals = new Map<number, number>();
  if (fromMonth == null || fromMonth > throughMonth) return { byMonth, totals, fromMonth };

  const spent = spendIndex(state);
  const running = new Map<string, number>();
  for (let m = fromMonth; m <= throughMonth; m++) {
    let total = 0;
    const snapshot = new Map<string, number>();
    for (const c of state.categories) {
      const prev = running.get(c.id) ?? 0;
      const bal = Math.max(0, prev + budgetAt(c, m) - (spent.get(`${c.id}:${m}`) ?? 0));
      running.set(c.id, bal);
      snapshot.set(c.id, bal);
      total += bal;
    }
    byMonth.set(m, snapshot);
    totals.set(m, total);
  }
  return { byMonth, totals, fromMonth };
}

// Kept balance of one category going INTO `month` (i.e. after month − 1 finished).
function keptBefore(series: KeptSeries, categoryId: string, month: number): number {
  return series.byMonth.get(month - 1)?.get(categoryId) ?? 0;
}

// Total kept across all categories going into `month`.
function keptTotalBefore(series: KeptSeries, month: number): number {
  return series.totals.get(month - 1) ?? 0;
}

type Available = {
  kept: number;      // carried in from earlier months
  budget: number;    // this month's budget
  spent: number;     // this month's spend
  available: number; // kept + budget − spent (negative = past everything you had)
};

// What a category has to spend in `month`, and where it came from.
function availableIn(state: State, series: KeptSeries, category: Category, month: number, spentThisMonth: number): Available {
  const kept = keptBefore(series, category.id, month);
  const budget = budgetAt(category, month);
  return { kept, budget, spent: spentThisMonth, available: kept + budget - spentThisMonth };
}

// Month-end sweep amount for `month`: income not assigned to any budget, i.e.
// everything left after spending, manual saving, and what categories kept.
// `manualSaved` must exclude previous sweep entries.
function sweepAmount(series: KeptSeries, month: number, income: number, spent: number, manualSaved: number): number {
  const reserveChange = (series.totals.get(month) ?? 0) - (series.totals.get(month - 1) ?? 0);
  return income - spent - manualSaved - reserveChange;
}

export { keptSeries, keptBefore, keptTotalBefore, availableIn, sweepAmount, firstActivityMonth };
export type { KeptSeries, Available };
