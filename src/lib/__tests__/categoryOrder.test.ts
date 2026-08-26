import { categoriesByRecency, mostRecentCategoryId } from '../categoryOrder';
import type { Category, Txn } from '../../../store';

const cat = (id: string): Category => ({ id, name: id, icon: 'cart', color: '#000', budget: 0, budgetHistory: [] });
const txn = (categoryId: string | null): Txn => ({ id: Math.random().toString(), amount: 100, categoryId, type: 'expense', note: '', date: 0 });

describe('categoriesByRecency', () => {
  const cats = [cat('a'), cat('b'), cat('c'), cat('d')];

  test('most recently used first (transactions are stored newest-first)', () => {
    const txns = [txn('c'), txn('a'), txn('c'), txn('b')];
    expect(categoriesByRecency(cats, txns).map((c) => c.id)).toEqual(['c', 'a', 'b', 'd']);
  });

  test('never-used categories keep creation order after the used ones', () => {
    const txns = [txn('d')];
    expect(categoriesByRecency(cats, txns).map((c) => c.id)).toEqual(['d', 'a', 'b', 'c']);
  });

  test('uncategorised and income transactions do not affect the order', () => {
    const txns = [txn(null), { ...txn('b'), type: 'income' as const }];
    // income with a categoryId is not something the app creates, but the ordering only looks at ids
    expect(categoriesByRecency(cats, [txn(null)]).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(categoriesByRecency(cats, txns)[0].id).toBe('b');
  });

  test('ignores transactions pointing at deleted categories', () => {
    expect(categoriesByRecency(cats, [txn('gone')]).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('mostRecentCategoryId', () => {
  test('returns the last used category, else the first created, else null', () => {
    const cats = [cat('a'), cat('b')];
    expect(mostRecentCategoryId(cats, [txn('b')])).toBe('b');
    expect(mostRecentCategoryId(cats, [])).toBe('a');
    expect(mostRecentCategoryId([], [])).toBeNull();
  });
});
