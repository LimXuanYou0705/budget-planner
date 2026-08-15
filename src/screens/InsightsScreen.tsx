import React, { useState, useMemo } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, SHORT, MONTHS, tick } from '../lib/format';
import { useStore, savingsForMonth, standingIncomeFor, goalByTxn } from '../../store';
import type { Txn } from '../../store';
import { Card, EmptyState, TxnRow, Text, PressableScale } from '../components/primitives';
import { TrendsChart } from '../components/charts';
import { MonthBar, DateField, SheetShell } from '../components/inputs';
import { TypeFilter, matchesType } from '../components/TxnFilters';
import type { TxnFilter } from '../components/TxnFilters';
import DonutChart from '../../DonutChart';

// Reporting periods. `month` keeps the existing month-by-month browsing (and is
// the only one that shows the month bar); `custom` lets you pick exact days.
// Everything resolves to a timestamp span so day-level and month-level periods
// are filtered by the same comparison.
type RangeKey = 'month' | 'last3' | 'last6' | 'last12' | 'ytd' | 'lastyear' | 'all' | 'custom';
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'month', label: 'Month' },
  { key: 'last3', label: 'Last 3 mo' },
  { key: 'last6', label: 'Last 6 mo' },
  { key: 'last12', label: 'Last 12 mo' },
  { key: 'ytd', label: 'This year' },
  { key: 'lastyear', label: 'Last year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom…' },
];

const startOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const endOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(); };
const monthStart = (k: number) => new Date(Math.floor(k / 12), ((k % 12) + 12) % 12, 1).getTime();
const monthEnd = (k: number) => new Date(Math.floor(k / 12), ((k % 12) + 12) % 12 + 1, 0, 23, 59, 59, 999).getTime();

// Inclusive timestamp bounds for a period.
function boundsFor(key: RangeKey, month: number, earliest: number, cFrom: number, cTo: number): { fromTs: number; toTs: number } {
  const cur = monthKey(Date.now());
  const year = Math.floor(cur / 12);
  const months = (a: number, b: number) => ({ fromTs: monthStart(a), toTs: monthEnd(b) });
  switch (key) {
    case 'month': return months(month, month);
    case 'last3': return months(cur - 2, cur);
    case 'last6': return months(cur - 5, cur);
    case 'last12': return months(cur - 11, cur);
    case 'ytd': return months(year * 12, cur);
    case 'lastyear': return months((year - 1) * 12, (year - 1) * 12 + 11);
    case 'all': return months(Math.min(earliest, cur), cur);
    // tolerate the two pickers being set "backwards" rather than showing nothing
    case 'custom': return { fromTs: startOfDay(Math.min(cFrom, cTo)), toTs: endOfDay(Math.max(cFrom, cTo)) };
  }
}

const mLabel = (k: number) => `${SHORT[((k % 12) + 12) % 12]} ${Math.floor(k / 12)}`;
const dLabel = (ts: number) => { const d = new Date(ts); return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`; };
function rangeLabel(key: RangeKey, fromTs: number, toTs: number) {
  if (key === 'custom') {
    return startOfDay(fromTs) === startOfDay(toTs) ? dLabel(fromTs) : `${dLabel(fromTs)} – ${dLabel(toTs)}`;
  }
  const a = monthKey(fromTs);
  const b = monthKey(toTs);
  return a === b ? `${MONTHS[((a % 12) + 12) % 12]} ${Math.floor(a / 12)}` : `${mLabel(a)} – ${mLabel(b)}`;
}

// Four ways of looking at the same months. Net leads because it is the question
// people actually have — did this month gain or lose ground — and the other
// three are its parts.
const SERIES = [
  { key: 'net', label: 'Net', icon: 'scale-balance' },
  { key: 'expense', label: 'Expenses', icon: 'arrow-up-circle-outline' },
  { key: 'income', label: 'Income', icon: 'arrow-down-circle-outline' },
  { key: 'savings', label: 'Savings', icon: 'piggy-bank-outline' },
] as const;
type SeriesKey = (typeof SERIES)[number]['key'];

// `allowed` is the set of account ids in scope, or null for no filter. `months`
// is the list of monthKeys to plot. Savings are deliberately left unfiltered by
// account: a contribution is an allocation, not money moving through an account.
function TrendsCard({ month, setMonth, allowed, months }: any) {
  const { state } = useStore();
  const [view, setView] = useState<SeriesKey>('net');

  // All four series in one pass, so Net is guaranteed to be exactly the other
  // three combined rather than a separately-derived figure that can disagree.
  const series = useMemo(() => {
    const byMonth = new Map<number, { expense: number; income: number }>();
    for (const k of months as number[]) byMonth.set(k, { expense: 0, income: 0 });
    for (const t of state.transactions) {
      const k = monthKey(t.date);
      const row = byMonth.get(k);
      if (!row) continue;
      // transfers and saves move your own money — neither is spending or earning
      if (t.type !== 'expense' && t.type !== 'income') continue;
      if (allowed && !(t.accountId && allowed.has(t.accountId))) continue;
      if (t.type === 'expense') row.expense += t.amount;
      else row.income += t.amount;
    }
    const out: Record<SeriesKey, { key: number; label: string; total: number }[]> = { net: [], expense: [], income: [], savings: [] };
    for (const k of months as number[]) {
      const row = byMonth.get(k) as { expense: number; income: number };
      // The standing monthly figure belongs to no account, so it drops out the
      // moment you filter by one — the same rule untagged spending follows.
      const income = row.income + (allowed ? 0 : standingIncomeFor(state, k));
      const savings = savingsForMonth(state, k);
      const label = SHORT[((k % 12) + 12) % 12];
      out.net.push({ key: k, label, total: income - row.expense - savings });
      out.expense.push({ key: k, label, total: row.expense });
      out.income.push({ key: k, label, total: income });
      out.savings.push({ key: k, label, total: savings });
    }
    return out;
  }, [state.transactions, state.savings, state.incomeHistory, state.salaryPosted, allowed, months]);

  const data = series[view];
  const total = data.reduce((a, d) => a + d.total, 0);
  const here = data.find((d) => d.key === month)?.total ?? 0;
  // Net is the only one that can go either way, so it is the only one whose
  // colour carries information.
  const colorFor = (v: number) =>
    view === 'net' ? (v < 0 ? C.danger : C.positive)
    : view === 'expense' ? C.danger
    : view === 'income' ? C.positive
    : C.primary;
  const label = SERIES.find((x) => x.key === view)?.label ?? '';

  return (
    <Card style={{ marginTop: 16 }}>
      {/* Icon tiles rather than four text segments: "Expenses" alone would eat a
          whole segment at phone width. Same control as the Add screen. */}
      <View style={styles.seg}>
        {SERIES.map((sv) => {
          const on = view === sv.key;
          return (
            <Pressable key={sv.key} style={styles.segItem} onPress={() => { tick(); setView(sv.key); }}>
              <View style={[styles.typeTile, on && { backgroundColor: C.primary }]}>
                <MaterialCommunityIcons name={sv.icon as any} size={16} color={on ? '#fff' : C.muted} />
                <Text style={[styles.typeTileT, { color: on ? '#fff' : C.muted }]} numberOfLines={1}>{sv.label}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>
            {label} · {months.length} month{months.length === 1 ? '' : 's'}
          </Text>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colorFor(here) }}>
            {here < 0 ? '−' : view === 'expense' ? '' : '+'}RM{money(Math.abs(here))} this month
          </Text>
        </View>
        <Text style={{ fontSize: 22, fontWeight: '800', color: total < 0 ? C.danger : C.ink, marginTop: 3, letterSpacing: -0.5 }}>
          {total < 0 ? '−' : ''}RM{money(Math.abs(total))}{' '}
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>over the period</Text>
        </Text>
        <TrendsChart data={data} selected={month} onSelect={setMonth} colorFor={colorFor} />
      </View>
    </Card>
  );
}

function InsightsScreen({ month, setMonth, openTransactions }: any) {
  const { state } = useStore();
  // txnId -> the goal it belongs to, so a 'save' or a fund payment can say
  // which one on its row. Built once for the list, not per row.
  const goalOf = useMemo(() => goalByTxn(state), [state.savings, state.goals]);
  const [donutSel, setDonutSel] = useState<number | null>(null);
  const [range, setRange] = useState<RangeKey>('month');
  // custom period, day-precise. Defaults to this month so picking "Custom"
  // starts somewhere sensible rather than empty.
  const [customFrom, setCustomFrom] = useState<number>(() => monthStart(monthKey(Date.now())));
  const [customTo, setCustomTo] = useState<number>(() => Date.now());
  // Filter spending by where it was paid from — holds an AssetCategory id
  // ("savings type"); null shows everything.
  const [acctCat, setAcctCat] = useState<string | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  // Narrows the transactions card only — NOT the stat, the trend or the donut,
  // which are spending breakdowns by construction. Applying it to those would
  // empty the chart the moment you picked Income, which reads as broken rather
  // than as a filter.
  const [listFilter, setListFilter] = useState<TxnFilter>('all');

  const earliest = useMemo(() => {
    if (state.transactions.length === 0) return monthKey(Date.now());
    return Math.min(...state.transactions.map((t) => monthKey(t.date)));
  }, [state.transactions]);
  const { fromTs, toTs } = boundsFor(range, month, earliest, customFrom, customTo);
  const months = useMemo(() => {
    const a = monthKey(fromTs);
    const b = monthKey(toTs);
    const arr: number[] = [];
    // cap the plotted bars so a long range stays readable
    for (let k = Math.max(a, b - 11); k <= b; k++) arr.push(k);
    return arr;
  }, [fromTs, toTs]);

  const allowed = useMemo(() => {
    if (!acctCat) return null;
    return new Set(state.assetAccounts.filter((a) => a.categoryId === acctCat).map((a) => a.id));
  }, [acctCat, state.assetAccounts]);
  const acctCatName = acctCat ? state.assetCategories.find((c) => c.id === acctCat)?.name ?? null : null;

  const { mTxns, spent, byCat } = useMemo(() => {
    const inScope = (t: Txn) => {
      if (t.date < fromTs || t.date > toTs) return false;
      return allowed === null || (!!t.accountId && allowed.has(t.accountId));
    };
    const mTxns = state.transactions.filter(inScope);
    let spent = 0;
    let uncat = 0;
    const byId = new Map<string, number>();
    for (const t of mTxns) {
      if (t.type !== 'expense') continue;
      spent += t.amount;
      if (t.categoryId) byId.set(t.categoryId, (byId.get(t.categoryId) ?? 0) + t.amount);
      else uncat += t.amount;
    }
    const byCat = state.categories
      .map((c) => ({ id: c.id as string | null, name: c.name, color: c.color, amt: byId.get(c.id) ?? 0 }))
      .filter((x) => x.amt > 0);
    if (uncat > 0) byCat.push({ id: null, name: 'Uncategorized', color: C.muted, amt: uncat });
    byCat.sort((a, b) => b.amt - a.amt);
    return { mTxns, spent, byCat };
  }, [state.transactions, state.categories, fromTs, toTs, allowed]);

  // Every category is its own slice, so a selection always maps to exactly one.
  const selCat = donutSel != null ? byCat[donutSel] ?? null : null;

  // the list under the chart: expenses only when a slice is focused
  const listed = useMemo(() => {
    const base = selCat
      ? mTxns.filter((t) => t.type === 'expense' && t.categoryId === selCat.id)
      : mTxns.filter((t) => matchesType(t, listFilter));
    return [...base].sort((a, b) => b.date - a.date).slice(0, 40);
  }, [mTxns, selCat, listFilter]);

  // A slice and a type chip are two ways of narrowing the same list, and they
  // fight: "Groceries" plus "Income" is always empty. Picking one clears the other.
  const pickSlice = (i: number | null) => { tick(); setListFilter('all'); setDonutSel((prev) => (prev === i ? null : i)); };
  const changeListFilter = (f: TxnFilter) => { setListFilter(f); setDonutSel(null); };
  const changeRange = (k: RangeKey) => { tick(); setRange(k); setDonutSel(null); };
  const changeAcct = (id: string | null) => { tick(); setAcctCat(id); setDonutSel(null); };

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>Insights</Text>

      {/* Eight periods is too many for a chip row — half of them ended up off
          the edge. A single control that names the current one, with the dates
          it resolves to beside it, says more in less space. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2, marginBottom: 10 }}>
        {/* Dates on the left, the control on the right — the thumb reaches the
            right-hand side, and the reading order runs value then change. */}
        <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }} numberOfLines={1}>
          {rangeLabel(range, fromTs, toTs)}
        </Text>
        <Pressable onPress={() => { tick(); setRangeOpen(true); }} style={[styles.pickerPill, { borderColor: tint(C.primary, '55') }]}>
          <Ionicons name="calendar-outline" size={16} color={C.primary} />
          <Text style={styles.chipT}>{RANGES.find((r) => r.key === range)?.label ?? 'Period'}</Text>
          <Ionicons name="chevron-down" size={12} color={C.faint} />
        </Pressable>
      </View>

      <SheetShell visible={rangeOpen} onClose={() => setRangeOpen(false)}>
        <Text style={styles.sheetTitle}>Reporting period</Text>
        <Text style={styles.sheetSub}>Everything on this page covers the period you pick.</Text>
        <View style={{ marginTop: 14 }}>
          {RANGES.map((r) => {
            const on = range === r.key;
            // each option carries the dates it resolves to, so the choice can be
            // made without picking one to find out
            const b = boundsFor(r.key, month, earliest, customFrom, customTo);
            return (
              <Pressable
                key={r.key}
                onPress={() => { setRangeOpen(false); changeRange(r.key); }}
                style={[styles.histRow, { marginBottom: 8 }, on && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}
              >
                <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                  <Ionicons name={r.key === 'custom' ? 'options-outline' : 'calendar-outline'} size={18} color={C.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histMonth}>{r.label}</Text>
                  <Text style={styles.histSub} numberOfLines={1}>
                    {r.key === 'custom' ? 'Pick your own start and end dates' : rangeLabel(r.key, b.fromTs, b.toTs)}
                  </Text>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={20} color={C.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </SheetShell>

      {range === 'month' ? (
        <MonthBar month={month} setMonth={setMonth} />
      ) : range === 'custom' ? (
        <View style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 6 }]}>From</Text>
              <DateField value={customFrom} onChange={(v) => { setCustomFrom(v); setDonutSel(null); }} compact />
            </View>
            <Ionicons name="arrow-forward" size={16} color={C.faint} style={{ marginTop: 20 }} />
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 6 }]}>To</Text>
              <DateField value={customTo} onChange={(v) => { setCustomTo(v); setDonutSel(null); }} compact />
            </View>
          </View>
        </View>
      ) : null}

      {state.assetCategories.length > 0 ? (
        <View style={{ marginBottom: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6, alignItems: 'center' }}>
            <Pressable onPress={() => changeAcct(null)} style={[styles.filterChip, !acctCat && styles.filterChipOn]}>
              <Text style={[styles.filterChipT, !acctCat && { color: C.primary }]}>All accounts</Text>
            </Pressable>
            {state.assetCategories.map((c) => (
              <Pressable key={c.id} onPress={() => changeAcct(c.id)} style={[styles.filterChip, acctCat === c.id && styles.filterChipOn]}>
                <Text style={[styles.filterChipT, acctCat === c.id && { color: C.primary }]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {mTxns.length === 0 ? (
        <Card style={{ paddingVertical: 8, marginTop: 6 }}>
          <EmptyState
            icon="bar-chart-outline"
            title="Nothing in this view"
            sub={acctCat ? 'No spending from these accounts in this period. Try another period, or All accounts.' : 'Log a few transactions and your breakdown will appear here.'}
          />
        </Card>
      ) : (
        <>
          <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
            <Text style={styles.statLabel}>Spent · {rangeLabel(range, fromTs, toTs)}{acctCatName ? ` · ${acctCatName}` : ''}</Text>
            <Text style={styles.statBig}>RM {money(spent)}</Text>
            <Text style={styles.statSub}>across {mTxns.length} transaction{mTxns.length === 1 ? '' : 's'}</Text>
          </LinearGradient>

          <TrendsCard month={month} setMonth={setMonth} allowed={allowed} months={months} />

          {byCat.length ? (
            <Card style={{ marginTop: 16 }}>
              <Text style={styles.cardTitle}>Where your money went</Text>
              <View style={{ marginTop: 8 }}>
                <DonutChart
                  data={byCat.map((b) => ({ key: b.name, label: b.name, color: b.color, amount: b.amt }))}
                  size={210}
                  format={(n) => `RM${money(n)}`}
                  centerLabel="Spent"
                  inkColor={C.ink}
                  mutedColor={C.muted}
                  selected={donutSel}
                  onSelect={pickSlice}
                />
                <Text style={{ fontSize: 11.5, color: C.muted, fontWeight: '600', textAlign: 'center', marginTop: 2 }}>
                  Tap a slice or a category to filter the list below
                </Text>
                <View style={{ marginTop: 14 }}>
                  {byCat.map((b, i) => {
                    const on = donutSel === i;
                    return (
                      <Pressable
                        key={b.name}
                        onPress={() => pickSlice(i)}
                        style={[styles.legendRow, on && { backgroundColor: C.primarySoft, borderRadius: 10, paddingHorizontal: 6, marginHorizontal: -6 }]}
                      >
                        <View style={[styles.legendDot, { backgroundColor: b.color }]} />
                        <Text style={[styles.legendName, on && { color: C.primary, fontWeight: '800' }]} numberOfLines={1}>{b.name}</Text>
                        <Text style={styles.legendAmt}>RM{money(b.amt)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </Card>
          ) : null}

          <Card style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <Text style={[styles.cardTitle, { flex: 1, marginBottom: 0 }]}>
                {selCat ? selCat.name : 'Transactions'}
              </Text>
              {selCat ? (
                <Pressable onPress={() => pickSlice(donutSel)} hitSlop={8}>
                  <Text style={{ color: C.primary, fontWeight: '700', fontSize: 12.5 }}>Clear ✕</Text>
                </Pressable>
              ) : null}
            </View>

            {/* pad={0} — the card already provides its own padding */}
            {selCat ? null : <TypeFilter value={listFilter} onChange={changeListFilter} pool={mTxns} pad={0} />}

            {listed.length === 0 ? (
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, paddingVertical: 10 }}>
                No records of this kind in this period.
              </Text>
            ) : null}
            {listed.map((t) => (
              <PressableScale key={t.id} onPress={openTransactions} style={{ paddingVertical: 1 }}>
                <TxnRow t={t} categories={state.categories} accounts={state.assetAccounts} goalOf={goalOf} />
              </PressableScale>
            ))}

            <PressableScale onPress={openTransactions} style={[styles.row, shadow.sm, { marginTop: 10, marginBottom: 0, justifyContent: 'center' }]}>
              <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>All transactions →</Text>
            </PressableScale>
          </Card>
        </>
      )}
    </ScrollView>
  );
}

export { InsightsScreen };
