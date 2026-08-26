import React, { useState, useEffect, useRef, useContext } from 'react';
import { View, BackHandler } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PagerView from 'react-native-pager-view';
import { PALETTE } from '../../theme';
import { styles, ThemeCtx } from '../theme/styles';
import { monthKey, TABS, MONTHS } from '../lib/format';
import { useStore, newId, incomeAt, standingIncomeFor, monthStartTs, monthEndTs } from '../../store';
import type { Txn, SavingEntry } from '../../store';
import { DialogProvider } from '../components/Dialog';
import { HomeScreen } from '../screens/HomeScreen';
import { BudgetScreen } from '../screens/BudgetScreen';
import { InsightsScreen } from '../screens/InsightsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { AddScreen } from '../screens/AddScreen';
import { TransactionsScreen } from '../screens/TransactionsScreen';
import { AssetsScreen } from '../screens/AssetsScreen';
import { AssetRecordScreen } from '../screens/AssetRecordScreen';
import { RiskScreen } from '../screens/RiskScreen';
import { PetrolScreen } from '../screens/PetrolScreen';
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
import { RiskAccountPickSheet } from '../sheets/RiskAccountPickSheet';
import { RiskAccountSheet } from '../sheets/RiskAccountSheet';
import { RiskPositionSheet } from '../sheets/RiskPositionSheet';
import { VehicleSheet } from '../sheets/VehicleSheet';
import { VehiclePickSheet } from '../sheets/VehiclePickSheet';

function Root() {
  const { state, dispatch } = useStore();
  const { scheme } = useContext(ThemeCtx);
  const [tab, setTab] = useState('home');
  const [month, setMonth] = useState(monthKey(Date.now()));
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [catSheet, setCatSheet] = useState<{ open: boolean; editId?: string; kind?: 'expense' | 'income' }>({ open: false });
  const [txnId, setTxnId] = useState<string | null>(null);
  const [goalSheet, setGoalSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const [recSheet, setRecSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  // kind only matters when creating: an existing category keeps the list it is in
  const openCategory = (id?: string, kind: 'expense' | 'income' = 'expense') => setCatSheet({ open: true, editId: id, kind });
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
  // Add is an overlay too, so it unwinds to whatever opened it rather than
  // dumping you on Home — logging a spend from Insights should hand Insights back.
  const [addFrom, setAddFrom] = useState('home');
  // Which day a new transaction defaults to. A caller may pass the day being
  // viewed; the tab-bar ＋ passes nothing → today.
  const [addDate, setAddDate] = useState<number | null>(null);
  const openAdd = (from = tab, date?: number) => {
    if (from !== 'add') setAddFrom(from); // pressing ＋ while already here keeps the original
    setAddDate(date ?? null);
    setTab('add');
  };
  // Risk calculator — a sub-app, not a tab. You choose an account in a sheet
  // first, then its register opens as an overlay screen: every figure on that
  // page is relative to one account's balance, so there is nothing sensible to
  // show before one is picked.
  const [riskFrom, setRiskFrom] = useState('profile');
  const [riskPick, setRiskPick] = useState(false);
  const [riskAccountId, setRiskAccountId] = useState<string | null>(null);
  const [riskAccSheet, setRiskAccSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  const [riskPosSheet, setRiskPosSheet] = useState<{ open: boolean; editId?: string; accountId?: string }>({ open: false });
  const openRisk = (from = 'profile') => { setRiskFrom(from); setRiskPick(true); };
  const enterRisk = (id: string) => { setRiskPick(false); setRiskAccountId(id); setTab('risk'); };

  // Fuel tracking. The petrol page is an overlay like Assets, opened from the
  // Insights title row, and the vehicle sheet is reachable from three places —
  // Profile, the fuel form, and the petrol page's empty state.
  const [vehSheet, setVehSheet] = useState<{ open: boolean; editId?: string }>({ open: false });
  // Two doors, on purpose. Profile opens the LIST, because managing vehicles
  // means seeing the ones you have; the fuel form and the petrol empty state
  // open the form straight away, because there the answer is always "another".
  const [vehPick, setVehPick] = useState(false);
  const openVehicle = (id?: string) => setVehSheet({ open: true, editId: id });
  const openVehicleList = () => setVehPick(true);
  const [petrolFrom, setPetrolFrom] = useState('insights');
  const openPetrol = (from = 'insights') => { setPetrolFrom(from); setTab('petrol'); };

  const [txnsFrom, setTxnsFrom] = useState('home');
  // optional account to preselect in the list's filter: an id, or 'none' for
  // the untagged worklist. null leaves it showing everything.
  const [txnsAccount, setTxnsAccount] = useState<string | null>(null);
  const openTransactions = (from = 'home', accountId: string | null = null) => {
    setTxnsFrom(from); setTxnsAccount(accountId); setTab('transactions');
  };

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
      if (riskPosSheet.open) { setRiskPosSheet({ open: false }); return true; }
      if (riskAccSheet.open) { setRiskAccSheet({ open: false }); return true; }
      if (riskPick) { setRiskPick(false); return true; }
      if (vehSheet.open) { setVehSheet({ open: false }); return true; }
      if (vehPick) { setVehPick(false); return true; }
      if (incomeOpen) { setIncomeOpen(false); return true; }
      // overlay screens unwind to whatever opened them, not straight to Home
      if (tab === 'add') { setTab(addFrom); return true; }
      if (tab === 'assetRecord') { setTab('assets'); return true; }
      if (tab === 'assets') { setTab(assetsFrom); return true; }
      if (tab === 'risk') { setTab(riskFrom); return true; }
      if (tab === 'petrol') { setTab(petrolFrom); return true; }
      if (tab === 'transactions') { setTab(txnsFrom); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [welcome, whatsNew, txnId, goalSheet.open, recSheet.open, catSheet.open, assetAccSheet.open, assetCatSheet.open, riskPosSheet.open, riskAccSheet.open, riskPick, vehSheet.open, vehPick, incomeOpen, tab, assetsFrom, txnsFrom, addFrom, riskFrom, petrolFrom]);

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
      fuel: null,                     // a recurring bill is never a fuel fill
      toAccountId: null,              // recurring rules are never transfers
      origin: null,                   // you set the rule up; this isn't the salary
    }));
    dispatch({ type: 'postRecurring', txns, ids: due.map((r) => r.id), month });
  }, [state.recurring]);

  // Post the monthly salary as a real income record, dated the 1st. Every plus
  // and minus is then something you can see, edit, delete and reconcile against
  // an account — income included, instead of it being a constant added out of
  // sight. Idempotent: a month listed in salaryPosted is never posted again, so
  // a record you delete stays deleted.
  useEffect(() => {
    const cur = monthKey(Date.now());
    const posted = new Set(state.salaryPosted);
    // Nothing is backfilled. Posting begins at the month the app first did it,
    // so upgrading doesn't rewrite months you already reconciled.
    const from = state.salaryPosted.length ? Math.min(...state.salaryPosted) : cur;
    const txns: Txn[] = [];
    for (let m = Math.max(from, cur - 11); m <= cur; m++) {
      if (posted.has(m)) continue;
      const inc = incomeAt(state, m).income;
      if (inc <= 0) continue; // no income that month — nothing to record
      txns.push({
        id: newId(),
        amount: inc,
        categoryId: null,
        type: 'income',
        note: 'Monthly income',
        date: monthStartTs(m),
        accountId: state.salaryAccountId,
        toAccountId: null,
        fuel: null,
        origin: 'salary',
      });
    }
    if (txns.length) dispatch({ type: 'postSalary', txns });
  }, [state.salaryPosted, state.incomeHistory, state.salaryAccountId]);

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
      // standingIncomeFor, not incomeAt: a month whose salary is already an
      // income row above would otherwise be counted twice over
      const inc = standingIncomeFor(state, m) + (incByM.get(m) || 0);
      const leftover = inc - (expByM.get(m) || 0) - (savByM.get(m) || 0);
      // negative months sweep too: an overspend has to come out of savings, or
      // the goals total would claim money that was already spent
      if (leftover !== 0) pending.push({ month: m, amount: leftover });
    }
    if (pending.length === 0) {
      dispatch({ type: 'applySweep', entries: [], txns: [], newGoal: null, sweptThrough: cur - 1 });
      return;
    }
    let goalId = state.sweepGoalId && state.goals.some((g) => g.id === state.sweepGoalId) ? state.sweepGoalId : null;
    let newGoal: any = null;
    if (!goalId) {
      goalId = newId();
      newGoal = { id: goalId, name: 'Savings', icon: 'piggy-bank', color: PALETTE[5], target: 0, monthlyTarget: 0, saved: 0, kind: 'savings' };
    }
    // Dated the last day of the month it came from, and labelled, so a sweep
    // reads as a record you can find rather than an amount that appeared.
    // A leftover is paired with a 'save' transaction, exactly like setting money
    // aside by hand — same id on both halves, so deleting one removes the other.
    // An overspend gets no transaction: the money was already spent and logged;
    // this only takes it back out of the goal that was claiming it.
    const txns: Txn[] = [];
    const entries: SavingEntry[] = pending.map((p) => {
      const note = `${p.amount >= 0 ? 'Leftover' : 'Overspend'} from ${MONTHS[((p.month % 12) + 12) % 12]}`;
      const date = monthEndTs(p.month);
      const txnId = p.amount > 0 ? newId() : null;
      if (txnId) {
        txns.push({
          id: txnId, amount: p.amount, categoryId: null, type: 'save', note, date,
          // where the leftover is sitting — the account the income landed in.
          // Descriptive only: a 'save' never moves an account balance.
          accountId: state.salaryAccountId, toAccountId: null, fuel: null, origin: null,
        });
      }
      return { id: newId(), goalId: goalId as string, amount: p.amount, month: p.month, date, note, source: 'sweep', txnId };
    });
    dispatch({ type: 'applySweep', entries, txns, newGoal, sweptThrough: cur - 1 });
  }, [state.sweepEnabled, state.sweptThrough, state.transactions, state.savings, state.incomeHistory, state.salaryPosted, state.salaryAccountId]);

  // The pager is driven by the tab bar and the FAB only — see scrollEnabled
  // below. This keeps it in step with whatever set `tab`.
  const pagerRef = useRef<any>(null);
  const pageRef = useRef(Math.max(0, TABS.indexOf(tab)));
  useEffect(() => {
    const idx = TABS.indexOf(tab);
    if (idx < 0) return; // an overlay screen — not a pager page at all
    const from = pageRef.current;
    pageRef.current = idx;
    if (idx === from) return;
    // Neighbours slide; anything further jumps. A pager animating from Home to
    // Profile physically drags Budget and Insights across the screen on the way,
    // which reads as three tab changes rather than one.
    if (Math.abs(idx - from) === 1) pagerRef.current?.setPage(idx);
    else pagerRef.current?.setPageWithoutAnimation(idx);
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
          // Tap to change tab, never swipe. Every screen here is a long vertical
          // scroll with horizontal strips inside it — the quick actions, the
          // filter chips — so a thumb that drifts sideways while scrolling kept
          // throwing you onto the next tab. setPage still works, so the tab bar
          // and the FAB are unaffected and keep their slide animation.
          scrollEnabled={false}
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
              openAdd={(date?: number) => openAdd('home', date)}
              openAssets={() => openAssets('home')}
              openTransactions={() => openTransactions('home')}
            />
          </View>
          <View key="budget" style={styles.flex}>
            <BudgetScreen openIncome={openIncome} openCategory={openCategory} openRecurring={openRecurring} openGoal={openGoal} openTxn={setTxnId} month={month} jump={budgetJump} onJumped={() => setBudgetJump(null)} go={setTab} openAssets={() => openAssets('budget', 'computed')} />
          </View>
          <View key="insights" style={styles.flex}>
            <InsightsScreen month={month} setMonth={setMonth} openTransactions={() => openTransactions('insights')} openPetrol={() => openPetrol('insights')} />
          </View>
          <View key="profile" style={styles.flex}>
            <ProfileScreen openIncome={openIncome} go={setTab} openAssets={() => openAssets('profile')} openRisk={() => openRisk('profile')} openVehicle={openVehicleList} openPetrol={() => openPetrol('profile')} />
          </View>
        </PagerView>
        {/* Backing out returns you where you came from; saving always lands on Home,
            where the record you just made is waiting at the top of the list. */}
        {tab === 'add' && <View style={styles.overlay}><AddScreen go={setTab} back={() => setTab(addFrom)} openCategory={openCategory} openGoal={openGoal} openVehicle={openVehicle} initialDate={addDate} /></View>}
        {tab === 'transactions' && <View style={styles.overlay}><TransactionsScreen back={() => setTab(txnsFrom)} openTxn={setTxnId} initialAccount={txnsAccount} /></View>}
        {tab === 'assets' && (
          <View style={styles.overlay}>
            <AssetsScreen
              back={() => setTab(assetsFrom)}
              view={assetsView}
              setView={setAssetsView}
              openAssetRecord={openAssetRecord}
              openAssetCategory={openAssetCategory}
              openAssetAccount={openAssetAccount}
              openTransactions={(accountId?: string) => openTransactions('assets', accountId ?? null)}
            />
          </View>
        )}
        {tab === 'assetRecord' && (
          <View style={styles.overlay}>
            <AssetRecordScreen go={setTab} recordId={assetRecordId} openAccount={openAssetAccount} />
          </View>
        )}
        {tab === 'petrol' && (
          <View style={styles.overlay}>
            <PetrolScreen
              back={() => setTab(petrolFrom)}
              month={month}
              setMonth={setMonth}
              openTxn={setTxnId}
              openVehicle={openVehicle}
            />
          </View>
        )}
        {tab === 'risk' && (
          <View style={styles.overlay}>
            <RiskScreen
              accountId={riskAccountId}
              back={() => setTab(riskFrom)}
              switchAccount={() => setRiskPick(true)}
              openAccount={(id: string) => setRiskAccSheet({ open: true, editId: id })}
              openPosition={(id?: string) => setRiskPosSheet({ open: true, editId: id, accountId: riskAccountId ?? undefined })}
            />
          </View>
        )}
      </View>
      <TabBar tab={tab} setTab={setTab} openAdd={() => openAdd()} />
      <IncomeSheet visible={incomeOpen} onClose={() => setIncomeOpen(false)} />
      <CategorySheet sheet={catSheet} onClose={() => setCatSheet({ open: false })} />
      <GoalSheet sheet={goalSheet} onClose={() => setGoalSheet({ open: false })} />
      <RecurringSheet sheet={recSheet} onClose={() => setRecSheet({ open: false })} />
      <TxnSheet txnId={txnId} onClose={() => setTxnId(null)} openGoal={() => { setTxnId(null); openGoal(); }} openCategory={() => { setTxnId(null); openCategory(); }} openVehicle={() => openVehicle()} />
      <AssetCategorySheet sheet={assetCatSheet} onClose={() => setAssetCatSheet({ open: false })} />
      <AssetAccountSheet sheet={assetAccSheet} onClose={() => setAssetAccSheet({ open: false })} />
      {/* The picker closes before the editor opens rather than stacking on top
          of it: two sheets deep, the drag-to-dismiss handle belongs to whichever
          one you can't see. */}
      <RiskAccountPickSheet
        visible={riskPick}
        onClose={() => setRiskPick(false)}
        onPick={enterRisk}
        onNew={() => { setRiskPick(false); setRiskAccSheet({ open: true }); }}
      />
      <RiskAccountSheet
        sheet={riskAccSheet}
        onClose={() => setRiskAccSheet({ open: false })}
        // Creating one drops you straight into its register — you only ever make
        // an account in order to use it. Saving an edit leaves you where you are.
        onSaved={(id) => { if (!riskAccSheet.editId) enterRisk(id); }}
      />
      <RiskPositionSheet sheet={riskPosSheet} onClose={() => setRiskPosSheet({ open: false })} />
      {/* The picker closes before the form opens rather than stacking on top of
          it — two sheets deep, the drag-to-dismiss handle belongs to whichever
          one you can't see. */}
      <VehiclePickSheet
        visible={vehPick}
        onClose={() => setVehPick(false)}
        onPick={(id) => { setVehPick(false); openVehicle(id); }}
        onNew={() => { setVehPick(false); openVehicle(); }}
      />
      <VehicleSheet sheet={vehSheet} onClose={() => setVehSheet({ open: false })} />
      <WhatsNewSheet visible={whatsNew} onClose={closeWhatsNew} />
      <WelcomeSheet visible={welcome} onClose={finishWelcome} onSetup={() => { finishWelcome(); openIncome(); }} />
    </View>
    </DialogProvider>
  );
}

export { Root };
