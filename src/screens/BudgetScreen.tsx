import React, { useState, useMemo, useRef, useEffect } from 'react';
import { View, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, tint } from '../../theme';
import { styles } from '../theme/styles';
import { monthKey } from '../lib/format';
import { useStore, totalBudgeted, savingsForMonth, savedInMonth, totalLeftToSpend, categoriesOf, liveGoals, archivedGoals, goalsSavedTotal, goalsHeldTotal, goalsExcludedTotal, assetSplit } from '../../store';
import { PressableScale, Card, GButton, EmptyState, SectionHeader, Bar, Text, HideToggle } from '../components/primitives';
import { useAmount } from '../lib/privacy';
import { SavingsTotalCard, SplitBar, toSlices } from '../components/charts';
import { ContributeSheet } from '../sheets/ContributeSheet';

function BudgetScreen({ openIncome, openCategory, openRecurring, openGoal, openTxn, month, jump, onJumped, go, openAssets }: any) {
  const { state } = useStore();
  // amt() is money(), or dots when amounts are hidden — see lib/privacy
  const amt = useAmount();
  const ym = month;
  const budgeted = totalBudgeted(state);
  const toAssign = state.income - budgeted;
  // The two lists are kept apart: an income category carries no budget, so it
  // would only ever read "no budget set" among the spending cards.
  const expenseCats = categoriesOf(state, 'expense');
  const incomeCats = categoriesOf(state, 'income');
  const hasCats = expenseCats.length > 0;
  const hasGoals = state.goals.length > 0;
  // Two different totals, deliberately. The Savings card shows everything you
  // have set aside; computed assets counts only what you could actually get at.
  const heldTotal = goalsHeldTotal(state);
  const reachable = goalsSavedTotal(state);
  const excludedTotal = goalsExcludedTotal(state);
  // sinking funds are earmarked for a bill, so they're reported apart from savings
  const live = liveGoals(state);
  // Three groups that don't overlap, so every goal appears exactly once and the
  // split under the headline adds back up to it: what's free, what's promised to
  // a bill, and what you can't get at yet.
  const keepGoals = live.filter((g) => g.kind !== 'sinking' && !g.excluded);
  const sinkGoals = live.filter((g) => g.kind === 'sinking' && !g.excluded);
  const lockedGoals = live.filter((g) => g.excluded);
  const retired = archivedGoals(state);
  // Totals cover EVERY goal, archived included: retiring one hides it from the
  // pickers, it doesn't spend the money.
  const sum = (f: (g: (typeof state.goals)[number]) => boolean) => state.goals.reduce((a, g) => a + (f(g) ? g.saved : 0), 0);
  const keepTotal = sum((g) => g.kind !== 'sinking' && !g.excluded);
  const committedTotal = sum((g) => g.kind === 'sinking' && !g.excluded);
  const saved = savingsForMonth(state, ym);
  // Every month's leftover, not just this month's: goal.saved is a running total
  // and pairing it with a single month would leave earlier unswept months out of
  // the picture entirely.
  const leftNow = totalLeftToSpend(state);
  const computed = reachable + leftNow;
  // Where that total actually sits. Memoised because it walks every transaction
  // once per account, and this card re-renders on any edit anywhere.
  const split = useMemo(
    () => toSlices(assetSplit(state)),
    [state.transactions, state.assetAccounts, state.assetCategories, state.assetRecords, state.goals, state.savings, state.incomeHistory, state.salaryPosted],
  );
  const [contribId, setContribId] = useState<string | null>(null);
  const { spentByCat, uncatSpent, earnedByCat } = useMemo(() => {
    const map = new Map<string, number>();
    const earned = new Map<string, number>();
    let uncat = 0;
    for (const t of state.transactions) {
      if (monthKey(t.date) !== ym) continue;
      if (t.type === 'income') {
        if (t.categoryId) earned.set(t.categoryId, (earned.get(t.categoryId) ?? 0) + t.amount);
        continue;
      }
      if (t.type !== 'expense') continue;
      if (t.categoryId) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
      else uncat += t.amount;
    }
    return { spentByCat: map, uncatSpent: uncat, earnedByCat: earned };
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
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[styles.pageTitle, { flex: 1 }]}>Plan your budget</Text>
        <HideToggle />
      </View>

      <PressableScale onPress={openIncome} style={[styles.incomeCard, shadow.sm]}>
        <View style={styles.incomeIc}>
          <Ionicons name="cash-outline" size={20} color={C.positive} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.incomeLabel}>Monthly income</Text>
          <Text style={styles.incomeValue}>{state.income > 0 ? `RM${amt(state.income)}` : 'Tap to set'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.faint} />
      </PressableScale>

      <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.assign, shadow.md]}>
        <Text style={styles.assignBig}>RM {amt(Math.abs(toAssign))}</Text>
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
        <Text style={styles.savTotBig}>RM{amt(computed)}</Text>
        <View style={{ flexDirection: 'row', marginTop: 12, gap: 10 }}>
          <View style={styles.flex}>
            <Text style={styles.incomeLabel}>Tracked in goals</Text>
            <Text style={styles.tcAmt}>RM{amt(reachable)}</Text>
            {/* Without this the two cards look like they disagree. */}
            {excludedTotal > 0 ? (
              <Text style={{ color: C.warn, fontWeight: '700', fontSize: 11, marginTop: 2 }} numberOfLines={2}>
                RM{amt(excludedTotal)} locked, not included
              </Text>
            ) : null}
          </View>
          <View style={styles.flex}>
            <Text style={styles.incomeLabel}>Left to spend</Text>
            <Text style={[styles.tcAmt, leftNow < 0 && { color: C.danger }]}>
              {leftNow < 0 ? '−' : ''}RM{amt(Math.abs(leftNow))}
            </Text>
          </View>
        </View>

        {/* The same breakdown the Assets screen leads with, from the same
            selector — where this money physically sits, by category. Only worth
            drawing once there are accounts to divide it between. */}
        {state.assetAccounts.length > 0 ? (
          <View style={{ marginTop: 14 }}>
            <Text style={styles.savTotLabel}>WHERE IT SITS</Text>
            <View style={{ marginTop: 2 }}>
              <SplitBar slices={split} />
            </View>
          </View>
        ) : null}
      </PressableScale>

      <View onLayout={(e) => { yRef.current.goals = e.nativeEvent.layout.y; }}>
        <SectionHeader title="Savings & Goals" action={hasGoals ? '+ Add' : undefined} onAction={() => openGoal()} />
      </View>
      {hasGoals ? <SavingsTotalCard goals={state.goals} total={heldTotal} thisMonth={saved} keepTotal={keepTotal} committedTotal={committedTotal} excludedTotal={excludedTotal} /> : null}
      {hasGoals ? (
        <>
          {/* Kept apart on purpose: sinking funds are money already promised to a
              bill, so lumping them in with savings overstates what's actually free. */}
          {/* Archived goals still appear, in their own group: their balance is
              still part of the total above, so hiding them entirely would leave
              the card refusing to add up. */}
          {([
            ['savings', 'YOURS TO KEEP', keepGoals],
            ['sinking', 'COMMITTED TO BILLS', sinkGoals],
            ['locked', "LOCKED · NOT COUNTED", lockedGoals],
            ['archived', 'ARCHIVED', retired],
          ] as const).map(([k, label, list]) =>
            list.length === 0 ? null : (
              <View key={k}>
                <Text style={[styles.savTotLabel, { marginTop: 14, marginBottom: 8, marginLeft: 4 }, k === 'locked' && { color: C.warn }]}>{label}</Text>
                {k === 'locked' ? (
                  <Text style={{ color: C.muted, fontWeight: '600', fontSize: 11.5, marginTop: -4, marginBottom: 8, marginLeft: 4, lineHeight: 16 }}>
                    Still saved and still tracked, but left out of computed assets — you can't spend it yet.
                  </Text>
                ) : null}
                {/* A wrapping grid, not a sideways scroller: goals you have to
                    swipe to reach are goals you stop looking at, and the whole
                    point of the section is seeing them all at once. */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingVertical: 2 }}>
                  {list.map((g) => {
                    const thisMo = savedInMonth(state, g.id, ym);
                    const mp = g.monthlyTarget > 0 ? (thisMo / g.monthlyTarget) * 100 : g.target > 0 ? (g.saved / g.target) * 100 : 0;
                    return (
                      <PressableScale key={g.id} onPress={() => setContribId(g.id)} style={[styles.goalCard, shadow.sm, k === 'archived' && { opacity: 0.6 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                          <View style={[styles.goalIc, { backgroundColor: tint(g.color, '22') }]}>
                            <MaterialCommunityIcons name={g.icon as any} size={20} color={g.color} />
                          </View>
                          <View style={styles.flex} />
                          {/* A lock on the card itself, not just the group
                              heading: with several groups on screen the heading
                              a card belongs to is easy to lose track of. */}
                          {g.excluded ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: tint(C.warn, '1F'), borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 }}>
                              <Ionicons name="lock-closed" size={10} color={C.warn} />
                              <Text style={{ fontSize: 9.5, fontWeight: '800', color: C.warn }}>LOCKED</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={styles.goalName} numberOfLines={1}>{g.name}</Text>
                        {/* One line only. Cards sit in a row that stretches to
                            the tallest, so letting a note wrap would leave every
                            other card with dead space beneath it. */}
                        {g.note ? (
                          <Text style={{ fontSize: 11, fontWeight: '600', color: C.muted, marginTop: 2 }} numberOfLines={1}>{g.note}</Text>
                        ) : null}
                        <Text style={[styles.goalSub, g.saved < 0 && { color: C.danger }]}>
                          {g.saved < 0 ? '−' : ''}RM{amt(Math.abs(g.saved))}{' '}
                          <Text style={{ color: C.faint }}>saved</Text>
                        </Text>
                        <View style={{ marginTop: 10 }}>
                          <Bar pct={mp} color={g.color} />
                        </View>
                        <Text style={[styles.goalPct, { color: g.color }]} numberOfLines={1}>
                          {g.monthlyTarget > 0 ? `RM${amt(thisMo)} / ${amt(g.monthlyTarget)}` : `+RM${amt(thisMo)}`}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            ),
          )}
        </>
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="trophy-outline" title="No goals yet" sub="Save toward an Emergency Fund, Road Tax, or a trip." cta="Create a goal" onPress={() => openGoal()} />
        </Card>
      )}

      <SectionHeader title="Categories" action={hasCats ? '+ Add' : undefined} onAction={() => openCategory()} />
      {hasCats ? (
        expenseCats.map((c) => {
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
                    RM{amt(sp)}{!noBudget ? <Text style={styles.catAmtSub}> / {amt(c.budget)}</Text> : null}
                  </Text>
                </View>
                <Bar pct={cp} color={barColor} />
                <Text style={[styles.catFoot, over && { color: C.danger }, unbudgeted && { color: C.warn }]}>
                  {noBudget ? (sp > 0 ? `RM${amt(sp)} spent · no budget` : 'No budget set') : over ? `Over by RM${amt(sp - c.budget)}` : `RM${amt(c.budget - sp)} left`}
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

      {/* marginTop, because catCard carries none of its own — without it this
          card sat flush against whatever came before it. */}
      {uncatSpent > 0 ? (
        <View style={[styles.catCard, shadow.sm, { marginTop: 12 }]}>
          <View style={[styles.catIc, { backgroundColor: tint(C.muted, '22') }]}>
            <MaterialCommunityIcons name="shape-outline" size={22} color={C.muted} />
          </View>
          <View style={styles.flex}>
            <View style={styles.catTop}>
              <Text style={styles.catName}>Uncategorized</Text>
              <Text style={styles.catAmt}>RM{amt(uncatSpent)}</Text>
            </View>
            <Text style={styles.catFoot}>No budget — open a transaction to give it a category</Text>
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <GButton label="Add category" icon="add" onPress={() => openCategory()} />
      </View>

      {/* Income categories are a separate list: they carry no budget, so they'd
          only read as "no budget set" among the cards above. Shown as plain rows
          with what each brought in this month. */}
      <Text style={[styles.savTotLabel, { marginTop: 22, marginBottom: 8, marginLeft: 4 }]}>INCOME CATEGORIES</Text>
      {incomeCats.length > 0 ? (
        incomeCats.map((c) => (
          <PressableScale key={c.id} onPress={() => openCategory(c.id)} style={[styles.row, shadow.sm]}>
            <View style={styles.rowL}>
              <View style={[styles.rowIc, { backgroundColor: tint(c.color, '22') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={18} color={c.color} />
              </View>
              <Text style={styles.rowName}>{c.name}</Text>
            </View>
            <Text style={[styles.pillT, { color: C.positive }]}>+RM{amt(earnedByCat.get(c.id) ?? 0)}</Text>
          </PressableScale>
        ))
      ) : (
        <Card style={{ paddingVertical: 8 }}>
          <EmptyState icon="cash-outline" title="No income categories" sub="Label where money comes from — Salary, Bonus, a refund." />
        </Card>
      )}
      <View style={{ marginTop: 18 }}>
        <GButton label="Add income category" icon="add" onPress={() => openCategory(undefined, 'income')} />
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
              <Text style={[styles.pillT, { color }]}>{r.type === 'income' ? '+' : '–'}RM{amt(r.amount)}</Text>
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
    {/* openTxn closes this sheet first: two sheets stacked on top of each other
        leaves the one underneath unreachable behind the new backdrop. */}
    <ContributeSheet
      goalId={contribId}
      month={month}
      onClose={() => setContribId(null)}
      openEdit={(id) => { setContribId(null); openGoal(id); }}
      openTxn={(id) => { setContribId(null); openTxn(id); }}
    />
    </>
  );
}

export { BudgetScreen };
