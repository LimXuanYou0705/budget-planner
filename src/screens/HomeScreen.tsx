import React, { useState, useMemo } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, greetNow, tick } from '../lib/format';
import type { IconName } from '../lib/format';
import { keptSeries, keptTotalBefore } from '../lib/kept';
import { useStore, incomeAt, savingsForMonth } from '../../store';
import type { Goal } from '../../store';
import { PressableScale, Card, GButton, EmptyState, SectionHeader, TxnRow, CountUpMoney, Text } from '../components/primitives';
import { DateField } from '../components/inputs';
import { FlipCard } from '../components/FlipCard';

// Back of the hero card. Memoised on the goals list so the count-up animation
// on the front never re-renders this gradient face.
const TotalSavedFace = React.memo(function TotalSavedFace({ goals, kept }: { goals: Goal[]; kept: number }) {
  const inGoals = goals.reduce((a, g) => a + g.saved, 0);
  const totalSaved = inGoals + kept;
  const sav = goals.filter((g) => g.kind === 'savings').reduce((a, g) => a + g.saved, 0);
  const sink = inGoals - sav;
  const parts = [
    sav > 0 ? `RM${money(sav)} savings` : null,
    sink > 0 ? `RM${money(sink)} sinking funds` : null,
    kept > 0 ? `RM${money(kept)} kept in categories` : null,
  ].filter(Boolean);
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
        {parts.length ? parts.join('  ·  ') : 'Add a goal and start saving — your total shows here.'}
      </Text>
      <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '700', marginTop: 12 }}>Tap to flip back ↻</Text>
    </LinearGradient>
  );
});

function HomeScreen({ go, goBudget, openIncome, openCategory, openGoal, openTxn, openAdd, month, setMonth }: any) {
  const { state } = useStore();
  const sod = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const [viewDate, setViewDate] = useState<number>(Date.now());
  const ym = monthKey(viewDate);
  // One pass over the selected month's transactions → running totals + per-category spend.
  // Recomputes only when the data it reads actually changes, not on every render.
  const { mTxns, spent, saved, moneyIn } = useMemo(() => {
    const mTxns = state.transactions.filter((t) => monthKey(t.date) === ym);
    let spent = 0;
    let inc = 0;
    for (const t of mTxns) {
      if (t.type === 'expense') spent += t.amount;
      else inc += t.amount;
    }
    return { mTxns, spent, saved: savingsForMonth(state, ym), moneyIn: incomeAt(state, ym).income + inc };
  }, [state.transactions, state.incomeHistory, state.savings, ym]);
  // Saved can never reduce "left to spend" below what's actually left after
  // spending — otherwise an already-banked (auto-swept) leftover, left stale when
  // you later edit that month's spending, would drag the card negative.
  // budget the categories have kept from finished months — part of Total saved
  const keptTotal = useMemo(() => {
    const cur = monthKey(Date.now());
    return keptTotalBefore(keptSeries(state, cur - 1), cur);
  }, [state.categories, state.transactions, state.incomeHistory]);
  const savedForLeft = Math.min(saved, Math.max(0, moneyIn - spent));
  const left = moneyIn - spent - savedForLeft;
  const pct = moneyIn > 0 ? ((spent + saved) / moneyIn) * 100 : 0;
  const greet = greetNow();
  // records shown for the single selected day (the calendar/arrows pick the day)
  const viewStart = sod(viewDate);
  const dayTxns = mTxns.filter((t) => sod(t.date) === viewStart).sort((a, b) => b.date - a.date);
  const dayOut = dayTxns.reduce((a, t) => (t.type === 'expense' ? a + t.amount : a), 0);
  const dayIn = dayTxns.reduce((a, t) => (t.type === 'income' ? a + t.amount : a), 0);
  const isToday = sod(viewDate) >= sod(Date.now());

  const actions: { icon: IconName; label: string; on: () => void }[] = [
    { icon: 'add', label: 'Add', on: () => openAdd(viewDate) },
    { icon: 'cash-outline', label: 'Income', on: openIncome },
    { icon: 'albums-outline', label: 'Budgets', on: () => goBudget() },
    { icon: 'trophy-outline', label: 'Goals', on: () => goBudget('goals') },
    { icon: 'repeat-outline', label: 'Recurring', on: () => goBudget('recurring') },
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
        <PressableScale onPress={() => go('profile')} style={styles.avatar}>
          <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.avatarFill}>
            <Ionicons name="person" size={18} color="#fff" />
          </LinearGradient>
        </PressableScale>
      </View>

      {/* day navigator — reuse the calendar to jump to any past day */}
      <View style={styles.dayNav}>
        <PressableScale onPress={() => setViewDate(viewDate - 86400000)} style={styles.dayNavBtn}>
          <Ionicons name="chevron-back" size={20} color={C.primary} />
        </PressableScale>
        <View style={styles.flex}><DateField value={viewDate} onChange={setViewDate} hero /></View>
        <PressableScale onPress={() => { if (!isToday) setViewDate(viewDate + 86400000); }} style={[styles.dayNavBtn, isToday && { opacity: 0.35 }]}>
          <Ionicons name="chevron-forward" size={20} color={C.primary} />
        </PressableScale>
      </View>

      {moneyIn > 0 ? (
        <FlipCard
          front={
            <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, shadow.lg]}>
              <View style={styles.heroGlow} />
              <View style={{ position: 'absolute', top: 14, right: 16 }}>
                <Ionicons name="sync-outline" size={15} color="rgba(255,255,255,0.85)" />
              </View>
              <Text style={styles.heroLabel}>Left to spend this month</Text>
              <CountUpMoney value={left} style={styles.heroBig} prefix={<Text style={styles.heroCur}>RM </Text>} />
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
          back={<TotalSavedFace goals={state.goals} kept={keptTotal} />}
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

      <SectionHeader title={isToday ? "Today's records" : 'Records'} />
      {dayTxns.length > 0 ? (
        <>
          <View style={styles.daySummary}>
            {dayIn > 0 ? <Text style={[styles.daySummaryAmt, { color: C.positive }]}>+RM{money(dayIn)}</Text> : null}
            {dayOut > 0 ? <Text style={[styles.daySummaryAmt, { color: C.danger }]}>−RM{money(dayOut)}</Text> : null}
            <View style={styles.flex} />
            <Text style={styles.daySummaryCount}>{dayTxns.length} record{dayTxns.length === 1 ? '' : 's'}</Text>
          </View>
          {dayTxns.map((t) => (
            <PressableScale key={t.id} onPress={() => { tick(); openTxn(t.id); }} style={[styles.recordCard, shadow.sm]}>
              <TxnRow t={t} categories={state.categories} showDate={false} />
            </PressableScale>
          ))}
        </>
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="receipt-outline" title="No records on this day" sub="Nothing logged here. Use the calendar above to pick another day, or tap ＋ to add." />
        </Card>
      )}
    </ScrollView>
    </>
  );
}

export { HomeScreen };
