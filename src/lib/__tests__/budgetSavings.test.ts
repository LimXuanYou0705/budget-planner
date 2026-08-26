import { budgetSavingsThrough } from '../budgetSavings';
import type { State, Category, Txn } from '../../../store';

// monthKey helpers for readable tests: 2026*12 + (month-1)
const M = (year: number, month1: number) => year * 12 + (month1 - 1);
const APR = M(2026, 4), MAY = M(2026, 5), JUN = M(2026, 6), JUL = M(2026, 7), AUG = M(2026, 8);
const ts = (month: number, day = 10) => new Date(Math.floor(month / 12), month % 12, day, 12).getTime();
const NOW = ts(AUG, 26);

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

describe('budgetSavingsThrough', () => {
  test("the user's example: RM150 budget, nothing spent in Jun and Jul → RM300 going into Aug", () => {
    const shopping = cat('shopping', 15000, JUN);
    const s = state([shopping], []);
    const r = budgetSavingsThrough(s, AUG - 1, NOW);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].saved).toBe(30000);
    expect(r.rows[0].months).toBe(2);
    expect(r.total).toBe(30000);
  });

  test('spending reduces the saving; overspending goes negative', () => {
    const food = cat('food', 10000, JUN);
    const s = state([food], [spend('food', 4000, JUN), spend('food', 15000, JUL)]);
    const r = budgetSavingsThrough(s, AUG - 1, NOW);
    // Jun: +6000, Jul: -5000
    expect(r.rows[0].saved).toBe(1000);
  });

  test('the current (unfinished) month is never counted', () => {
    const food = cat('food', 10000, JUN);
    const s = state([food], [spend('food', 100, AUG)]);
    const r = budgetSavingsThrough(s, AUG, NOW); // asking "through Aug" still stops at Jul
    expect(r.throughMonth).toBe(JUL);
    expect(r.rows[0].months).toBe(2);
  });

  test('months before the category existed do not count', () => {
    const late = cat('late', 10000, JUL);
    const s = state([late], [spend('late', 100, APR)]); // data goes back to April
    const r = budgetSavingsThrough(s, AUG - 1, NOW);
    expect(r.rows[0].months).toBe(1); // only July
    expect(r.rows[0].saved).toBe(10000);
  });

  test('each month uses the budget in force then', () => {
    const groc = cat('groc', 60000, APR, [{ month: APR, budget: 55000 }, { month: JUN, budget: 60000 }]);
    const s = state([groc], []);
    const r = budgetSavingsThrough(s, JUL, NOW);
    // Apr 550 + May 550 + Jun 600 + Jul 600
    expect(r.rows[0].saved).toBe(55000 * 2 + 60000 * 2);
  });

  test('categories with no budget are left out; rows sort biggest saving first', () => {
    const a = cat('a', 10000, JUN);
    const b = cat('b', 30000, JUN);
    const none = cat('none', 0, JUN);
    const r = budgetSavingsThrough(state([a, b, none], []), AUG - 1, NOW);
    expect(r.rows.map((x) => x.category.id)).toEqual(['b', 'a']);
  });

  test('no data at all → empty result', () => {
    const s = { ...state([], []), incomeHistory: [] };
    expect(budgetSavingsThrough(s, AUG - 1, NOW).rows).toEqual([]);
  });
});
