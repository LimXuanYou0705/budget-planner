// "Most recently used first" ordering for categories. Derived from the
// transaction list rather than stored: addTransaction prepends, so the first
// time a category id appears in state.transactions is the last time it was
// picked. Categories never used yet keep their creation order, after the rest.

import type { Category, Txn } from '../../store';

function categoriesByRecency(categories: Category[], transactions: Txn[]): Category[] {
  const rank = new Map<string, number>();
  for (let i = 0; i < transactions.length; i++) {
    const id = transactions[i].categoryId;
    if (id && !rank.has(id)) rank.set(id, i);
  }
  return categories
    .map((c, created) => ({ c, key: rank.has(c.id) ? rank.get(c.id)! : transactions.length + created }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.c);
}

// The category a new expense should default to: the last one used, else the
// first one created, else nothing.
function mostRecentCategoryId(categories: Category[], transactions: Txn[]): string | null {
  return categoriesByRecency(categories, transactions)[0]?.id ?? null;
}

export { categoriesByRecency, mostRecentCategoryId };
