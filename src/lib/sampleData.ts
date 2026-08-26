// Sample data for trying the app out. Dev-only: Profile shows a "Load sample
// data" row when __DEV__ is true. Produces a raw backup object (version 2) that
// goes through the normal importState → loadState path, so it also exercises the
// migration code.
//
// Deterministic: the same `now` always yields the same data, which makes visual
// checks repeatable. Money is in sen.

import { PALETTE } from '../../theme';

const RM = (ringgit: number) => Math.round(ringgit * 100);
const mk = (ts: number) => { const d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); };

// tiny seeded generator so the "random" spread is stable between loads
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
}

type SampleCategory = {
  id: string; name: string; icon: string; color: string; budget: number;
  // typical spend per month as [min, max] RM and how many purchases; null = never spent
  spend: { perMonth: [number, number]; count: [number, number]; notes: string[] } | null;
  // months (offset from the first month) where nothing is spent — e.g. Shopping in Jun & Jul
  skipMonths?: number[];
};

function buildSampleState(now = Date.now()) {
  const rand = rng(20260826);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

  const cur = mk(now);
  const first = cur - 4; // five months: four finished + the current one
  const months = Array.from({ length: 5 }, (_, i) => first + i);

  const categories: SampleCategory[] = [
    { id: 'c-rent', name: 'Rent', icon: 'home-city', color: PALETTE[0], budget: RM(1200), spend: null },
    { id: 'c-groc', name: 'Groceries', icon: 'cart', color: PALETTE[1], budget: RM(600), spend: { perMonth: [480, 640], count: [6, 9], notes: ['Jaya Grocer', 'Lotus', '99 Speedmart', 'Village Grocer', 'Wet market', ''] } },
    { id: 'c-eat', name: 'Eating out', icon: 'silverware-fork-knife', color: PALETTE[2], budget: RM(400), spend: { perMonth: [300, 470], count: [8, 12], notes: ['Nasi lemak', 'Mamak', 'Lunch with team', 'Sushi', 'Dim sum', 'Banana leaf', ''] } },
    { id: 'c-trans', name: 'Transport', icon: 'car', color: PALETTE[6], budget: RM(300), spend: { perMonth: [220, 330], count: [4, 6], notes: ['Petrol', 'Touch n Go', 'Grab', 'Parking', 'Toll'] } },
    { id: 'c-shop', name: 'Shopping', icon: 'shopping', color: PALETTE[3], budget: RM(150), spend: { perMonth: [90, 150], count: [1, 2], notes: ['Shopee', 'Uniqlo', 'Mr DIY'] }, skipMonths: [2, 3] },
    { id: 'c-bills', name: 'Bills & utilities', icon: 'lightbulb', color: PALETTE[7], budget: RM(250), spend: { perMonth: [200, 250], count: [3, 3], notes: ['TNB', 'Unifi', 'Water bill'] } },
    { id: 'c-fun', name: 'Entertainment', icon: 'movie-open', color: PALETTE[4], budget: RM(120), spend: { perMonth: [40, 130], count: [1, 3], notes: ['Cinema', 'Bowling', 'Concert ticket', 'Board game night'] } },
    // a few from the wider palette so the sample shows off the extra hues
    { id: 'c-health', name: 'Health', icon: 'medical-bag', color: '#14B8A6', budget: RM(100), spend: { perMonth: [0, 120], count: [0, 2], notes: ['Pharmacy', 'Dental check', 'Clinic'] } },
    { id: 'c-coffee', name: 'Coffee', icon: 'coffee', color: '#A16207', budget: RM(80), spend: { perMonth: [60, 95], count: [5, 9], notes: ['ZUS', 'Kopi', 'Starbucks', ''] } },
    { id: 'c-subs', name: 'Subscriptions & streaming services for the whole family', icon: 'netflix', color: '#8B5CF6', budget: RM(60), spend: { perMonth: [55, 55], count: [2, 2], notes: ['Netflix', 'Spotify'] } },
    { id: 'c-none', name: 'Gifts', icon: 'gift', color: '#EC4899', budget: 0, spend: { perMonth: [0, 80], count: [0, 1], notes: ['Birthday present', 'Wedding ang pow'] } },
  ];

  const transactions: any[] = [];
  let txnSeq = 0;
  const addTxn = (type: 'expense' | 'income', amount: number, categoryId: string | null, note: string, date: number) =>
    transactions.push({ id: `t-${String(++txnSeq).padStart(4, '0')}`, amount, categoryId, type, note, date });

  const dayTs = (month: number, day: number, hour = 12) => new Date(Math.floor(month / 12), month % 12, day, hour, Math.floor(rand() * 60)).getTime();
  const daysIn = (month: number) => new Date(Math.floor(month / 12), (month % 12) + 1, 0).getDate();

  months.forEach((month, idx) => {
    const isCurrent = month === cur;
    const lastDay = isCurrent ? new Date(now).getDate() : daysIn(month);

    // rent posts on the 1st, from the recurring rule
    addTxn('expense', RM(1200), 'c-rent', 'Rent', dayTs(month, 1, 9));

    for (const c of categories) {
      if (!c.spend || c.skipMonths?.includes(idx)) continue;
      const scale = isCurrent ? lastDay / daysIn(month) : 1;
      const target = between(c.spend.perMonth[0], c.spend.perMonth[1]) * scale;
      const count = Math.round(between(c.spend.count[0], c.spend.count[1]) * scale);
      if (count === 0 || target <= 0) continue;
      // split the month's total into `count` uneven purchases
      const weights = Array.from({ length: count }, () => 0.5 + rand());
      const wSum = weights.reduce((a, w) => a + w, 0);
      weights.forEach((w) => {
        const amt = Math.max(RM(2), Math.round(RM(target) * (w / wSum)));
        addTxn('expense', amt, c.id, pick(c.spend!.notes), dayTs(month, 1 + Math.floor(rand() * lastDay), 8 + Math.floor(rand() * 13)));
      });
    }

    // the odd bit of extra income
    if (idx === 1) addTxn('income', RM(350), null, 'Freelance design job', dayTs(month, 18));
    if (idx === 3) addTxn('income', RM(120), null, 'Sold old phone', dayTs(month, 9));
  });
  // newest first, matching how the app stores them
  transactions.sort((a, b) => b.date - a.date);

  const goals = [
    { id: 'g-emerg', name: 'Emergency fund', icon: 'shield-check', color: PALETTE[1], target: RM(15000), monthlyTarget: RM(500), saved: 0, kind: 'savings' },
    { id: 'g-trip', name: 'Japan trip', icon: 'airplane-takeoff', color: PALETTE[4], target: RM(6000), monthlyTarget: RM(300), saved: 0, kind: 'savings' },
    { id: 'g-roadtax', name: 'Road tax & insurance', icon: 'car-wrench', color: PALETTE[2], target: RM(1800), monthlyTarget: RM(150), saved: 0, kind: 'sinking' },
  ];
  const savings: any[] = [];
  let savSeq = 0;
  const contribute = (goalId: string, amount: number, month: number) => {
    savings.push({ id: `s-${++savSeq}`, goalId, amount, month });
    goals.find((g) => g.id === goalId)!.saved += amount;
  };
  months.forEach((month, idx) => {
    if (month === cur) { contribute('g-emerg', RM(500), month); return; }
    contribute('g-emerg', RM(500), month);
    contribute('g-trip', RM(idx === 2 ? 450 : 300), month);
    contribute('g-roadtax', RM(150), month);
  });

  return {
    version: 2,
    incomeHistory: [
      { month: first, income: RM(4350), grossSalary: RM(5000) },
      { month: first + 3, income: RM(4780), grossSalary: RM(5500) }, // a raise two months ago
    ],
    categories: categories.map(({ spend: _s, skipMonths: _k, ...c }) => ({
      ...c,
      // Groceries budget was raised from 550 → 600 three months in, to show budget history
      budgetHistory: c.id === 'c-groc'
        ? [{ month: first, budget: RM(550) }, { month: first + 2, budget: RM(600) }]
        : [{ month: first, budget: c.budget }],
    })),
    transactions,
    goals,
    savings,
    recurring: [
      { id: 'r-rent', name: 'Rent', amount: RM(1200), type: 'expense', categoryId: 'c-rent', dayOfMonth: 1, lastPostedMonth: cur },
      { id: 'r-unifi', name: 'Unifi', amount: RM(129), type: 'expense', categoryId: 'c-bills', dayOfMonth: 15, lastPostedMonth: cur },
    ],
    sweepEnabled: true,
    sweepGoalId: 'g-emerg',
    // nothing swept yet: on load the app runs month-end for every finished month
    // under the current rule, so the sample shows kept balances AND sweeps
    sweptThrough: first - 1,
    keptVersion: 1,
  };
}

export { buildSampleState };
