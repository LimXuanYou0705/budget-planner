// "Saved from budgets": for every category with a monthly budget, the budget
// you did NOT spend in each finished month, accumulated over time.
//
//   Shopping budget RM150, nothing spent in June or July → RM300 saved by August.
//
// Overspending counts against it (a month at RM200 on a RM150 budget takes RM50
// back), so the figure is honest rather than flattering. Only finished months
// are counted — the month you are still in can't be judged yet.
//
// Each month uses the budget that was in force THEN (budgetAt), so raising a
// budget today doesn't rewrite last year, and a category only starts counting
// from the month it was created.
//
// Note this is a breakdown, not extra money: the month-end auto-sweep already
// moves the whole month's leftover into your Savings goal; this shows which
// budgets that leftover came from.

import type { State, Category } from '../../store';
import { budgetAt } from '../../store';

type CategorySaving = {
  category: Category;
  saved: number;   // sen, may be negative when a category ran over on balance
  months: number;  // how many finished months were counted for this category
};

type BudgetSavings = {
  rows: CategorySaving[];   // one per category that had a budget in the window, biggest saving first
  total: number;            // sen — sum of the rows
  fromMonth: number | null; // first month counted (monthKey), or null when there's no history yet
  throughMonth: number;     // last month counted (monthKey)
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

// Savings accumulated over finished months up to and including `throughMonth`.
// Pass `viewedMonth - 1` to show "what has been saved going into this month".
function budgetSavingsThrough(state: State, throughMonth: number, now = Date.now()): BudgetSavings {
  const lastFinished = Math.min(throughMonth, mk(now) - 1);
  const fromMonth = firstActivityMonth(state);
  if (fromMonth == null || fromMonth > lastFinished) {
    return { rows: [], total: 0, fromMonth, throughMonth: lastFinished };
  }

  // spend per category per month, one pass over the transactions
  const spent = new Map<string, number>(); // `${catId}:${month}` → sen
  for (const t of state.transactions) {
    if (t.type !== 'expense' || !t.categoryId) continue;
    const m = mk(t.date);
    if (m < fromMonth || m > lastFinished) continue;
    const key = `${t.categoryId}:${m}`;
    spent.set(key, (spent.get(key) ?? 0) + t.amount);
  }

  const rows: CategorySaving[] = [];
  for (const category of state.categories) {
    let saved = 0;
    let months = 0;
    for (let m = fromMonth; m <= lastFinished; m++) {
      const budget = budgetAt(category, m);
      if (budget <= 0) continue; // not yet created, or no budget that month
      months++;
      saved += budget - (spent.get(`${category.id}:${m}`) ?? 0);
    }
    if (months > 0) rows.push({ category, saved, months });
  }
  rows.sort((a, b) => b.saved - a.saved);
  const total = rows.reduce((a, r) => a + r.saved, 0);
  return { rows, total, fromMonth, throughMonth: lastFinished };
}

export { budgetSavingsThrough, firstActivityMonth };
export type { CategorySaving, BudgetSavings };
