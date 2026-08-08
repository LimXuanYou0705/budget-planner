import React, { useState, useMemo } from 'react';
import { View, ScrollView, StyleSheet, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, greetNow, tick, SHORT } from '../lib/format';
import type { IconName } from '../lib/format';
import { useStore, incomeAt, savingsForMonth } from '../../store';
import type { Txn } from '../../store';
import { PressableScale, Card, GButton, EmptyState, SectionHeader, TxnRow, useCountUp, Text } from '../components/primitives';
import { MonthBar } from '../components/inputs';
import FlipCard from '../../FlipCard';

function HomeScreen({ go, goBudget, openIncome, openCategory, openGoal, openTxn, month, setMonth, openAssets, openTransactions }: any) {
  const { state } = useStore();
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
    return { mTxns, spent, saved: savingsForMonth(state, ym), moneyIn: incomeAt(state, ym).income + inc };
  }, [state.transactions, state.incomeHistory, state.savings, ym]);
  const left = moneyIn - spent - saved;
  const animLeft = useCountUp(left);
  const pct = moneyIn > 0 ? ((spent + saved) / moneyIn) * 100 : 0;
  const greet = greetNow();
  const monthOut = mTxns.reduce((a, t) => (t.type === 'expense' ? a + t.amount : a), 0);
  const monthIn = mTxns.reduce((a, t) => (t.type === 'income' ? a + t.amount : a), 0);

  // the month's records grouped by day, newest day first, with each day's own
  // in/out totals so a collapsed day still tells you something
  const days = useMemo(() => {
    const sorted = [...mTxns].sort((a, b) => b.date - a.date);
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
  }, [mTxns]);

  // collapsed days, keyed by day. Empty = everything expanded.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleDay = (key: string) => {
    tick();
    setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  };
  const allCollapsed = days.length > 0 && days.every((d) => collapsed.has(d.key));
  const toggleAll = () => { tick(); setCollapsed(allCollapsed ? new Set<string>() : new Set(days.map((d) => d.key))); };

  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = (ts: number) => {
    const d = new Date(ts); const now = new Date();
    const same = (a: Date, b: Date) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    if (same(d, now)) return 'Today';
    if (same(d, yest)) return 'Yesterday';
    return `${WD[d.getDay()]}, ${d.getDate()} ${SHORT[d.getMonth()]}`;
  };

  const actions: { icon: IconName; label: string; on: () => void }[] = [
    { icon: 'add', label: 'Add', on: () => go('add') },
    { icon: 'cash-outline', label: 'Income', on: openIncome },
    { icon: 'albums-outline', label: 'Budgets', on: () => goBudget() },
    { icon: 'trophy-outline', label: 'Goals', on: () => goBudget('goals') },
    { icon: 'repeat-outline', label: 'Recurring', on: () => goBudget('recurring') },
    { icon: 'briefcase-outline', label: 'Assets', on: openAssets },
    { icon: 'stats-chart-outline', label: 'Stats', on: () => go('insights') },
  ];

  return (
    <>
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.hLabel}>{greet.text}</Text>
            <Ionicons name={greet.icon} size={14} color={greet.color} style={{ marginLeft: 5 }} />
          </View>
          <Text style={styles.hTitle}>Your budget</Text>
        </View>
        <PressableScale onPress={openAssets} style={styles.avatar}>
          <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarFill}>
            <Ionicons name="briefcase" size={18} color="#fff" />
          </LinearGradient>
        </PressableScale>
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
                {money(Math.round(animLeft))}
              </Text>
              <View style={styles.heroTrack}>
                <View style={[styles.heroFill, { width: (`${Math.max(2, Math.min(100, pct))}%` as any) }]} />
              </View>
              <View style={styles.heroLegend}>
                <View style={styles.heroStat}>
                  <Text style={styles.heroStatL}>Spent</Text>
                  <Text style={styles.heroStatV}>RM{money(spent)}</Text>
                </View>
                {saved > 0 ? (
                  <View style={[styles.heroStat, { alignItems: 'center' }]}>
                    <Text style={styles.heroStatL}>Saved</Text>
                    <Text style={styles.heroStatV}>RM{money(saved)}</Text>
                  </View>
                ) : null}
                <View style={[styles.heroStat, { alignItems: 'flex-end' }]}>
                  <Text style={styles.heroStatL}>Income</Text>
                  <Text style={styles.heroStatV}>RM{money(moneyIn)}</Text>
                </View>
              </View>
            </LinearGradient>
          }
          back={(() => {
            const totalSaved = state.goals.reduce((a: number, g: any) => a + g.saved, 0);
            const sav = state.goals.filter((g: any) => g.kind === 'savings').reduce((a: number, g: any) => a + g.saved, 0);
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
                  {money(totalSaved)}
                </Text>
                <Text style={styles.heroWelcome}>
                  {sav > 0 || sink > 0
                    ? `RM${money(sav)} savings${sink > 0 ? `  ·  RM${money(sink)} sinking funds` : ''}`
                    : 'Add a goal and start saving — your total shows here.'}
                </Text>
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
      {mTxns.length > 0 ? (
        <>
          <View style={styles.daySummary}>
            {monthIn > 0 ? <Text style={[styles.daySummaryAmt, { color: C.positive }]}>+RM{money(monthIn)}</Text> : null}
            {monthOut > 0 ? <Text style={[styles.daySummaryAmt, { color: C.danger }]}>−RM{money(monthOut)}</Text> : null}
            <View style={styles.flex} />
            <Text style={styles.daySummaryCount}>{mTxns.length} record{mTxns.length === 1 ? '' : 's'}</Text>
            <Pressable onPress={toggleAll} hitSlop={10} style={{ marginLeft: 10 }}>
              <MaterialCommunityIcons
                name={allCollapsed ? 'arrow-expand-vertical' : 'arrow-collapse-vertical'}
                size={17}
                color={C.primary}
              />
            </Pressable>
          </View>

          {days.map((g) => {
            const open = !collapsed.has(g.key);
            const net = g.income - g.expense;
            const netColor = net > 0 ? C.positive : net < 0 ? C.inkSoft : C.muted;
            return (
              <View key={g.key} style={{ marginBottom: 6 }}>
                <Pressable onPress={() => toggleDay(g.key)} style={styles.dayHeader}>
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
                        <Pressable onPress={() => { tick(); openTxn(t.id); }}>
                          <TxnRow t={t} categories={state.categories} accounts={state.assetAccounts} showDate={false} />
                        </Pressable>
                      </View>
                    ))}
                  </Card>
                ) : null}
              </View>
            );
          })}

          <PressableScale onPress={openTransactions} style={[styles.row, shadow.sm, { marginTop: 10, justifyContent: 'center' }]}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>All transactions →</Text>
          </PressableScale>
        </>
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="receipt-outline" title="Nothing logged this month" sub="Use the month arrows above to look back, or tap ＋ to add a transaction." />
        </Card>
      )}
    </ScrollView>
    </>
  );
}

export { HomeScreen };
