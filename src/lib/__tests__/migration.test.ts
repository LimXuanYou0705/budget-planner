import { loadState } from '../../../store';

const M = (year: number, month1: number) => year * 12 + (month1 - 1);
const JUN = M(2026, 6), JUL = M(2026, 7);
const ts = (month: number, day = 10) => new Date(Math.floor(month / 12), month % 12, day, 12).getTime();

// A save from before categories kept their budget: the old month-end rule had
// already moved June's whole leftover (4000 − 500 spent − 300 saved to Trip =
// 3200) into the Savings goal.
const legacySave = () => ({
  version: 2,
  incomeHistory: [{ month: JUN, income: 400000, grossSalary: 0 }],
  categories: [{ id: 'shop', name: 'Shopping', icon: 'cart', color: '#000', budget: 15000 }],
  transactions: [{ id: 't1', amount: 50000, categoryId: 'shop', type: 'expense', note: '', date: ts(JUN) }],
  goals: [
    { id: 'sav', name: 'Savings', icon: 'piggy-bank', color: '#000', target: 0, monthlyTarget: 0, saved: 320000 + 20000, kind: 'savings' },
    { id: 'trip', name: 'Trip', icon: 'airplane', color: '#000', target: 0, monthlyTarget: 0, saved: 30000, kind: 'savings' },
  ],
  savings: [
    { id: 's-sweep', goalId: 'sav', amount: 320000, month: JUN },   // the old automatic sweep
    { id: 's-manual', goalId: 'sav', amount: 20000, month: JUL },   // something the user added themselves
    { id: 's-trip', goalId: 'trip', amount: 30000, month: JUN },
  ],
  recurring: [],
  sweepEnabled: true,
  sweepGoalId: 'sav',
  sweptThrough: JUL,
});

describe('migration to kept budgets', () => {
  test('removes the old automatic sweep, keeps manual contributions, and re-sweeps from the start', () => {
    const s = loadState(legacySave());
    expect(s.savings.map((e) => e.id).sort()).toEqual(['s-manual', 's-trip']);
    expect(s.goals.find((g) => g.id === 'sav')!.saved).toBe(20000);
    expect(s.goals.find((g) => g.id === 'trip')!.saved).toBe(30000);
    expect(s.sweptThrough).toBe(JUN - 1); // so month-end runs again under the new rule
  });

  test('does nothing when the save is already migrated', () => {
    const s = loadState({ ...legacySave(), keptVersion: 1 });
    expect(s.savings).toHaveLength(3);
    expect(s.sweptThrough).toBe(JUL);
  });

  test('leaves an ambiguous month alone rather than guess', () => {
    const raw = legacySave();
    // two entries into the sweep goal in June — can't tell which was automatic
    raw.savings.push({ id: 's-other', goalId: 'sav', amount: 1000, month: JUN });
    const s = loadState(raw);
    expect(s.savings.map((e) => e.id)).toContain('s-sweep');
  });

  test('gives old categories a budget history starting at the first data month', () => {
    const s = loadState(legacySave());
    expect(s.categories[0].budgetHistory).toEqual([{ month: JUN, budget: 15000 }]);
  });
});
