import React, { useState, useEffect, useRef, useContext } from 'react';
import { View, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PagerView from 'react-native-pager-view';
import { PALETTE } from '../../theme';
import { styles, ThemeCtx } from '../theme/styles';
import { monthKey, TABS } from '../lib/format';
import { useStore, newId, incomeAt } from '../../store';
import { DialogProvider } from '../components/Dialog';
import { HomeScreen } from '../screens/HomeScreen';
import { BudgetScreen } from '../screens/BudgetScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { AddScreen } from '../screens/AddScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { AssetsScreen } from '../screens/AssetsScreen';
import { AssetRecordScreen } from '../screens/AssetRecordScreen';
import { TabBar } from './TabBar';
import { IncomeSheet } from '../sheets/IncomeSheet';
import { CategorySheet } from '../sheets/CategorySheet';
import { GoalSheet } from '../sheets/GoalSheet';
import { RecurringSheet } from '../sheets/RecurringSheet';
import { TxnSheet } from '../sheets/TxnSheet';
import { WelcomeSheet } from '../sheets/WelcomeSheet';
import { WhatsNewSheet } from '../sheets/WhatsNewSheet';
import { APP_VERSION, WHATS_NEW_KEY } from '../lib/release';
import { AssetCategorySheet } from '../sheets/AssetCategorySheet';
import { AssetAccountSheet } from '../sheets/AssetAccountSheet';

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
  const openGoal = (id?: string) => setGoalSheet({ open: true, editId: id });
  const [budgetJump, setBudgetJump] = useState<string | null>(null);
  const goBudget = (section?: string) => { setBudgetJump(section ?? null); setTab('budget'); };
  const openRecurring = (id?: string) => setRecSheet({ open: true, editId: id });
  const openIncome = () => setIncomeOpen(true);
  // Assets register: two sheets for the setup rows, plus a full-screen record
  // editor (null id = a brand-new record).
  const [assetCatSheet, setAssetCatSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const [assetAccSheet, setAssetAccSheet] = useState<{ open: boolean; editId?: string; categoryId?: string }>({ open: false });
  const [assetRecordId, setAssetRecordId] = useState<string | null>(null);
  const openAssetCategory = (id?: string) => setAssetCatSheet({ open: true, editId: id });
  const openAssetAccount = (id?: string, categoryId?: string) => setAssetAccSheet({ open: true, editId: id, categoryId });
  const openAssetRecord = (id?: string) => { setAssetRecordId(id ?? null); setTab('assetRecord'); };

  // Overlay screens aren't pager tabs, so they have no natural "back". Remember
  // which tab opened them and return there, rather than dumping you on Home.
  const [assetsFrom, setAssetsFrom] = useState('home');
  const [assetsView, setAssetsView] = useState<'records' | 'computed' | 'accounts'>('records');
  const openAssets = (from = 'home', view: 'records' | 'computed' | 'accounts' = 'records') => {
    setAssetsFrom(from); setAssetsView(view); setTab('assets');
  };
  const [txnsFrom, setTxnsFrom] = useState('home');
  const openTransactions = (from = 'home') => { setTxnsFrom(from); setTab('transactions'); };

  // First-launch onboarding (flag persisted separately from the budget data).
  const [welcome, setWelcome] = useState(false);
  const finishWelcome = () => { AsyncStorage.setItem('budgetPlanner.onboarded.v1', '1').catch(() => {}); setWelcome(false); };

  // Release notes, shown once per version. Resolved in the same effect as
  // onboarding so a brand-new install can't get both at once: a first-timer
  // sees Welcome and has the current version stamped as already seen.
  const [whatsNew, setWhatsNew] = useState(false);
  const closeWhatsNew = () => { AsyncStorage.setItem(WHATS_NEW_KEY, APP_VERSION).catch(() => {}); setWhatsNew(false); };
  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem('budgetPlanner.onboarded.v1'),
      AsyncStorage.getItem(WHATS_NEW_KEY),
    ])
      .then(([onboarded, seen]) => {
        if (!onboarded) {
          setWelcome(true);
          AsyncStorage.setItem(WHATS_NEW_KEY, APP_VERSION).catch(() => {});
          return;
        }
        if (seen !== APP_VERSION) setWhatsNew(true);
      })
      .catch(() => {});
  }, []);

  // Android hardware back: close any open sheet, else return to Home, else exit the app.
  useEffect(() => {
    const onBack = () => {
      if (welcome) { finishWelcome(); return true; }
      if (whatsNew) { closeWhatsNew(); return true; }
      if (txnId) { setTxnId(null); return true; }
      if (goalSheet.open) { setGoalSheet({ open: false }); return true; }
      if (recSheet.open) { setRecSheet({ open: false }); return true; }
      if (catSheet.open) { setCatSheet({ open: false }); return true; }
      if (assetAccSheet.open) { setAssetAccSheet({ open: false }); return true; }
      if (assetCatSheet.open) { setAssetCatSheet({ open: false }); return true; }
      if (incomeOpen) { setIncomeOpen(false); return true; }
      // overlay screens unwind to whatever opened them, not straight to Home
      if (tab === 'assetRecord') { setTab('assets'); return true; }
      if (tab === 'assets') { setTab(assetsFrom); return true; }
      if (tab === 'transactions') { setTab(txnsFrom); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [welcome, whatsNew, txnId, goalSheet.open, recSheet.open, catSheet.open, assetAccSheet.open, assetCatSheet.open, incomeOpen, tab, assetsFrom, txnsFrom]);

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
      accountId: r.accountId ?? null, // the rule's account carries onto what it posts
      toAccountId: null,              // recurring rules are never transfers
    }));
    dispatch({ type: 'postRecurring', txns, ids: due.map((r) => r.id), month });
  }, [state.recurring]);

  // Auto-sweep: when a month finishes, move its leftover (income − spent − saved)
  // into a Savings goal (auto-created on first sweep). Bounded to ~12 months back,
  // and never touches the in-progress current month.
  useEffect(() => {
    if (!state.sweepEnabled) return;
    const cur = monthKey(Date.now());
    const from = Math.max(state.sweptThrough + 1, cur - 11);
    if (from > cur - 1) return; // nothing finished left to sweep
    const incByM = new Map<number, number>();
    const expByM = new Map<number, number>();
    const savByM = new Map<number, number>();
    for (const t of state.transactions) {
      const m = monthKey(t.date);
      // transfers move your own money — they must not affect a month's leftover
      if (t.type === 'income') incByM.set(m, (incByM.get(m) || 0) + t.amount);
      else if (t.type === 'expense') expByM.set(m, (expByM.get(m) || 0) + t.amount);
    }
    for (const s of state.savings) savByM.set(s.month, (savByM.get(s.month) || 0) + s.amount);
    const pending: { month: number; amount: number }[] = [];
    for (let m = from; m <= cur - 1; m++) {
      const inc = incomeAt(state, m).income + (incByM.get(m) || 0);
      const leftover = inc - (expByM.get(m) || 0) - (savByM.get(m) || 0);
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
    const entries = pending.map((p) => ({ id: newId(), goalId: goalId as string, amount: p.amount, month: p.month }));
    dispatch({ type: 'applySweep', entries, newGoal, sweptThrough: cur - 1 });
  }, [state.sweepEnabled, state.sweptThrough, state.transactions, state.savings, state.incomeHistory]);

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
            <HomeScreen
              go={setTab}
              goBudget={goBudget}
              openIncome={openIncome}
              openCategory={openCategory}
              openGoal={openGoal}
              openTxn={setTxnId}
              month={month}
              setMonth={setMonth}
              openAssets={() => openAssets('home')}
              openTransactions={() => openTransactions('home')}
            />
          </View>
          <View key="budget" style={styles.flex}>
            <BudgetScreen openIncome={openIncome} openCategory={openCategory} openRecurring={openRecurring} openGoal={openGoal} month={month} jump={budgetJump} onJumped={() => setBudgetJump(null)} go={setTab} openAssets={() => openAssets('budget', 'computed')} />
          </View>
          <View key="insights" style={styles.flex}>
            <InsightsScreen month={month} setMonth={setMonth} openTransactions={() => openTransactions('insights')} />
          </View>
          <View key="profile" style={styles.flex}>
            <ProfileScreen openIncome={openIncome} go={setTab} openAssets={() => openAssets('profile')} />
          </View>
        </PagerView>
        {tab === 'add' && <View style={styles.overlay}><AddScreen go={setTab} openCategory={openCategory} /></View>}
        {tab === 'transactions' && <View style={styles.overlay}><TransactionsScreen go={setTab} back={() => setTab(txnsFrom)} openTxn={setTxnId} /></View>}
        {tab === 'assets' && (
          <View style={styles.overlay}>
            <AssetsScreen
              back={() => setTab(assetsFrom)}
              view={assetsView}
              setView={setAssetsView}
              openAssetRecord={openAssetRecord}
              openAssetCategory={openAssetCategory}
              openAssetAccount={openAssetAccount}
              openTransactions={() => openTransactions('assets')}
            />
          </View>
        )}
        {tab === 'assetRecord' && (
          <View style={styles.overlay}>
            <AssetRecordScreen go={setTab} recordId={assetRecordId} openAccount={openAssetAccount} />
          </View>
        )}
      </View>
      <TabBar tab={tab} setTab={setTab} />
      <IncomeSheet visible={incomeOpen} onClose={() => setIncomeOpen(false)} />
      <CategorySheet sheet={catSheet} onClose={() => setCatSheet({ open: false })} />
      <GoalSheet sheet={goalSheet} onClose={() => setGoalSheet({ open: false })} />
      <RecurringSheet sheet={recSheet} onClose={() => setRecSheet({ open: false })} />
      <TxnSheet txnId={txnId} onClose={() => setTxnId(null)} />
      <AssetCategorySheet sheet={assetCatSheet} onClose={() => setAssetCatSheet({ open: false })} />
      <AssetAccountSheet sheet={assetAccSheet} onClose={() => setAssetAccSheet({ open: false })} />
      <WhatsNewSheet visible={whatsNew} onClose={closeWhatsNew} />
      <WelcomeSheet visible={welcome} onClose={finishWelcome} onSetup={() => { finishWelcome(); openIncome(); }} />
    </View>
    </DialogProvider>
  );
}

export { Root };
