import React, { useState, useMemo, useCallback, useEffect, useRef, memo } from 'react';
import { View, ScrollView, StyleSheet, Pressable, FlatList, Platform, Animated, Easing } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, greetNow, tick, SHORT } from '../lib/format';
import type { IconName } from '../lib/format';
import { useStore, standingIncomeFor, savingsForMonth, savingsFlowIn, goalByTxn } from '../../store';
import type { Txn } from '../../store';
import { PressableScale, Card, GButton, EmptyState, SectionHeader, TxnRow, Text, HideToggle } from '../components/primitives';
import { useAmount } from '../lib/privacy';
import { useLocked } from '../lib/locked';
import { MonthBar } from '../components/inputs';
import { MonthCalendar } from '../components/MonthCalendar';
import { TypeFilter, AccountFilter, matchesType, matchesAccount } from '../components/TxnFilters';
import type { TxnFilter, AcctFilter } from '../components/TxnFilters';
import FlipCard from '../../FlipCard';

// One day's records, as the month is grouped for both the list and the grid.
type DayGroup = { key: string; ts: number; items: Txn[]; income: number; expense: number };

// A stable empty list, so switching to the calendar hands the FlatList the same
// array every render instead of a fresh one that reads as new data.
const NO_DAYS: DayGroup[] = [];

// How many days the list builds before it first paints. Also how many rise in:
// past this point a day only mounts because you scrolled to it.
const FIRST_PASS = 5;

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayLabel = (ts: number) => {
  const d = new Date(ts); const now = new Date();
  const same = (a: Date, b: Date) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  const yest = new Date(now); yest.setDate(now.getDate() - 1);
  if (same(d, now)) return 'Today';
  if (same(d, yest)) return 'Yesterday';
  return `${WD[d.getDay()]}, ${d.getDate()} ${SHORT[d.getMonth()]}`;
};

// Its own memoised component so the list can skip the days that did not change.
// Every prop is either a stable reference from the store or a useCallback, which
// is what makes the memo worth having — a fresh closure per render would defeat
// it entirely.
const DayCard = memo(function DayCard({ g, open, index, categories, accounts, goalOf, onToggle, onOpenTxn }: {
  g: DayGroup;
  open: boolean;
  index: number;
  categories: any[];
  accounts: any[];
  goalOf: Map<string, any>;
  onToggle: (key: string) => void;
  onOpenTxn: (id: string) => void;
}) {
  const net = g.income - g.expense;
  const netColor = net > 0 ? C.positive : net < 0 ? C.inkSoft : C.muted;
  // Only the days in the first pass rise in, and only on the frame they mount.
  // A day that appears later appeared because you scrolled to it, and fading
  // that in reads as the list struggling to keep up rather than as polish.
  const rise = index < FIRST_PASS;
  const anim = useRef(new Animated.Value(rise ? 0 : 1)).current;
  useEffect(() => {
    if (!rise) return;
    const a = Animated.timing(anim, {
      toValue: 1,
      duration: 190,
      delay: index * 35,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
    // mount only: collapsing a day must not replay it
  }, []);
  return (
    <Animated.View
      style={{
        marginBottom: 6,
        opacity: anim,
        transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      <Pressable onPress={() => onToggle(g.key)} style={styles.dayHeader}>
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={15} color={C.muted} />
        <Text style={styles.dayHeaderT}>{dayLabel(g.ts)}</Text>
        <Text style={styles.dayCount}>{g.items.length}</Text>
        <View style={styles.flex} />
        <Text style={[styles.daySum, { color: netColor }]}>
          {net > 0 ? '+' : net < 0 ? '−' : ''}RM{money(Math.abs(net))}
        </Text>
      </Pressable>
      {open ? (
        <Card style={{ paddingHorizontal: 14, paddingVertical: 4 }}>
          {g.items.map((t, i) => (
            <View key={t.id}>
              {i > 0 ? <View style={styles.txnSep} /> : null}
              <Pressable onPress={() => { tick(); onOpenTxn(t.id); }}>
                <TxnRow t={t} categories={categories} accounts={accounts} goalOf={goalOf} showDate={false} />
              </Pressable>
            </View>
          ))}
        </Card>
      ) : null}
    </Animated.View>
  );
});

function HomeScreen({ go, goBudget, openIncome, openCategory, openGoal, openTxn, month, setMonth, openAdd, openAssets, openTransactions }: any) {
  const { state } = useStore();
  // amt() is money(), or dots when amounts are hidden — see lib/privacy
  const amt = useAmount();
  // Whether "Total saved" counts money you can't reach. Shared with the Budget
  // savings card, which is where the switch itself lives.
  const { withLocked } = useLocked();
  const ym = month;
  // One pass over the selected month's transactions → running totals + per-category spend.
  // Recomputes only when the data it reads actually changes, not on every render.
  const { mTxns, spent, saved, moneyIn } = useMemo(() => {
    const mTxns = state.transactions.filter((t) => monthKey(t.date) === ym);
    let spent = 0;
    let inc = 0;
    for (const t of mTxns) {
      // transfers are neither spending nor income — they just relocate money
      if (t.type === 'expense') spent += t.amount;
      else if (t.type === 'income') inc += t.amount;
    }
    // once the month's salary is a record of its own it is inside `inc` already,
    // so the standing figure adds nothing more
    return { mTxns, spent, saved: savingsForMonth(state, ym), moneyIn: standingIncomeFor(state, ym) + inc };
  }, [state.transactions, state.incomeHistory, state.savings, state.salaryPosted, ym]);
  // txnId -> the goal it belongs to, so a 'save' or a fund payment can say
  // which one on its row. Built once for the list, not per row.
  const goalOf = useMemo(() => goalByTxn(state), [state.savings, state.goals]);
  // Shown as-is, not counted up to. It is a plain synchronous sum of figures
  // already in memory — the store does not render until it has hydrated — so
  // animating toward it only delayed a number that was ready on the first frame,
  // and stepping between months meant reading a figure that was still moving.
  // Saved can never reduce "left to spend" below what's actually left after
  // spending — otherwise an already-banked (auto-swept) leftover, left stale when
  // you later edit that month's spending, would drag the card negative.
  const savedForLeft = Math.min(saved, Math.max(0, moneyIn - spent));
  const left = moneyIn - spent - savedForLeft;
  const pct = moneyIn > 0 ? ((spent + saved) / moneyIn) * 100 : 0;
  const greet = greetNow();
  // money put into goals this month, and money taken back out to pay a bill
  const { contributed, paidOut } = savingsFlowIn(state, ym);
  // Income always sits last. With four figures they go two-by-two rather than
  // squeezing into one row; with three they share the row as before.
  const cells = 2 + (contributed > 0 ? 1 : 0) + (paidOut > 0 ? 1 : 0);
  const legendCell = (i: number): any =>
    cells >= 4
      ? { width: '50%', alignItems: i % 2 === 1 ? 'flex-end' : 'flex-start' }
      : [styles.heroStat, i === 3 ? { alignItems: 'flex-end' } : i === 0 ? null : { alignItems: 'center' }];
  // Filters for the records section only. The hero deliberately ignores them:
  // "left to spend" is a fact about the month, not about what you're looking at,
  // and narrowing it to one account would make it quietly wrong.
  const [filter, setFilter] = useState<TxnFilter>('all');
  const [acctFilter, setAcctFilter] = useState<AcctFilter>(null);
  // Each chip row counts against the month with the OTHER row applied, so its
  // number says what tapping it would actually show.
  const typePool = useMemo(() => mTxns.filter((t) => matchesAccount(t, acctFilter)), [mTxns, acctFilter]);
  const acctPool = useMemo(() => mTxns.filter((t) => matchesType(t, filter)), [mTxns, filter]);
  const listed = useMemo(() => typePool.filter((t) => matchesType(t, filter)), [typePool, filter]);
  const monthOut = listed.reduce((a, t) => (t.type === 'expense' ? a + t.amount : a), 0);
  const monthIn = listed.reduce((a, t) => (t.type === 'income' ? a + t.amount : a), 0);

  // the month's records grouped by day, newest day first, with each day's own
  // in/out totals so a collapsed day still tells you something
  const days = useMemo(() => {
    const sorted = [...listed].sort((a, b) => b.date - a.date);
    const groups: { key: string; ts: number; items: Txn[]; income: number; expense: number }[] = [];
    const idx: Record<string, number> = {};
    for (const t of sorted) {
      const d = new Date(t.date);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (idx[key] == null) { idx[key] = groups.length; groups.push({ key, ts: t.date, items: [], income: 0, expense: 0 }); }
      const g = groups[idx[key]];
      g.items.push(t);
      // transfers are listed but belong in neither total
      if (t.type === 'income') g.income += t.amount;
      else if (t.type === 'expense') g.expense += t.amount;
    }
    return groups;
  }, [listed]);

  // collapsed days, keyed by day. Empty = everything expanded.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // Stable across renders — a fresh closure here would make DayCard's memo
  // useless, since every row would see a changed prop on every render.
  const toggleDay = useCallback((key: string) => {
    tick();
    setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  }, []);
  const allCollapsed = days.length > 0 && days.every((d) => collapsed.has(d.key));
  const toggleAll = () => { tick(); setCollapsed(allCollapsed ? new Set<string>() : new Set(days.map((d) => d.key))); };

  // Two shapes of the same filtered month: the day list, or a grid. The month
  // navigator and the filter chips above drive both, so switching can't change
  // any figure — only how it is laid out.
  const [view, setView] = useState<'list' | 'calendar'>('list');
  // Tapping a day in the grid hands you that day, open, with the rest folded
  // away — the calendar picks, the list reads.
  const openDay = (key: string) => {
    setCollapsed(new Set(days.filter((d) => d.key !== key).map((d) => d.key)));
    setView('list');
  };

  // Stepping to another month paints the hero on its own first, and lets the
  // rows arrive on the next frame. React commits a render in one piece, so
  // without this the new figure could not appear until every row beneath it had
  // been built — the whole reason the change felt slow. The one held-back frame
  // is what the rows then rise into, so the wait reads as the page arriving
  // rather than as the page stalling.
  const [shownMonth, setShownMonth] = useState(ym);
  useEffect(() => {
    if (shownMonth === ym) return;
    const id = requestAnimationFrame(() => setShownMonth(ym));
    return () => cancelAnimationFrame(id);
  }, [ym, shownMonth]);
  const rowsReady = shownMonth === ym;

  // Which figure the grid puts on a day follows the chip row above it. On All
  // that is the day's net — the answer to "did this day cost me or pay me" —
  // and otherwise it is the one kind you asked to see. Transfers and savings
  // are neither in nor out, so they are shown unsigned.
  const calDays = useMemo(() => days.map((g) => {
    if (filter === 'expense') return { key: g.key, amount: -g.expense };
    if (filter === 'income') return { key: g.key, amount: g.income };
    if (filter === 'all') return { key: g.key, amount: g.income - g.expense };
    return { key: g.key, amount: g.items.reduce((a, t) => a + t.amount, 0), neutral: true };
  }), [days, filter]);
  const calCaption =
    filter === 'expense' ? 'Shaded by what you spent. Tap a day to open it.'
    : filter === 'income' ? 'Shaded by what came in. Tap a day to open it.'
    : filter === 'all' ? "Shaded by the day's net. Tap a day to open it."
    : 'Shaded by how much moved. Tap a day to open it.';

  const actions: { icon: IconName; label: string; on: () => void }[] = [
    { icon: 'add', label: 'Add', on: openAdd },
    { icon: 'cash-outline', label: 'Income', on: openIncome },
    { icon: 'albums-outline', label: 'Budgets', on: () => goBudget() },
    { icon: 'trophy-outline', label: 'Goals', on: () => goBudget('goals') },
    { icon: 'repeat-outline', label: 'Recurring', on: () => goBudget('recurring') },
    { icon: 'briefcase-outline', label: 'Assets', on: openAssets },
    { icon: 'stats-chart-outline', label: 'Stats', on: () => go('insights') },
  ];

  // Everything above the day list. Handed to the FlatList as an element rather
  // than a component, so it re-renders in place instead of remounting — a
  // remount here would tear down the hero and the filter chips on every keypress
  // the page makes.
  const header = (
    <>
      <View style={styles.header}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.hLabel}>{greet.text}</Text>
            <Ionicons name={greet.icon} size={14} color={greet.color} style={{ marginLeft: 5 }} />
          </View>
          <Text style={styles.hTitle}>Your budget</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <HideToggle />
        <PressableScale onPress={openAssets} style={styles.avatar}>
          <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarFill}>
            <Ionicons name="briefcase" size={18} color="#fff" />
          </LinearGradient>
        </PressableScale>
        </View>
      </View>

      {/* month navigator — the hero and the records below both follow it */}
      <MonthBar month={month} setMonth={setMonth} />

      {moneyIn > 0 ? (
        <FlipCard
          front={
            <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow.lg]}>
              <View style={styles.heroGlow} />
              <View style={{ position: 'absolute', top: 14, right: 16 }}>
                <Ionicons name="sync-outline" size={15} color="rgba(255,255,255,0.85)" />
              </View>
              <Text style={styles.heroLabel}>Left to spend this month</Text>
              <Text style={styles.heroBig}>
                <Text style={styles.heroCur}>RM </Text>
                {amt(left)}
              </Text>
              <View style={styles.heroTrack}>
                <View style={[styles.heroFill, { width: (`${Math.max(2, Math.min(100, pct))}%` as any) }]} />
              </View>
              {/* Spending paid out of a fund appears under "Spent", but it was
                  set aside in an earlier month — so it's shown coming back as
                  "From funds", and the four figures reconcile on screen. */}
              {/* Wrapping is only switched on for the 2×2 layout. With three
                  figures the cells are flex:1 with no fixed basis, so allowing
                  wrap makes each claim its own line the moment the amounts get
                  wide — a tall, half-empty block instead of one tidy row. */}
              <View style={[styles.heroLegend, cells >= 4 ? { flexWrap: 'wrap', rowGap: 12 } : null]}>
                <View style={legendCell(0)}>
                  <Text style={styles.heroStatL}>Spent</Text>
                  <Text style={styles.heroStatV}>−RM{amt(spent)}</Text>
                </View>
                {contributed > 0 ? (
                  <View style={legendCell(1)}>
                    <Text style={styles.heroStatL}>Saved</Text>
                    <Text style={styles.heroStatV}>−RM{amt(contributed)}</Text>
                  </View>
                ) : null}
                {paidOut > 0 ? (
                  <View style={legendCell(2)}>
                    <Text style={styles.heroStatL}>From funds</Text>
                    <Text style={styles.heroStatV}>+RM{amt(paidOut)}</Text>
                  </View>
                ) : null}
                <View style={legendCell(3)}>
                  <Text style={styles.heroStatL}>Income</Text>
                  <Text style={styles.heroStatV}>RM{amt(moneyIn)}</Text>
                </View>
              </View>
            </LinearGradient>
          }
          back={(() => {
            // Follows the switch on the Budget savings card. Locked goals are
            // dropped from the split as well as the headline, so the parts still
            // add up to the figure above them.
            const locked = state.goals.reduce((a: number, g: any) => a + (g.excluded ? g.saved : 0), 0);
            const counted = withLocked ? state.goals : state.goals.filter((g: any) => !g.excluded);
            const totalSaved = counted.reduce((a: number, g: any) => a + g.saved, 0);
            const sav = counted.filter((g: any) => g.kind === 'savings').reduce((a: number, g: any) => a + g.saved, 0);
            const sink = totalSaved - sav;
            return (
              <LinearGradient colors={G.ink} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow.lg, StyleSheet.absoluteFill]}>
                <View style={styles.heroGlow} />
                <View style={{ position: 'absolute', top: 14, right: 16 }}>
                  <Ionicons name="sync-outline" size={15} color="rgba(255,255,255,0.85)" />
                </View>
                <Text style={styles.heroLabel}>Total saved</Text>
                <Text style={styles.heroBig}>
                  <Text style={styles.heroCur}>RM </Text>
                  {amt(totalSaved)}
                </Text>
                {/* Two separate figures in a wrapping row, not one string: side
                    by side they collide once the amounts get long. */}
                {sav > 0 || sink > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 0 }}>
                    <Text style={styles.heroWelcome}>RM{amt(sav)} savings</Text>
                    {sink > 0 ? <Text style={styles.heroWelcome}>RM{amt(sink)} sinking funds</Text> : null}
                  </View>
                ) : (
                  <Text style={styles.heroWelcome}>Add a goal and start saving — your total shows here.</Text>
                )}
                {/* Says which of the two answers this is, so the figure never
                    looks like it disagrees with the goals list underneath. The
                    switch itself is on the Budget savings card. */}
                {locked > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 }}>
                    <Ionicons name="lock-closed" size={11} color="rgba(255,255,255,0.8)" />
                    <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11.5, fontWeight: '700' }}>
                      {withLocked ? `includes RM${amt(locked)} locked` : `RM${amt(locked)} locked left out`}
                    </Text>
                  </View>
                ) : null}
                <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '700', marginTop: 12 }}>Tap to flip back ↻</Text>
              </LinearGradient>
            );
          })()}
        />
      ) : (
        <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow.lg]}>
          <View style={styles.heroGlow} />
          <Text style={styles.heroLabel}>Let's set up your budget</Text>
          <Text style={styles.heroWelcome}>Add your monthly income to see what you have left to spend.</Text>
          <View style={{ marginTop: 18 }}>
            <GButton label="Set monthly income" onPress={openIncome} light icon="wallet-outline" />
          </View>
        </LinearGradient>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickRow}>
        {actions.map((q) => (
          <PressableScale key={q.label} onPress={q.on} style={styles.quick}>
            <View style={styles.quickIc}>
              <Ionicons name={q.icon} size={20} color={C.primary} />
            </View>
            <Text style={styles.quickT} numberOfLines={1}>{q.label}</Text>
          </PressableScale>
        ))}
      </ScrollView>

      <SectionHeader title="This month's records" action="All →" onAction={openTransactions} />
      {/* Narrow the list the same way the full list does. pad={0} because the
          page's own ScrollView already supplies the horizontal padding. */}
      {mTxns.length > 0 ? <TypeFilter value={filter} onChange={setFilter} pool={typePool} pad={0} /> : null}
      {mTxns.length > 0 ? <AccountFilter value={acctFilter} onChange={setAcctFilter} pool={acctPool} pad={0} /> : null}
      {listed.length > 0 ? (
        <>
          <View style={styles.daySummary}>
            {monthIn > 0 ? <Text style={[styles.daySummaryAmt, { color: C.positive }]}>+RM{amt(monthIn)}</Text> : null}
            {monthOut > 0 ? <Text style={[styles.daySummaryAmt, { color: C.danger }]}>−RM{amt(monthOut)}</Text> : null}
            <View style={styles.flex} />
            <Text style={styles.daySummaryCount}>{listed.length} record{listed.length === 1 ? '' : 's'}</Text>
            {/* Both controls sit in fixed-width slots, and collapse-all keeps
                its slot as an empty one in calendar view where it means nothing.
                Dropping it outright let the row re-flow, so the view toggle
                shifted sideways every time you switched. */}
            <View style={{ width: 26, alignItems: 'center', marginLeft: 8 }}>
              {view === 'list' ? (
                <Pressable onPress={toggleAll} hitSlop={12}>
                  <MaterialCommunityIcons
                    name={allCollapsed ? 'arrow-expand-vertical' : 'arrow-collapse-vertical'}
                    size={17}
                    color={C.primary}
                  />
                </Pressable>
              ) : null}
            </View>
            {/* Shows what you'll get, not what you're in — same as the chevron
                beside it. */}
            <Pressable
              onPress={() => { tick(); setView(view === 'list' ? 'calendar' : 'list'); }}
              hitSlop={12}
              style={{ width: 26, alignItems: 'center', marginLeft: 4 }}
              accessibilityLabel={view === 'list' ? 'Calendar view' : 'List view'}
            >
              <Ionicons name={view === 'list' ? 'calendar-outline' : 'list-outline'} size={17} color={C.primary} />
            </Pressable>
          </View>

          {/* Same horizontal padding as a day card below, so the grid lines up
              with the rows it stands in for. */}
          {view === 'calendar' ? (
            <Card style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
              <MonthCalendar month={month} days={calDays} caption={calCaption} onPickDay={openDay} />
            </Card>
          ) : null}
        </>
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          {/* Say which of the two it is — otherwise a filter you forgot about
              reads as a month with nothing in it. */}
          {mTxns.length > 0 ? (
            <EmptyState icon="funnel-outline" title="Nothing matches" sub="No records of this kind this month. Tap All above to see everything again." />
          ) : (
            <EmptyState icon="receipt-outline" title="Nothing logged this month" sub="Use the month arrows above to look back, or tap ＋ to add a transaction." />
          )}
        </Card>
      )}
    </>
  );

  // The whole page is the list, with everything else as its header and footer.
  // It used to be a plain ScrollView, which mounted every row of the month at
  // once: a hundred-transaction month built roughly 740 views before it could
  // paint, which is what made stepping between months feel slow. The arithmetic
  // was never the problem — it measures well under a millisecond.
  return (
    <FlatList
      style={styles.flex}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      data={view === 'calendar' || !rowsReady ? NO_DAYS : days}
      keyExtractor={(g) => g.key}
      ListHeaderComponent={header}
      ListFooterComponent={
        // Held back with the rows, or it would sit directly under the hero for a
        // frame and then get shoved down the page as they arrive.
        listed.length > 0 && (view === 'calendar' || rowsReady) ? (
          <PressableScale onPress={openTransactions} style={[styles.row, shadow.sm, { marginTop: 10, justifyContent: 'center' }]}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>All transactions →</Text>
          </PressableScale>
        ) : null
      }
      // A day is one row here, and an expanded day carries all its records, so
      // these are deliberately smaller than a flat list of transactions would use.
      initialNumToRender={FIRST_PASS}
      maxToRenderPerBatch={FIRST_PASS}
      windowSize={9}
      removeClippedSubviews={Platform.OS === 'android'}
      // Collapsing a day, renaming a category or repairing a goal link changes
      // what a row renders without changing `days`, so the list has to be told.
      extraData={{ collapsed, categories: state.categories, goalOf }}
      renderItem={({ item: g, index }) => (
        <DayCard
          g={g}
          index={index}
          open={!collapsed.has(g.key)}
          categories={state.categories}
          accounts={state.assetAccounts}
          goalOf={goalOf}
          onToggle={toggleDay}
          onOpenTxn={openTxn}
        />
      )}
    />
  );
}

export { HomeScreen };
