import React, { useState, useMemo, useEffect } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, monthStartTs, monthEndTs, SHORT, tick } from '../lib/format';
import { useStore, savingsForMonth, manualSavingsForMonth, goalsTotal } from '../../store';
import type { Txn } from '../../store';
import { keptSeries, keptTotalBefore, keptBefore } from '../lib/kept';
import { SavingsDetailSheet } from '../sheets/SavingsDetailSheet';
import { Card, EmptyState, TxnRow, Text } from '../components/primitives';
import { TrendsChart } from '../components/charts';
import { MonthBar } from '../components/inputs';
import { FilterBar, FilterButton } from '../components/FilterBar';
import { CategoryFilterSheet, categoryFilterLabel } from '../components/CategoryFilterSheet';
import type { CategoryFilter } from '../components/CategoryFilterSheet';
import { DateRangeSheet, dateRangeLabel, inDateRange } from '../components/DateRangeSheet';
import type { DateRange } from '../components/DateRangeSheet';
import DonutChart from '../../DonutChart';

// Total saved = goals + what categories kept, same figure as Home and Budget.
function useTotalSaved() {
  const { state } = useStore();
  return useMemo(() => {
    const cur = monthKey(Date.now());
    const inGoals = goalsTotal(state);
    const kept = keptTotalBefore(keptSeries(state, cur - 1), cur);
    return { inGoals, kept, total: inGoals + kept };
  }, [state.goals, state.categories, state.transactions, state.incomeHistory]);
}

// Savings counterpart of the "Spent this month" banner: what you saved in the
// selected month (your contributions + month-end sweep), over the total.
function SavingsBanner({ month }: { month: number }) {
  const { state } = useStore();
  const { total } = useTotalSaved();
  const thisMonth = savingsForMonth(state, month);
  const own = manualSavingsForMonth(state, month);
  const swept = thisMonth - own;
  return (
    <LinearGradient colors={G.positive} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
      <Text style={styles.statLabel}>Saved this month</Text>
      <Text style={styles.statBig}>RM {money(thisMonth)}</Text>
      <Text style={styles.statSub}>
        {swept > 0 ? `RM${money(own)} added by you · RM${money(swept)} at month-end · ` : ''}RM{money(total)} saved in total
      </Text>
    </LinearGradient>
  );
}

// One-line split under a savings total, with a link to the full breakdown sheet.
function SavingsSplit({ inGoals, kept, onDetails }: { inGoals: number; kept: number; onDetails: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, gap: 10 }}>
      <Text style={{ fontSize: 12, fontWeight: '600', color: C.muted, flexShrink: 1 }} numberOfLines={1}>
        RM{money(inGoals)} in goals{kept > 0 ? ` · RM${money(kept)} kept in categories` : ''}
      </Text>
      <Pressable onPress={() => { tick(); onDetails(); }} hitSlop={8}>
        <Text style={{ color: C.primary, fontWeight: '700', fontSize: 12.5 }}>Details ›</Text>
      </Pressable>
    </View>
  );
}

// Where your savings sit, as a donut: one slice per goal plus one per category
// holding kept budget — the same picture the spending donut gives for expenses.
const DONUT_LEGEND_MAX = 6;

function SavingsDonut({ onDetails }: { onDetails: () => void }) {
  const { state } = useStore();
  const slices = useMemo(() => {
    const cur = monthKey(Date.now());
    const series = keptSeries(state, cur - 1);
    const out = state.goals
      .filter((g) => g.saved > 0)
      .map((g) => ({ key: `g-${g.id}`, label: g.name, color: g.color, amount: g.saved, sub: g.kind === 'sinking' ? 'sinking fund' : 'goal' }));
    for (const c of state.categories) {
      const kept = keptBefore(series, c.id, cur);
      if (kept > 0) out.push({ key: `c-${c.id}`, label: c.name, color: c.color, amount: kept, sub: 'kept budget' });
    }
    return out.sort((a, b) => b.amount - a.amount);
  }, [state.goals, state.categories, state.transactions, state.incomeHistory]);
  if (slices.length === 0) return null;
  return (
    // same size, spacing and legend as the spending donut ("Where your money went")
    <View style={{ marginTop: 16 }}>
      <Text style={styles.cardTitle}>Where your savings sit</Text>
      <View style={{ marginTop: 8 }}>
        <DonutChart data={slices} size={210} format={(n) => `RM${money(n)}`} centerLabel="Saved" inkColor={C.ink} mutedColor={C.muted} />
        <Text style={{ fontSize: 11.5, color: C.muted, fontWeight: '600', textAlign: 'center', marginTop: 2 }}>Tap a slice to see its share</Text>
        <View style={{ marginTop: 14 }}>
          {slices.slice(0, DONUT_LEGEND_MAX).map((s) => (
            <View key={s.key} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: s.color }]} />
              <Text style={styles.legendName} numberOfLines={1}>{s.label} <Text style={{ color: C.muted, fontWeight: '600' }}>· {s.sub}</Text></Text>
              <Text style={styles.legendAmt}>RM{money(s.amount)}</Text>
            </View>
          ))}
          {slices.length > DONUT_LEGEND_MAX ? (
            <Pressable onPress={() => { tick(); onDetails(); }} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
              <Text style={{ fontSize: 12.5, color: C.primary, fontWeight: '700' }}>+{slices.length - DONUT_LEGEND_MAX} more · see all ›</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

type InsightsView = 'spending' | 'savings';

// The Spending / Savings toggle lives here but switches the whole page: the
// parent hides its spending-only cards while Savings is selected.
function TrendsCard({ month, setMonth, view, setView, children }: { month: number; setMonth: (m: number) => void; view: InsightsView; setView: (v: InsightsView) => void; children?: React.ReactNode }) {
  const { state } = useStore();
  const cur = monthKey(Date.now());

  const spendTrend = useMemo(() => {
    const arr: { key: number; label: string; total: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const k = cur - i;
      let total = 0;
      for (const t of state.transactions) if (t.type === 'expense' && monthKey(t.date) === k) total += t.amount;
      arr.push({ key: k, label: SHORT[k % 12], total });
    }
    return arr;
  }, [state.transactions]);

  const saveTrend = useMemo(() => {
    const arr: { key: number; label: string; total: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const k = cur - i;
      arr.push({ key: k, label: SHORT[k % 12], total: savingsForMonth(state, k) });
    }
    return arr;
  }, [state.savings]);

  const { inGoals, kept, total: savedTotal } = useTotalSaved();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const saveThisMonth = savingsForMonth(state, month);
  const isSpend = view === 'spending';

  return (
    <Card style={{ marginTop: 16 }}>
      <View style={styles.seg}>
        {(['spending', 'savings'] as const).map((v) => (
          <Pressable key={v} style={styles.segItem} onPress={() => { tick(); setView(v); }}>
            {view === v ? (
              <LinearGradient colors={v === 'savings' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{v === 'spending' ? 'Spending' : 'Savings'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}>
                <Text style={styles.segIdleT}>{v === 'spending' ? 'Spending' : 'Savings'}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {isSpend ? (
        <View style={{ marginTop: 14 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>Spending · last 6 months</Text>
          <TrendsChart data={spendTrend} selected={month} onSelect={setMonth} />
        </View>
      ) : (
        <View style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>Savings · last 6 months</Text>
            <Text style={{ fontSize: 13, fontWeight: '800', color: C.positive }}>+RM{money(saveThisMonth)} this month</Text>
          </View>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.ink, marginTop: 3, letterSpacing: -0.5 }}>
            RM{money(savedTotal)} <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>saved in total</Text>
          </Text>
          <SavingsSplit inGoals={inGoals} kept={kept} onDetails={() => setDetailsOpen(true)} />
          <View style={{ marginTop: 6 }}>
            <TrendsChart data={saveTrend} selected={month} onSelect={setMonth} />
          </View>
          <SavingsDonut onDetails={() => setDetailsOpen(true)} />
          <SavingsDetailSheet visible={detailsOpen} month={month} onClose={() => setDetailsOpen(false)} />
        </View>
      )}
      {/* the parent's spending donut, so trend and breakdown read as one card like Savings */}
      {children}
    </Card>
  );
}

function InsightsScreen({ month, setMonth }: any) {
  const { state } = useStore();
  // collapsed day groups in the Transactions list (keyed by day)
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleDay = (key: string) => { tick(); setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; }); };
  const ym = month;
  // Transactions-list filters: one category (or uncategorized) and a day range
  // inside the month. The donut, its legend and the Category button all drive
  // the same `catFilter`. Both filters reset when you move to another month.
  const [catFilter, setCatFilter] = useState<CategoryFilter>(null);
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  // Spending shows the month's spend, donut and transactions; Savings shows only savings.
  const [view, setView] = useState<InsightsView>('spending');
  const isSpending = view === 'spending';
  const [catSheet, setCatSheet] = useState(false);
  const [dateSheet, setDateSheet] = useState(false);
  useEffect(() => { setCatFilter(null); setRange({ from: null, to: null }); }, [ym]);
  const monthFrom = monthStartTs(ym);
  const monthTo = Math.min(monthEndTs(ym), Date.now());
  const filtersOn = catFilter !== null || range.from !== null || range.to !== null;
  const clearFilters = () => { setCatFilter(null); setRange({ from: null, to: null }); };
  // Single pass: month total + per-category breakdown (sorted, incl. Uncategorized).
  // Hooks must run unconditionally, so this lives above the empty-state early return.
  const { mTxns, spent, byCat, spentIds, hasUncat } = useMemo(() => {
    const mTxns = state.transactions.filter((t) => monthKey(t.date) === ym);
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
      .map((c) => ({ id: c.id as string | 'uncat', name: c.name, icon: c.icon, color: c.color, amt: byId.get(c.id) ?? 0 }))
      .filter((x) => x.amt > 0);
    if (uncat > 0) byCat.push({ id: 'uncat', name: 'Uncategorized', icon: 'shape-outline', color: C.muted, amt: uncat });
    byCat.sort((a, b) => b.amt - a.amt);
    return { mTxns, spent, byCat, spentIds: new Set(byId.keys()), hasUncat: uncat > 0 };
  }, [state.transactions, state.categories, ym]);
  // what the Transactions card lists, after the filters
  const listed = useMemo(() => mTxns.filter((t) => {
    if (catFilter === 'uncat' && (t.categoryId || t.type !== 'expense')) return false;
    if (catFilter && catFilter !== 'uncat' && t.categoryId !== catFilter) return false;
    return inDateRange(t.date, range);
  }), [mTxns, catFilter, range]);
  // the donut highlights whichever slice matches the category filter
  const donutSel = catFilter === null ? null : byCat.findIndex((b) => b.id === catFilter);
  const pickSlice = (i: number | null) => { tick(); setCatFilter(i == null || i < 0 ? null : byCat[i].id); };

  if (mTxns.length === 0) {
    return (
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Insights</Text>
        <MonthBar month={month} setMonth={setMonth} />
        {!isSpending ? <SavingsBanner month={month} /> : null}
        <TrendsCard month={month} setMonth={setMonth} view={view} setView={setView} />
        {isSpending ? (
          <Card style={{ paddingVertical: 8, marginTop: 16 }}>
            <EmptyState icon="bar-chart-outline" title="Nothing to show yet" sub="Log a few transactions and your spending breakdown will appear here." />
          </Card>
        ) : null}
      </ScrollView>
    );
  }

  // group the month's transactions by day (newest day first) for the records list
  const days = (() => {
    const sorted = [...listed].sort((a, b) => b.date - a.date);
    const groups: { key: string; ts: number; items: Txn[]; out: number }[] = [];
    const idx: Record<string, number> = {};
    for (const t of sorted) {
      const d = new Date(t.date);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (idx[key] == null) { idx[key] = groups.length; groups.push({ key, ts: t.date, items: [], out: 0 }); }
      const g = groups[idx[key]];
      g.items.push(t);
      if (t.type === 'expense') g.out += t.amount;
    }
    return groups;
  })();
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    const same = (a: Date, b: Date) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    if (same(d, now)) return 'Today';
    if (same(d, yest)) return 'Yesterday';
    return `${WD[d.getDay()]}, ${d.getDate()} ${SHORT[d.getMonth()]}`;
  };
  const allCollapsed = days.length > 0 && days.every((d) => collapsed.has(d.key));
  const toggleAll = () => { tick(); setCollapsed(allCollapsed ? new Set<string>() : new Set(days.map((d) => d.key))); };

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>Insights</Text>
      <MonthBar month={month} setMonth={setMonth} />

      {isSpending ? (
        <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
          <Text style={styles.statLabel}>Spent this month</Text>
          <Text style={styles.statBig}>RM {money(spent)}</Text>
          <Text style={styles.statSub}>across {mTxns.length} transaction{mTxns.length === 1 ? '' : 's'}</Text>
        </LinearGradient>
      ) : (
        <SavingsBanner month={month} />
      )}

      <TrendsCard month={month} setMonth={setMonth} view={view} setView={setView}>
      {isSpending && byCat.length ? (
        <View style={{ marginTop: 16 }}>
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
            <Text style={{ fontSize: 11.5, color: C.muted, fontWeight: '600', textAlign: 'center', marginTop: 2 }}>Tap a slice or a category to filter the list below</Text>
            <View style={{ marginTop: 14 }}>
              {byCat.slice(0, 6).map((b, i) => {
                const on = catFilter === b.id;
                return (
                  <Pressable key={b.id} onPress={() => pickSlice(on ? null : i)} style={[styles.legendRow, on && styles.legendRowOn]}>
                    <View style={[styles.legendDot, { backgroundColor: b.color }]} />
                    <Text style={[styles.legendName, on && { color: C.primary, fontWeight: '800' }]} numberOfLines={1}>{b.name}</Text>
                    <Text style={styles.legendAmt}>RM{money(b.amt)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}
      </TrendsCard>

      {isSpending ? (
      <Card style={{ marginTop: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[styles.cardTitle, { marginBottom: 0 }]}>Transactions</Text>
          {days.length > 1 ? (
            <Pressable onPress={toggleAll} hitSlop={8}>
              <Text style={{ color: C.primary, fontWeight: '700', fontSize: 12.5 }}>{allCollapsed ? 'Expand all' : 'Collapse all'}</Text>
            </Pressable>
          ) : null}
        </View>

        <FilterBar style={{ marginTop: 12 }} onClear={filtersOn ? clearFilters : null}>
          <FilterButton icon="pricetag-outline" label="Category" value={categoryFilterLabel(catFilter, state.categories)} onPress={() => setCatSheet(true)} />
          <FilterButton icon="calendar-outline" label="Dates" value={dateRangeLabel(range)} onPress={() => setDateSheet(true)} />
        </FilterBar>
        {filtersOn ? (
          <Text style={styles.rangeSummary}>
            {listed.length} of {mTxns.length} transaction{mTxns.length === 1 ? '' : 's'} · RM{money(listed.reduce((a, t) => (t.type === 'expense' ? a + t.amount : a), 0))} spent
          </Text>
        ) : null}
        <CategoryFilterSheet visible={catSheet} value={catFilter} onChange={setCatFilter} onClose={() => setCatSheet(false)} onlyIds={spentIds} showUncategorized={hasUncat} />
        <DateRangeSheet visible={dateSheet} value={range} min={monthFrom} max={monthTo} onChange={setRange} onClose={() => setDateSheet(false)} />

        {days.length === 0 ? (
          <Text style={[styles.subHint, { marginTop: 14 }]}>Nothing matches these filters.</Text>
        ) : null}
        {days.map((g, gi) => {
          const open = !collapsed.has(g.key);
          return (
            <View key={g.key}>
              <Pressable onPress={() => toggleDay(g.key)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: gi === 0 ? 6 : 16, marginBottom: 4 }}>
                <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={14} color={C.muted} style={{ marginRight: 4 }} />
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: C.inkSoft, letterSpacing: 0.2 }}>{dayLabel(g.ts)}</Text>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: C.muted, marginLeft: 6 }}>{g.items.length}</Text>
                <View style={styles.flex} />
                {g.out > 0 ? <Text style={{ fontSize: 12, fontWeight: '700', color: C.muted }}>-RM{money(g.out)}</Text> : null}
              </Pressable>
              {open ? g.items.map((t) => (
                <TxnRow key={t.id} t={t} categories={state.categories} />
              )) : null}
            </View>
          );
        })}
      </Card>
      ) : null}
    </ScrollView>
  );
}

export { InsightsScreen };
