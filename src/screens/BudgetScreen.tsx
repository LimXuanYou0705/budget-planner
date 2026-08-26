import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey, tick } from '../lib/format';
import { usePersistedState } from '../lib/usePersistedState';
import { keptSeries, availableIn, keptTotalBefore } from '../lib/kept';
import { useStore, totalBudgeted, savingsForMonth, savedInMonth, goalsTotal } from '../../store';
import { PressableScale, Card, GButton, EmptyState, Bar, Text } from '../components/primitives';
import { SavingsTotalCard } from '../components/charts';
import { CategorySavingsCard } from '../components/CategorySavingsCard';
import { CollapsibleSection } from '../components/CollapsibleSection';

// how many categories show before "Show all"
const CAT_PREVIEW = 5;
import { ContributeSheet } from '../sheets/ContributeSheet';
import { SavingsDetailSheet } from '../sheets/SavingsDetailSheet';

function BudgetScreen({ openIncome, openCategory, openCategoryDetail, openRecurring, openGoal, month, jump, onJumped }: any) {
  const { state } = useStore();
  const ym = month;
  const budgeted = totalBudgeted(state);
  const toAssign = state.income - budgeted;
  const hasCats = state.categories.length > 0;
  const hasGoals = state.goals.length > 0;
  const inGoals = goalsTotal(state);
  const saved = savingsForMonth(state, ym);
  // kept-in-categories total as of this month, for the Total saved card
  const keptTotal = useMemo(() => keptTotalBefore(keptSeries(state, ym - 1), ym), [state.categories, state.transactions, state.incomeHistory, ym]);
  const [contribId, setContribId] = useState<string | null>(null);
  const [savingsOpen, setSavingsOpen] = useState(false);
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
  // What each category has this month: its budget plus whatever it kept from
  // earlier months. Sorted by attention — past what it has, then closest to
  // it, then by name. Only the top few show until you ask for all, so the page
  // doesn't grow a screen taller every time you add a category.
  const sortedCats = useMemo(() => {
    const series = keptSeries(state, ym - 1);
    const rows = state.categories.map((c) => {
      const sp = spentByCat.get(c.id) ?? 0;
      const a = availableIn(state, series, c, ym, sp);
      const pool = a.kept + a.budget;
      const ratio = pool > 0 ? sp / pool : sp > 0 ? 2 : -1; // unbudgeted spend sorts high, idle no-budget last
      return { c, sp, ...a, pool, ratio };
    });
    return rows.sort((a, b) => b.ratio - a.ratio || a.c.name.localeCompare(b.c.name));
  }, [state.categories, state.transactions, state.incomeHistory, spentByCat, ym]);
  const [showAllCats, setShowAllCats] = usePersistedState<boolean>('budget.showAllCategories', false);
  const visibleCats = showAllCats ? sortedCats : sortedCats.slice(0, CAT_PREVIEW);
  const hiddenCount = sortedCats.length - visibleCats.length;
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

      <CollapsibleSection title="Savings & Goals" storageKey="goals" count={hasGoals ? state.goals.length : undefined} action={hasGoals ? '+ Add' : undefined} onAction={() => openGoal()} onLayout={(y) => { yRef.current.goals = y; }}>
      {hasGoals ? <SavingsTotalCard goals={state.goals} inGoals={inGoals} kept={keptTotal} thisMonth={saved} onPress={() => setSavingsOpen(true)} /> : null}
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
      </CollapsibleSection>

      <CollapsibleSection title="Categories" storageKey="categories" count={hasCats ? state.categories.length : undefined} action={hasCats ? '+ Add' : undefined} onAction={() => openCategory()}>
      {hasCats ? (
        visibleCats.map(({ c, sp, budget, kept, pool, available }) => {
          const noBudget = pool === 0;
          const over = pool > 0 && sp > pool;
          const unbudgeted = noBudget && sp > 0;
          const cp = noBudget ? (sp > 0 ? 100 : 0) : (sp / pool) * 100;
          const barColor = over ? C.danger : unbudgeted ? C.warn : c.color;
          const foot = noBudget
            ? (sp > 0 ? `RM${money(sp)} spent · no budget` : 'No budget set')
            : over
              ? `Over by RM${money(sp - pool)}`
              : kept > 0
                ? `RM${money(available)} available · RM${money(budget)} this month + RM${money(kept)} kept`
                : `RM${money(available)} left`;
          return (
            <PressableScale key={c.id} onPress={() => openCategoryDetail(c.id)} style={[styles.catCard, shadow.sm]}>
              <View style={[styles.catIc, { backgroundColor: tint(c.color, '22') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={22} color={c.color} />
              </View>
              <View style={styles.flex}>
                <View style={styles.catTop}>
                  <Text style={styles.catName} numberOfLines={1}>{c.name}</Text>
                  <Text style={styles.catAmt}>
                    RM{money(sp)}{!noBudget ? <Text style={styles.catAmtSub}> / {money(pool)}</Text> : null}
                  </Text>
                </View>
                <Bar pct={cp} color={barColor} />
                <Text style={[styles.catFoot, over && { color: C.danger }, unbudgeted && { color: C.warn }]} numberOfLines={1}>{foot}</Text>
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
      {hiddenCount > 0 || (showAllCats && sortedCats.length > CAT_PREVIEW) ? (
        <Pressable onPress={() => { tick(); setShowAllCats((v) => !v); }} style={[styles.showAllBtn, shadow.sm]}>
          <Text style={styles.showAllT}>{showAllCats ? 'Show less' : `Show all ${sortedCats.length}`}</Text>
          <Ionicons name={showAllCats ? 'chevron-up' : 'chevron-down'} size={14} color={C.primary} />
        </Pressable>
      ) : null}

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

      {hasCats ? <CategorySavingsCard month={ym} /> : null}

      <View style={{ marginTop: 18 }}>
        <GButton label="Add category" icon="add" onPress={() => openCategory()} />
      </View>
      </CollapsibleSection>

      <CollapsibleSection title="Recurring" storageKey="recurring" count={state.recurring.length || undefined} onLayout={(y) => { yRef.current.recurring = y; }}>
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
                <View style={styles.rowBody}>
                  <Text style={styles.rowName} numberOfLines={1}>{r.name}</Text>
                  <Text style={styles.recSub}>Day {r.dayOfMonth} · monthly</Text>
                </View>
              </View>
              <Text style={[styles.pillT, { color, flexShrink: 0 }]}>{r.type === 'income' ? '+' : '–'}RM{money(r.amount)}</Text>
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
      </CollapsibleSection>
    </ScrollView>
    <ContributeSheet goalId={contribId} month={month} onClose={() => setContribId(null)} openEdit={(id) => { setContribId(null); openGoal(id); }} />
    <SavingsDetailSheet visible={savingsOpen} month={ym} onClose={() => setSavingsOpen(false)} />
    </>
  );
}

export { BudgetScreen };
