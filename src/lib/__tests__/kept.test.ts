import { keptSeries, keptBefore, keptTotalBefore, availableIn, sweepAmount } from '../kept';
import type { State, Category, Txn } from '../../../store';

const M = (year: number, month1: number) => year * 12 + (month1 - 1);
const APR = M(2026, 4), JUN = M(2026, 6), JUL = M(2026, 7), AUG = M(2026, 8);
const ts = (month: number, day = 10) => new Date(Math.floor(month / 12), month % 12, day, 12).getTime();

const cat = (id: string, budget: number, from = APR, history?: Category['budgetHistory']): Category => ({
  id, name: id, icon: 'cart', color: '#000', budget, budgetHistory: history ?? [{ month: from, budget }],
});
const spend = (categoryId: string, amount: number, month: number): Txn => ({
  id: `${categoryId}-${month}-${amount}`, amount, categoryId, type: 'expense', note: '', date: ts(month),
});
const state = (categories: Category[], transactions: Txn[]): State => ({
  income: 0, grossSalary: 0, incomeHistory: [{ month: APR, income: 400000, grossSalary: 0 }],
  categories, transactions, goals: [], recurring: [], savings: [], sweepEnabled: true, sweepGoalId: null, sweptThrough: 0,
});

describe('keptSeries — categories keep their unspent budget', () => {
  test("the user's example: RM150 budget, nothing spent in Jun and Jul → RM300 kept going into Aug", () => {
    const s = state([cat('shopping', 15000, JUN)], []);
    const series = keptSeries(s, JUL);
    expect(keptBefore(series, 'shopping', AUG)).toBe(30000);
    expect(keptTotalBefore(series, AUG)).toBe(30000);
  });

  test('spending reduces what is kept', () => {
    const s = state([cat('food', 10000, JUN)], [spend('food', 4000, JUN), spend('food', 7000, JUL)]);
    // Jun keeps 6000; Jul: 6000 + 10000 − 7000 = 9000
    expect(keptBefore(keptSeries(s, JUL), 'food', AUG)).toBe(9000);
  });

  test('spending past everything available restarts at zero — no debt is carried', () => {
    const s = state([cat('shop', 15000, JUN)], [spend('shop', 50000, JUL)]); // had 15000 + 15000 = 30000 available
    const series = keptSeries(s, JUL);
    expect(keptBefore(series, 'shop', AUG)).toBe(0);
    // and August starts fresh with just its own budget
    expect(availableIn(s, series, s.categories[0], AUG, 0).available).toBe(15000);
  });

  test('months before the category existed do not count', () => {
    const s = state([cat('late', 10000, JUL)], [spend('late', 100, APR)]);
    expect(keptBefore(keptSeries(s, JUL), 'late', AUG)).toBe(10000);
  });

  test('each month uses the budget in force then', () => {
    const groc = cat('groc', 60000, APR, [{ month: APR, budget: 55000 }, { month: JUN, budget: 60000 }]);
    const series = keptSeries(state([groc], []), JUL);
    expect(keptBefore(series, 'groc', AUG)).toBe(55000 * 2 + 60000 * 2);
  });

  test('a category with no budget keeps nothing', () => {
    const series = keptSeries(state([cat('none', 0, JUN)], []), JUL);
    expect(keptBefore(series, 'none', AUG)).toBe(0);
  });

  test('no history → empty series', () => {
    const s = { ...state([], []), incomeHistory: [] };
    const series = keptSeries(s, JUL);
    expect(series.fromMonth).toBeNull();
    expect(keptTotalBefore(series, AUG)).toBe(0);
  });
});

describe('availableIn — this month first, then what was kept', () => {
  test('RM150 this month + RM300 kept, buy a RM400 jacket → RM50 available, not over', () => {
    const shop = cat('shop', 15000, JUN);
    const s = state([shop], [spend('shop', 40000, AUG)]);
    const a = availableIn(s, keptSeries(s, JUL), shop, AUG, 40000);
    expect(a).toEqual({ kept: 30000, budget: 15000, spent: 40000, available: 5000 });
  });
});

describe('sweepAmount — only unassigned income goes to the Savings goal', () => {
  test('what categories kept is excluded from the sweep', () => {
    // income 4000; one category budget 1500 spends 0 in Jun → keeps 1500
    const s = state([cat('shop', 150000, JUN)], []);
    const series = keptSeries(s, JUN);
    expect(sweepAmount(series, JUN, 400000, 0, 0)).toBe(400000 - 150000);
  });

  test('money released from a kept balance flows into the sweep', () => {
    // Jun keeps 1500; Jul spends 3000 in that category (1500 budget + 1500 kept) → kept drops to 0
    const s = state([cat('shop', 150000, JUN)], [spend('shop', 300000, JUL)]);
    const series = keptSeries(s, JUL);
    // income 4000 − spent 3000 − reserve change (0 − 1500 = −1500) = 2500
    expect(sweepAmount(series, JUL, 400000, 300000, 0)).toBe(250000);
  });

  test('your own goal contributions reduce the sweep, and totals still add up', () => {
    const s = state([cat('shop', 150000, JUN)], [spend('shop', 50000, JUN)]);
    const series = keptSeries(s, JUN);
    const swept = sweepAmount(series, JUN, 400000, 50000, 100000);
    const kept = keptTotalBefore(series, JUL);
    // income = spent + manual saving + kept + swept — nothing lost, nothing doubled
    expect(50000 + 100000 + kept + swept).toBe(400000);
  });
});
