import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey } from '../lib/format';
import { useStore, totalBudgeted, savingsForMonth, savedInMonth, leftToSpendIn } from '../../store';
import { PressableScale, Card, GButton, EmptyState, SectionHeader, Bar, Text } from '../components/primitives';
import { SavingsTotalCard } from '../components/charts';
import { ContributeSheet } from '../sheets/ContributeSheet';

function BudgetScreen({ openIncome, openCategory, openRecurring, openGoal, month, jump, onJumped, go, openAssets }: any) {
  const { state } = useStore();
  const ym = month;
  const budgeted = totalBudgeted(state);
  const toAssign = state.income - budgeted;
  const hasCats = state.categories.length > 0;
  const hasGoals = state.goals.length > 0;
  const totalSaved = state.goals.reduce((a: number, g: any) => a + g.saved, 0);
  const saved = savingsForMonth(state, ym);
  // Always "now", not the month being browsed: goal.saved is a running total, so
  // pairing it with an old month's leftover would be a meaningless mixture.
  const leftNow = leftToSpendIn(state, monthKey(Date.now()));
  const computed = totalSaved + leftNow;
  const [contribId, setContribId] = useState<string | null>(null);
  const { spentByCat, uncatSpent } = useMemo(() => {
    const map = new Map<string, number>();
    let uncat = 0;
    for (const t of state.transactions) {
      if (t.type !== 'expense' || monthKey(t.date) !== ym) continue;
      if (t.categoryId) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
      else uncat += t.amount;
    }
    return { spentByCat: map, uncatSpent: uncat };
  }, [state.transactions, ym]);
  // shortcuts from Home can jump straight to a section (Goals / Recurring)
  const scrollRef = useRef<ScrollView>(null);
  const yRef = useRef<{ [k: string]: number }>({});
  useEffect(() => {
    if (!jump) return;
    let tries = 0;
    const tryScroll = () => {
      const y = yRef.current[jump];
      if (y != null) { scrollRef.current?.scrollTo({ y: Math.max(0, y - 10), animated: true }); onJumped && onJumped(); }
      else if (tries++ < 10) setTimeout(tryScroll, 60);
      else onJumped && onJumped();
    };
    tryScroll();
  }, [jump]);

  let assignLabel = 'Set your income to start assigning';
  let assignColor: string = C.faint;
  if (state.income > 0) {
    if (Math.abs(toAssign) < 0.001) { assignLabel = 'Every ringgit has a job 🎉'; assignColor = '#fff'; }
    else if (toAssign > 0) { assignLabel = 'left to assign'; assignColor = '#fff'; }
    else { assignLabel = 'over-assigned — trim a little'; assignColor = '#FFE0E8'; }
  }

  return (
    <>
    <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>Plan your budget</Text>

      <PressableScale onPress={openIncome} style={[styles.incomeCard, shadow.sm]}>
        <View style={styles.incomeIc}>
          <Ionicons name="cash-outline" size={20} color={C.positive} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.incomeLabel}>Monthly income</Text>
          <Text style={styles.incomeValue}>{state.income > 0 ? `RM${money(state.income)}` : 'Tap to set'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.faint} />
      </PressableScale>

      <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.assign, shadow.md]}>
        <Text style={styles.assignBig}>RM {money(Math.abs(toAssign))}</Text>
        <Text style={[styles.assignLabel, { color: assignColor }]}>{assignLabel}</Text>
      </LinearGradient>

      {/* What you actually hold right now, derived rather than typed in: money set
          aside in goals plus this month's unspent income. Moves as you spend.
          Rendered unconditionally — a card that appears late would leave the
          jump-to-section offsets below it stale. */}
      <PressableScale onPress={openAssets} style={[styles.card, { marginTop: 16 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[styles.savTotLabel, { flex: 1 }]}>COMPUTED ASSETS</Text>
          <Ionicons name="chevron-forward" size={16} color={C.faint} />
        </View>
        <Text style={styles.savTotBig}>RM{money(computed)}</Text>
        <View style={{ flexDirection: 'row', marginTop: 12, gap: 10 }}>
          <View style={styles.flex}>
            <Text style={styles.incomeLabel}>Tracked in goals</Text>
            <Text style={styles.tcAmt}>RM{money(totalSaved)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.incomeLabel}>Left to spend</Text>
            <Text style={[styles.tcAmt, leftNow < 0 && { color: C.danger }]}>
              {leftNow < 0 ? '−' : ''}RM{money(Math.abs(leftNow))}
            </Text>
          </View>
        </View>
      </PressableScale>

      <View onLayout={(e) => { yRef.current.goals = e.nativeEvent.layout.y; }}>
        <SectionHeader title="Savings & Goals" action={hasGoals ? '+ Add' : undefined} onAction={() => openGoal()} />
      </View>
      {hasGoals ? <SavingsTotalCard goals={state.goals} total={totalSaved} thisMonth={saved} /> : null}
      {hasGoals ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 2, paddingHorizontal: 2 }}>
          {state.goals.map((g) => {
            const thisMo = savedInMonth(state, g.id, ym);
            const mp = g.monthlyTarget > 0 ? (thisMo / g.monthlyTarget) * 100 : g.target > 0 ? (g.saved / g.target) * 100 : 0;
            return (
              <PressableScale key={g.id} onPress={() => setContribId(g.id)} style={[styles.goalCard, shadow.sm]}>
                <View style={[styles.goalIc, { backgroundColor: tint(g.color, '22') }]}>
                  <MaterialCommunityIcons name={g.icon as any} size={20} color={g.color} />
                </View>
                <Text style={styles.goalName} numberOfLines={1}>{g.name}</Text>
                <Text style={styles.goalSub}>RM{money(g.saved)} <Text style={{ color: C.faint }}>saved</Text></Text>
                <View style={{ marginTop: 10 }}>
                  <Bar pct={mp} color={g.color} />
                </View>
                <Text style={[styles.goalPct, { color: g.color }]} numberOfLines={1}>
                  {g.monthlyTarget > 0 ? `RM${money(thisMo)} / ${money(g.monthlyTarget)}` : `+RM${money(thisMo)}`}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="trophy-outline" title="No goals yet" sub="Save toward an Emergency Fund, Road Tax, or a trip." cta="Create a goal" onPress={() => openGoal()} />
        </Card>
      )}

      <SectionHeader title="Categories" action={hasCats ? '+ Add' : undefined} onAction={() => openCategory()} />
      {hasCats ? (
        state.categories.map((c) => {
          const sp = spentByCat.get(c.id) ?? 0;
          const noBudget = c.budget === 0;
          const over = sp > c.budget && c.budget > 0;
          const unbudgeted = noBudget && sp > 0;
          const cp = noBudget ? (sp > 0 ? 100 : 0) : (sp / c.budget) * 100;
          const barColor = over ? C.danger : unbudgeted ? C.warn : c.color;
          return (
            <PressableScale key={c.id} onPress={() => openCategory(c.id)} style={[styles.catCard, shadow.sm]}>
              <View style={[styles.catIc, { backgroundColor: tint(c.color, '22') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={22} color={c.color} />
              </View>
              <View style={styles.flex}>
                <View style={styles.catTop}>
                  <Text style={styles.catName}>{c.name}</Text>
                  <Text style={styles.catAmt}>
                    RM{money(sp)}{!noBudget ? <Text style={styles.catAmtSub}> / {money(c.budget)}</Text> : null}
                  </Text>
                </View>
                <Bar pct={cp} color={barColor} />
                <Text style={[styles.catFoot, over && { color: C.danger }, unbudgeted && { color: C.warn }]}>
                  {noBudget ? (sp > 0 ? `RM${money(sp)} spent · no budget` : 'No budget set') : over ? `Over by RM${money(sp - c.budget)}` : `RM${money(c.budget - sp)} left`}
                </Text>
              </View>
            </PressableScale>
          );
        })
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState
            icon="pricetags-outline"
            title="No categories yet"
            sub="Create budgets like Rent, Food or Transport to track your spending."
            cta="Create a category"
            onPress={() => openCategory()}
          />
        </Card>
      )}

      {uncatSpent > 0 ? (
        <View style={[styles.catCard, shadow.sm]}>
          <View style={[styles.catIc, { backgroundColor: tint(C.muted, '22') }]}>
            <MaterialCommunityIcons name="shape-outline" size={22} color={C.muted} />
          </View>
          <View style={styles.flex}>
            <View style={styles.catTop}>
              <Text style={styles.catName}>Uncategorized</Text>
              <Text style={styles.catAmt}>RM{money(uncatSpent)}</Text>
            </View>
            <Text style={styles.catFoot}>No budget — open a transaction to give it a category</Text>
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <GButton label="Add category" icon="add" onPress={() => openCategory()} />
      </View>

      <View onLayout={(e) => { yRef.current.recurring = e.nativeEvent.layout.y; }}>
        <SectionHeader title="Recurring" />
      </View>
      {state.recurring.length > 0 ? (
        state.recurring.map((r) => {
          const cat = state.categories.find((c) => c.id === r.categoryId);
          const color = r.type === 'income' ? C.positive : cat?.color ?? C.primary;
          return (
            <PressableScale key={r.id} onPress={() => openRecurring(r.id)} style={[styles.row, shadow.sm]}>
              <View style={styles.rowL}>
                <View style={[styles.rowIc, { backgroundColor: tint(color, '22') }]}>
                  <MaterialCommunityIcons name={(r.type === 'income' ? 'cash-plus' : cat?.icon ?? 'autorenew') as any} size={18} color={color} />
                </View>
                <View>
                  <Text style={styles.rowName}>{r.name}</Text>
                  <Text style={styles.recSub}>Day {r.dayOfMonth} · monthly</Text>
                </View>
              </View>
              <Text style={[styles.pillT, { color }]}>{r.type === 'income' ? '+' : '–'}RM{money(r.amount)}</Text>
            </PressableScale>
          );
        })
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="calendar-outline" title="No recurring bills" sub="Rent, car loan, subscriptions — auto-added on their day each month." />
        </Card>
      )}
      <View style={{ marginTop: 18 }}>
        <GButton label="Add recurring" icon="add" onPress={() => openRecurring()} />
      </View>
    </ScrollView>
    <ContributeSheet goalId={contribId} month={month} onClose={() => setContribId(null)} openEdit={(id) => { setContribId(null); openGoal(id); }} />
    </>
  );
}

export { BudgetScreen };
