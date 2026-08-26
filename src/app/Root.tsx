import React, { useState, useEffect, useRef, useContext } from 'react';
import { View, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PagerView from 'react-native-pager-view';
import { PALETTE } from '../../theme';
import { styles, ThemeCtx } from '../theme/styles';
import { monthKey, TABS } from '../lib/format';
import { keptSeries, sweepAmount } from '../lib/kept';
import { useStore, newId, incomeAt } from '../../store';
import { DialogProvider } from '../components/Dialog';
import { HomeScreen } from '../screens/HomeScreen';
import { BudgetScreen } from '../screens/BudgetScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { AddScreen } from '../screens/AddScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { TabBar } from './TabBar';
import { IncomeSheet } from '../sheets/IncomeSheet';
import { CategorySheet } from '../sheets/CategorySheet';
import { CategoryDetailSheet } from '../sheets/CategoryDetailSheet';
import { GoalSheet } from '../sheets/GoalSheet';
import { RecurringSheet } from '../sheets/RecurringSheet';
import { TxnSheet } from '../sheets/TxnSheet';
import { WelcomeSheet } from '../sheets/WelcomeSheet';

function Root() {
  const { state, dispatch } = useStore();
  const { scheme } = useContext(ThemeCtx);
  const [tab, setTab] = useState('home');
  const [month, setMonth] = useState(monthKey(Date.now()));
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [catSheet, setCatSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const [txnId, setTxnId] = useState<string | null>(null);
  const [goalSheet, setGoalSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const [recSheet, setRecSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const openCategory = (id?: string) => setCatSheet({ open: true, editId: id });
  // Tapping a category on Budget shows its detail; Edit lives inside that sheet.
  const [catDetailId, setCatDetailId] = useState<string | null>(null);
  const openGoal = (id?: string) => setGoalSheet({ open: true, editId: id });
  const [budgetJump, setBudgetJump] = useState<string | null>(null);
  const goBudget = (section?: string) => { setBudgetJump(section ?? null); setTab('budget'); };
  const openRecurring = (id?: string) => setRecSheet({ open: true, editId: id });
  const openIncome = () => setIncomeOpen(true);
  // Which day a new transaction defaults to. Home's Add passes the day you're
  // viewing; the tab-bar ＋ passes nothing → today.
  const [addDate, setAddDate] = useState<number | null>(null);
  const openAdd = (date?: number) => { setAddDate(date ?? null); setTab('add'); };

  // First-launch onboarding (flag persisted separately from the budget data).
  const [welcome, setWelcome] = useState(false);
  const finishWelcome = () => { AsyncStorage.setItem('budgetPlanner.onboarded.v1', '1').catch(() => {}); setWelcome(false); };
  useEffect(() => {
    AsyncStorage.getItem('budgetPlanner.onboarded.v1').then((v) => { if (!v) setWelcome(true); }).catch(() => {});
  }, []);

  // Android hardware back: close any open sheet, else return to Home, else exit the app.
  useEffect(() => {
    const onBack = () => {
      if (welcome) { finishWelcome(); return true; }
      if (txnId) { setTxnId(null); return true; }
      if (catDetailId) { setCatDetailId(null); return true; }
      if (goalSheet.open) { setGoalSheet({ open: false }); return true; }
      if (recSheet.open) { setRecSheet({ open: false }); return true; }
      if (catSheet.open) { setCatSheet({ open: false }); return true; }
      if (incomeOpen) { setIncomeOpen(false); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [welcome, txnId, catDetailId, goalSheet.open, recSheet.open, catSheet.open, incomeOpen, tab]);

  // Auto-post recurring bills due this month (idempotent — guarded by lastPostedMonth).
  useEffect(() => {
    const month = monthKey(Date.now());
    const day = new Date().getDate();
    const now = Date.now();
    const due = state.recurring.filter((r) => r.lastPostedMonth !== month && day >= r.dayOfMonth);
    if (due.length === 0) return;
    const txns = due.map((r) => ({
      id: newId(),
      amount: r.amount,
      categoryId: r.type === 'expense' ? r.categoryId : null,
      type: r.type,
      note: r.name,
      date: now,
    }));
    dispatch({ type: 'postRecurring', txns, ids: due.map((r) => r.id), month });
  }, [state.recurring]);

  // Auto-sweep: when a month finishes, move the income that no budget claimed
  // (income − spent − your own saving − what categories kept) into a Savings
  // goal (auto-created on first sweep). Never touches the in-progress month.
  useEffect(() => {
    if (!state.sweepEnabled) return;
    const cur = monthKey(Date.now());
    const from = state.sweptThrough + 1;
    if (from > cur - 1) return; // nothing finished left to sweep
    const incByM = new Map<number, number>();
    const expByM = new Map<number, number>();
    const savByM = new Map<number, number>();
    for (const t of state.transactions) {
      const m = monthKey(t.date);
      if (t.type === 'income') incByM.set(m, (incByM.get(m) || 0) + t.amount);
      else expByM.set(m, (expByM.get(m) || 0) + t.amount);
    }
    for (const s of state.savings) if (s.source !== 'sweep') savByM.set(s.month, (savByM.get(s.month) || 0) + s.amount);
    const series = keptSeries(state, cur - 1);
    const pending: { month: number; amount: number }[] = [];
    for (let m = from; m <= cur - 1; m++) {
      const inc = incomeAt(state, m).income + (incByM.get(m) || 0);
      const leftover = sweepAmount(series, m, inc, expByM.get(m) || 0, savByM.get(m) || 0);
      if (leftover > 0) pending.push({ month: m, amount: leftover });
    }
    if (pending.length === 0) {
      dispatch({ type: 'applySweep', entries: [], newGoal: null, sweptThrough: cur - 1 });
      return;
    }
    let goalId = state.sweepGoalId && state.goals.some((g) => g.id === state.sweepGoalId) ? state.sweepGoalId : null;
    let newGoal: any = null;
    if (!goalId) {
      goalId = newId();
      newGoal = { id: goalId, name: 'Savings', icon: 'piggy-bank', color: PALETTE[5], target: 0, monthlyTarget: 0, saved: 0, kind: 'savings' };
    }
    const entries = pending.map((p) => ({ id: newId(), goalId: goalId as string, amount: p.amount, month: p.month, source: 'sweep' as const }));
    dispatch({ type: 'applySweep', entries, newGoal, sweptThrough: cur - 1 });
  }, [state.sweepEnabled, state.sweptThrough, state.transactions, state.savings, state.incomeHistory, state.categories]);

  // Draggable pager — keep it in sync when the tab changes via the bar or FAB.
  const pagerRef = useRef<any>(null);
  useEffect(() => {
    const idx = TABS.indexOf(tab);
    if (idx >= 0) pagerRef.current?.setPage(idx);
  }, [tab]);

  // Render only the active screen. Mounting it fresh guarantees its ScrollView/
  // FlatList measures its content correctly — a ScrollView first laid out under
  // `display:'none'` can come back with zero scrollable height on the New
  // Architecture, which is why hidden tabs felt "stuck". It also means a data
  // change re-renders one screen instead of all six.
  return (
    <DialogProvider>
    <View style={styles.app}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.flex}>
        <PagerView
          ref={pagerRef}
          style={styles.flex}
          initialPage={Math.max(0, TABS.indexOf(tab))}
          onPageSelected={(e) => setTab(TABS[e.nativeEvent.position])}
        >
          <View key="home" style={styles.flex}>
            <HomeScreen go={setTab} goBudget={goBudget} openIncome={openIncome} openCategory={openCategory} openGoal={openGoal} openTxn={setTxnId} openAdd={openAdd} month={month} setMonth={setMonth} />
          </View>
          <View key="budget" style={styles.flex}>
            <BudgetScreen openIncome={openIncome} openCategory={openCategory} openCategoryDetail={setCatDetailId} openRecurring={openRecurring} openGoal={openGoal} month={month} jump={budgetJump} onJumped={() => setBudgetJump(null)} />
          </View>
          <View key="insights" style={styles.flex}>
            <InsightsScreen month={month} setMonth={setMonth} />
          </View>
          <View key="profile" style={styles.flex}>
            <ProfileScreen openIncome={openIncome} />
          </View>
        </PagerView>
        {tab === 'add' && <View style={styles.overlay}><AddScreen go={setTab} openCategory={openCategory} initialDate={addDate} /></View>}
        {tab === 'transactions' && <View style={styles.overlay}><TransactionsScreen go={setTab} openTxn={setTxnId} /></View>}
      </View>
      <TabBar tab={tab} setTab={setTab} openAdd={openAdd} />
      <IncomeSheet visible={incomeOpen} onClose={() => setIncomeOpen(false)} />
      <CategorySheet sheet={catSheet} onClose={() => setCatSheet({ open: false })} />
      <CategoryDetailSheet categoryId={catDetailId} month={month} onClose={() => setCatDetailId(null)} onEdit={openCategory} onOpenTxn={setTxnId} />
      <GoalSheet sheet={goalSheet} onClose={() => setGoalSheet({ open: false })} />
      <RecurringSheet sheet={recSheet} onClose={() => setRecSheet({ open: false })} />
      <TxnSheet txnId={txnId} onClose={() => setTxnId(null)} />
      <WelcomeSheet visible={welcome} onClose={finishWelcome} onSetup={() => { finishWelcome(); openIncome(); }} />
    </View>
    </DialogProvider>
  );
}

export { Root };
