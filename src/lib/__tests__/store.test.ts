import { budgetAt, newCategory, incomeAt } from '../../../store';
import type { Category, State } from '../../../store';

const M = (year: number, month1: number) => year * 12 + (month1 - 1);

describe('budgetAt', () => {
  const cat: Category = {
    id: 'g', name: 'Groceries', icon: 'cart', color: '#000', budget: 60000,
    budgetHistory: [{ month: M(2026, 4), budget: 55000 }, { month: M(2026, 6), budget: 60000 }],
  };
  test('returns the budget in force for each month', () => {
    expect(budgetAt(cat, M(2026, 4))).toBe(55000);
    expect(budgetAt(cat, M(2026, 5))).toBe(55000);
    expect(budgetAt(cat, M(2026, 6))).toBe(60000);
    expect(budgetAt(cat, M(2027, 1))).toBe(60000);
  });
  test('is 0 before the category existed', () => {
    expect(budgetAt(cat, M(2026, 3))).toBe(0);
  });
});

describe('newCategory', () => {
  test('starts its budget history this month with the given budget', () => {
    const c = newCategory({ id: 'x', name: 'X', icon: 'cart', color: '#000', budget: 12300 });
    const now = new Date();
    expect(c.budgetHistory).toEqual([{ month: now.getFullYear() * 12 + now.getMonth(), budget: 12300 }]);
    expect(c.budget).toBe(12300);
  });
});

describe('incomeAt', () => {
  const s = { incomeHistory: [{ month: M(2026, 4), income: 435000, grossSalary: 0 }, { month: M(2026, 7), income: 478000, grossSalary: 0 }] } as State;
  test('latest entry on or before the month wins', () => {
    expect(incomeAt(s, M(2026, 5)).income).toBe(435000);
    expect(incomeAt(s, M(2026, 7)).income).toBe(478000);
  });
  test('months before the first entry fall back to the earliest income', () => {
    expect(incomeAt(s, M(2026, 1)).income).toBe(435000);
  });
});
