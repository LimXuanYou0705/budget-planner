// Budget Planner — premium UI, wired to your own data.
import React, { useEffect, useRef, useState, useMemo, memo, createContext, useContext } from 'react';
import {
  View,
  Text as RNText,
  ScrollView,
  StyleSheet,
  Pressable,
  Animated,
  Easing,
  Platform,
  StatusBar as RNStatusBar,
  TextInput,
  Modal,
  Keyboard,
  Dimensions,
  PanResponder,
  FlatList,
  BackHandler,
  Switch,
  useColorScheme,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import PagerView from 'react-native-pager-view';
import {
  useFonts,
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
} from '@expo-google-fonts/ibm-plex-sans';
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  runOnJS,
  Easing as REasing,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { colors as C, gradient as G, radii, shadow, tint, money, formatTyped, PALETTE, ICONS, applyScheme } from './theme';
import DonutChart from './DonutChart';
import FlipCard from './FlipCard';
import {
  StoreProvider,
  useStore,
  newId,
  spentFor,
  totalSpent,
  totalBudgeted,
  extraIncome,
  incomeAt,
  savedInMonth,
  savingsForMonth,
  Category,
  Goal,
  Txn,
} from './store';
import { calcSalary } from './salary';

const TOP = Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 24 : 54;
const WIN = Dimensions.get('window').height;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (ts: number) => {
  const d = new Date(ts);
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
};
// Time-aware Home greeting — words + a matching Ionicons sun/moon glyph, by hour.
const greetNow = (): { text: string; icon: IconName; color: string } => {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return { text: 'Good morning', icon: 'sunny', color: C.c4 };
  if (h >= 12 && h < 18) return { text: 'Good afternoon', icon: 'partly-sunny', color: C.c4 };
  return { text: 'Good evening', icon: 'moon', color: C.primary };
};
// integer month id (year*12+month) for cheap same-month comparison
const monthKey = (ts: number) => {
  const d = new Date(ts);
  return d.getFullYear() * 12 + d.getMonth();
};
// ---- input validation (money is kept as integer sen everywhere) ----
const MAX_RM = 100_000_000; // RM100m sanity ceiling
// parse a Ringgit string → integer sen (> 0), or null when invalid
const parseMoney = (s: string): number | null => {
  const rm = parseFloat(String(s ?? '').replace(/,/g, ''));
  if (!isFinite(rm) || rm <= 0 || rm > MAX_RM) return null;
  return Math.round(rm * 100);
};
// parse a Ringgit string → non-negative integer sen
const parseNonNeg = (s: string): number => {
  const rm = parseFloat(String(s ?? '').replace(/,/g, ''));
  if (!isFinite(rm) || rm < 0) return 0;
  return Math.round(Math.min(rm, MAX_RM) * 100);
};
// --- calculator keypad ---
const OPS = ['+', '−', '×', '÷']; // + − × ÷ (display symbols)
// the number currently being typed = everything after the last operator
const lastSeg = (p: string) => { let i = p.length; while (i > 0 && !OPS.includes(p[i - 1])) i--; return p.slice(i); };
// Evaluate a calculator expression (+ − × ÷, no brackets) → integer sen (> 0), or null.
// Honours operator precedence (× ÷ before + −); reuses parseMoney for the sen cap.
function evalExpr(expr: string): number | null {
  const s = (expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  const tokens: any[] = [];
  let num = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') num += ch;
    else if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      if (num !== '') { tokens.push(parseFloat(num)); num = ''; }
      tokens.push(ch);
    } else return null;
  }
  if (num !== '') tokens.push(parseFloat(num));
  while (tokens.length && typeof tokens[tokens.length - 1] === 'string') tokens.pop(); // drop a trailing operator
  if (!tokens.length || typeof tokens[0] !== 'number') return null;
  const p1: any[] = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]; const n = tokens[i + 1];
    if (typeof n !== 'number' || !isFinite(n)) return null;
    if (op === '*') p1[p1.length - 1] *= n;
    else if (op === '/') p1[p1.length - 1] = n === 0 ? NaN : p1[p1.length - 1] / n;
    else p1.push(op, n);
  }
  let r = p1[0];
  for (let i = 1; i < p1.length; i += 2) r = p1[i] === '+' ? r + p1[i + 1] : r - p1[i + 1];
  if (!isFinite(r) || r <= 0) return null;
  return parseMoney(r.toFixed(2));
}
// Apply a calculator keypress to the current expression string (pure).
function applyKey(p: string, k: string): string {
  if (k === 'C') return '0';
  if (k === 'del') { const n = p.slice(0, -1); return n === '' ? '0' : n; }
  if (k === '=') { const r = evalExpr(p); return r != null ? String(r / 100) : p; } // fold to result
  if (OPS.includes(k)) {
    if (OPS.includes(p[p.length - 1])) return p.slice(0, -1) + k; // swap a trailing operator
    if (p === '0' || p === '') return p;                          // can't start with an operator
    return p + k;
  }
  if (k === '.') {
    const seg = lastSeg(p);
    if (seg.includes('.')) return p;
    if (seg === '') return p + '0.';
    if (p === '0') return '0.';
    return p + '.';
  }
  if (p === '0') return k;
  if (OPS.includes(p[p.length - 1])) return p + k;
  const seg = lastSeg(p);
  const dot = seg.indexOf('.');
  if (dot >= 0 && seg.length - dot > 2) return p;
  return p + k;
}
const fmtExpr = (p: string) => p.replace(/([+−×÷])/g, ' $1 '); // space around operators
const exprHasOp = (p: string) => OPS.some((o) => p.includes(o));
type IconName = React.ComponentProps<typeof Ionicons>['name'];

// Plus Jakarta Sans, mapped by fontWeight → the matching loaded variant, so the
// whole app gets premium typography without touching every text style.
const FONT_BY_WEIGHT: Record<string, string> = {
  '400': 'IBMPlexSans_400Regular',
  '500': 'IBMPlexSans_500Medium',
  '600': 'IBMPlexSans_600SemiBold',
  '700': 'IBMPlexSans_700Bold',
  '800': 'IBMPlexSans_700Bold',
};
function Text(props: React.ComponentProps<typeof RNText>) {
  const flat = StyleSheet.flatten(props.style) as any;
  const family = FONT_BY_WEIGHT[String(flat?.fontWeight ?? '500')] ?? 'IBMPlexSans_500Medium';
  return <RNText {...props} style={[props.style, { fontFamily: family }]} />;
}

const tick = () => { Haptics.selectionAsync().catch(() => {}); };
const TABS = ['home', 'budget', 'insights', 'profile']; // swipeable pager order

/* ───────────────────────── primitives ───────────────────────── */
// Tactile press feedback — the only motion that runs on interaction (not on render).
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
function PressableScale({ children, onPress, style }: any) {
  const s = useRef(new Animated.Value(1)).current;
  // Scale + caller style live on the Pressable itself, so percentage widths
  // and flex (e.g. the number-pad keys at 31.5%) resolve against the real layout box.
  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => { tick(); Animated.spring(s, { toValue: 0.96, useNativeDriver: true, speed: 60, bounciness: 0 }).start(); }}
      onPressOut={() => Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 50, bounciness: 7 }).start()}
      style={[style, { transform: [{ scale: s }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

// Plain wrapper — no entrance animation (keeps tab switches instant).
function FadeInUp({ children, style }: any) {
  return <View style={style}>{children}</View>;
}

// Progress bar that eases up to its value when it appears or its data changes.
function Bar({ pct, color, height = 8 }: { pct: number; color: string; height?: number }) {
  const target = Math.max(0, Math.min(100, pct));
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(w, { toValue: target, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [target]);
  const width = w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return (
    <View style={[styles.track, { height }]}>
      <Animated.View style={{ height: '100%', borderRadius: 999, backgroundColor: color, width }} />
    </View>
  );
}

// Smoothly counts a number up to its target (for the balance / big totals).
function useCountUp(target: number, duration = 700) {
  const [val, setVal] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const startVal = fromRef.current;
    const delta = target - startVal;
    if (delta === 0) return;
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(startVal + delta * eased);
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return val;
}

const Card = ({ children, style }: any) => <View style={[styles.card, style]}>{children}</View>;

function GButton({ label, onPress, icon, disabled, light }: { label: string; onPress: () => void; icon?: IconName; disabled?: boolean; light?: boolean }) {
  if (light) {
    return (
      <PressableScale onPress={disabled ? () => {} : onPress} style={[styles.lightBtn, disabled && { opacity: 0.5 }]}>
        {icon ? <Ionicons name={icon} size={18} color={C.primary} style={{ marginRight: 8 }} /> : null}
        <Text style={styles.lightBtnT}>{label}</Text>
      </PressableScale>
    );
  }
  return (
    <PressableScale onPress={disabled ? () => {} : onPress} style={disabled ? { opacity: 0.45 } : undefined}>
      <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gBtn}>
        {icon ? <Ionicons name={icon} size={18} color="#fff" style={{ marginRight: 8 }} /> : null}
        <Text style={styles.gBtnT}>{label}</Text>
      </LinearGradient>
    </PressableScale>
  );
}

function EmptyState({ icon, title, sub, cta, onPress }: { icon: IconName; title: string; sub?: string; cta?: string; onPress?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIc}>
        <Ionicons name={icon} size={28} color={C.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {sub ? <Text style={styles.emptySub}>{sub}</Text> : null}
      {cta && onPress ? <View style={{ marginTop: 16 }}><GButton label={cta} onPress={onPress} icon="add" /></View> : null}
    </View>
  );
}

function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionT}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={styles.sectionA}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const TxnRow = memo(function TxnRow({ t, categories, showDate = true }: { t: Txn; categories: Category[]; showDate?: boolean }) {
  const cat = categories.find((c) => c.id === t.categoryId);
  const isIncome = t.type === 'income';
  // under a day header the date is redundant — show just the note then
  const sub = showDate ? (t.note ? `${t.note} · ${fmtDate(t.date)}` : fmtDate(t.date)) : t.note;
  return (
    <View style={styles.txnRow}>
      <View style={[styles.txnIc, { backgroundColor: tint(isIncome ? C.positive : cat?.color ?? C.muted, '22') }]}>
        <MaterialCommunityIcons name={(isIncome ? 'cash-plus' : cat?.icon ?? 'shape-outline') as any} size={18} color={isIncome ? C.positive : cat?.color ?? C.muted} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.txnName}>{isIncome ? 'Income' : cat?.name ?? 'Uncategorized'}</Text>
        {sub ? <Text style={styles.txnDate} numberOfLines={1}>{sub}</Text> : null}
      </View>
      <Text style={[styles.txnAmt, { color: isIncome ? C.positive : C.danger, fontVariant: ['tabular-nums'] }]}>{isIncome ? '+' : '−'}RM{money(t.amount)}</Text>
    </View>
  );
});

/* ───────────────────────── screens ───────────────────────── */
// Custom month/year picker — a centered dialog. Tap the month pill to jump anywhere (no future months).
function MonthPickerSheet({ visible, month, onClose, onPick }: { visible: boolean; month: number; onClose: () => void; onPick: (m: number) => void }) {
  const now = monthKey(Date.now());
  const nowYear = Math.floor(now / 12);
  const [year, setYear] = useState(Math.floor(month / 12));
  useEffect(() => { if (visible) setYear(Math.floor(month / 12)); }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.centerBackdrop} onPress={onClose}>
        <Pressable style={styles.centerCard} onPress={() => {}}>
          <Text style={[styles.sheetTitle, { textAlign: 'center' }]}>Jump to month</Text>
          <View style={styles.yearRow}>
            <PressableScale onPress={() => setYear(year - 1)} style={styles.monthBtn}>
              <Ionicons name="chevron-back" size={18} color={C.primary} />
            </PressableScale>
            <Text style={styles.yearLabel}>{year}</Text>
            <PressableScale onPress={() => { if (year < nowYear) setYear(year + 1); }} style={[styles.monthBtn, year >= nowYear && { opacity: 0.3 }]}>
              <Ionicons name="chevron-forward" size={18} color={C.primary} />
            </PressableScale>
          </View>
          <View style={styles.monthGrid}>
            {MONTHS.map((m, i) => {
              const key = year * 12 + i;
              const future = key > now;
              const sel = key === month;
              return (
                <Pressable key={i} disabled={future} onPress={() => onPick(key)} style={[styles.monthCell, sel && styles.monthCellOn, future && { opacity: 0.3 }]}>
                  <Text style={[styles.monthCellT, sel && { color: '#fff' }]}>{SHORT[i]}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function MonthBar({ month, setMonth }: { month: number; setMonth: (m: number) => void }) {
  const [pick, setPick] = useState(false);
  const now = monthKey(Date.now());
  const label = `${MONTHS[month % 12]} ${Math.floor(month / 12)}`;
  const atNow = month >= now;
  return (
    <View style={styles.monthBar}>
      <PressableScale onPress={() => setMonth(month - 1)} style={styles.dayNavBtn}>
        <Ionicons name="chevron-back" size={20} color={C.primary} />
      </PressableScale>
      <Pressable onPress={() => setPick(true)} style={styles.monthLabelBtn} hitSlop={10}>
        <Text style={styles.monthLabel}>{label}</Text>
        <Ionicons name="chevron-down" size={12} color={C.faint} />
      </Pressable>
      <PressableScale onPress={() => { if (!atNow) setMonth(month + 1); }} style={[styles.dayNavBtn, atNow && { opacity: 0.35 }]}>
        <Ionicons name="chevron-forward" size={20} color={C.primary} />
      </PressableScale>
      <MonthPickerSheet visible={pick} month={month} onClose={() => setPick(false)} onPick={(m) => { setPick(false); setMonth(m); }} />
    </View>
  );
}

function HomeScreen({ go, goBudget, openIncome, openCategory, openGoal, openTxn, month, setMonth }: any) {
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
  const left = moneyIn - spent - saved;
  const animLeft = useCountUp(left);
  const pct = moneyIn > 0 ? ((spent + saved) / moneyIn) * 100 : 0;
  const greet = greetNow();
  // records shown for the single selected day (the calendar/arrows pick the day)
  const viewStart = sod(viewDate);
  const dayTxns = mTxns.filter((t) => sod(t.date) === viewStart).sort((a, b) => b.date - a.date);
  const dayOut = dayTxns.reduce((a, t) => (t.type === 'expense' ? a + t.amount : a), 0);
  const dayIn = dayTxns.reduce((a, t) => (t.type === 'income' ? a + t.amount : a), 0);
  const isToday = sod(viewDate) >= sod(Date.now());

  const actions: { icon: IconName; label: string; on: () => void }[] = [
    { icon: 'add', label: 'Add', on: () => go('add') },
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

function BudgetScreen({ openIncome, openCategory, openRecurring, openGoal, month, jump, onJumped }: any) {
  const { state } = useStore();
  const ym = month;
  const budgeted = totalBudgeted(state);
  const toAssign = state.income - budgeted;
  const hasCats = state.categories.length > 0;
  const hasGoals = state.goals.length > 0;
  const totalSaved = state.goals.reduce((a: number, g: any) => a + g.saved, 0);
  const saved = savingsForMonth(state, ym);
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

// Shared calculator keypad (digits, + − × ÷, ⌫, C, =). Flat & minimal.
const PAD_KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', 'del', '+'];
function CalcPad({ onKey }: { onKey: (k: string) => void }) {
  return (
    <View>
      <View style={styles.keys}>
        {PAD_KEYS.map((k) => {
          const op = OPS.includes(k);
          return (
            <PressableScale key={k} onPress={() => onKey(k)} style={[styles.key, op && styles.keyOp]}>
              {k === 'del' ? <Ionicons name="backspace-outline" size={22} color={C.inkSoft} /> : <Text style={[styles.keyT, op && { color: C.primary }]}>{k}</Text>}
            </PressableScale>
          );
        })}
      </View>
      <View style={styles.calcBottom}>
        <PressableScale onPress={() => onKey('C')} style={styles.calcClear}><Text style={styles.calcClearT}>C</Text></PressableScale>
        <PressableScale onPress={() => onKey('=')} style={styles.calcEq}><Text style={styles.calcEqT}>=</Text></PressableScale>
      </View>
    </View>
  );
}

// A tappable money field that opens the calculator pad. Drop-in for amount inputs.
function AmountField({ value, onChangeText, placeholder = '0', label, big, suffix }: { value: string; onChangeText: (s: string) => void; placeholder?: string; label?: string; big?: boolean; suffix?: string }) {
  const [open, setOpen] = useState(false);
  const [expr, setExpr] = useState('0');
  const openPad = () => { setExpr(value && value.trim() !== '' ? value : '0'); setOpen(true); };
  const commit = (e: string) => { const r = evalExpr(e); onChangeText(r != null ? String(r / 100) : ''); };
  const onKey = (k: string) => {
    if (k === '=') { const f = applyKey(expr, '='); setExpr(f); commit(f); setOpen(false); return; }
    const next = applyKey(expr, k); setExpr(next); commit(next);
  };
  const shown = !!(value && value.trim() !== '');
  const result = evalExpr(expr);
  return (
    <>
      <Pressable onPress={openPad} style={big ? styles.bigInput : styles.field}>
        <Text style={big ? styles.bigInputCur : { color: C.muted, fontWeight: '700', marginRight: 6 }}>RM</Text>
        <Text style={[big ? styles.bigInputField : styles.fieldInline, !shown && { color: C.faint }]} numberOfLines={1}>
          {shown ? formatTyped(value) : placeholder}
        </Text>
        {suffix ? <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5 }}>{suffix}</Text> : null}
      </Pressable>
      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <View style={styles.calcHead}>
          <Text style={styles.calcLabel}>{label || 'Enter amount'}</Text>
          <PressableScale onPress={() => setOpen(false)}><Text style={styles.calcDone}>Done</Text></PressableScale>
        </View>
        <Text style={styles.calcExpr} numberOfLines={1} adjustsFontSizeToFit>RM {fmtExpr(expr)}</Text>
        <Text style={styles.calcResult}>{exprHasOp(expr) ? (result != null ? `= RM ${money(result)}` : 'keep typing…') : ' '}</Text>
        <CalcPad onKey={onKey} />
      </SheetShell>
    </>
  );
}

// A tappable date field that opens a month calendar. Default is today; past days are
// freely selectable, future days are disabled (you can't log tomorrow's spending).
// `compact` renders a slim inline pill (for the Add screen) instead of a full-width row.
function DateField({ value, onChange, compact, hero }: { value: number; onChange: (ts: number) => void; compact?: boolean; hero?: boolean }) {
  const [open, setOpen] = useState(false);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayStart = (y: number, m: number, d: number) => new Date(y, m, d).getTime();
  const now = new Date();
  const todayTs = dayStart(now.getFullYear(), now.getMonth(), now.getDate());

  const sd = new Date(value);
  const [vy, setVy] = useState(sd.getFullYear());
  const [vm, setVm] = useState(sd.getMonth());
  useEffect(() => {
    if (open) { const d = new Date(value); setVy(d.getFullYear()); setVm(d.getMonth()); }
  }, [open]);

  const selTs = dayStart(sd.getFullYear(), sd.getMonth(), sd.getDate());
  const diff = Math.round((selTs - todayTs) / 86400000);
  const labelText = diff === 0 ? 'Today' : diff === -1 ? 'Yesterday'
    : compact ? `${sd.getDate()} ${SHORT[sd.getMonth()]}` // short form for inline pill
              : `${WDS[sd.getDay()]}, ${sd.getDate()} ${SHORT[sd.getMonth()]} ${sd.getFullYear()}`;
  // hero variant (home day-navigator): borderless, centered, two lines — a friendly
  // title (Today / Yesterday / weekday) over the full date.
  const WD_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const heroTitle = diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : WD_FULL[sd.getDay()];
  const heroSub = `${sd.getDate()} ${MONTHS[sd.getMonth()]} ${sd.getFullYear()}`;

  const daysInMonth = new Date(vy, vm + 1, 0).getDate();
  const firstWd = new Date(vy, vm, 1).getDay();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWd; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const atCurMonth = vy === now.getFullYear() && vm === now.getMonth();
  const prevMonth = () => { if (vm === 0) { setVy(vy - 1); setVm(11); } else setVm(vm - 1); };
  const nextMonth = () => { if (atCurMonth) return; if (vm === 11) { setVy(vy + 1); setVm(0); } else setVm(vm + 1); };
  const pick = (d: number) => {
    if (dayStart(vy, vm, d) > todayTs) return;
    tick();
    onChange(new Date(vy, vm, d, 12, 0, 0, 0).getTime());
    setOpen(false);
  };

  return (
    <>
      {hero ? (
        <Pressable onPress={() => setOpen(true)} style={styles.dateHero} hitSlop={10}>
          <Text style={styles.dateHeroTitle}>{heroTitle}</Text>
          <View style={styles.dateHeroSubRow}>
            <Text style={styles.dateHeroSub}>{heroSub}</Text>
            <Ionicons name="chevron-down" size={12} color={C.faint} />
          </View>
        </Pressable>
      ) : compact ? (
        <Pressable onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 }}>
          <Ionicons name="calendar-outline" size={15} color={C.primary} />
          <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13.5 }} numberOfLines={1}>{labelText}</Text>
        </Pressable>
      ) : (
        <Pressable onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: radii.md, paddingHorizontal: 14, paddingVertical: 12 }}>
          <Ionicons name="calendar-outline" size={18} color={C.primary} />
          <Text style={{ flex: 1, color: C.ink, fontWeight: '700', fontSize: 14.5 }}>{labelText}</Text>
          <Ionicons name="chevron-down" size={16} color={C.faint} />
        </Pressable>
      )}

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>Pick a date</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 4 }}>
          <PressableScale onPress={prevMonth} style={{ padding: 8 }}><Ionicons name="chevron-back" size={22} color={C.ink} /></PressableScale>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{MONTHS[vm]} {vy}</Text>
          <PressableScale onPress={nextMonth} style={{ padding: 8, opacity: atCurMonth ? 0.25 : 1 }}><Ionicons name="chevron-forward" size={22} color={C.ink} /></PressableScale>
        </View>

        <View style={{ flexDirection: 'row' }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.muted, fontWeight: '700', fontSize: 12, paddingVertical: 6 }}>{w}</Text>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d, i) => {
            if (d == null) return <View key={i} style={{ width: '14.2857%', aspectRatio: 1 }} />;
            const dts = dayStart(vy, vm, d);
            const future = dts > todayTs;
            const isSel = dts === selTs;
            const isToday = dts === todayTs;
            return (
              <Pressable key={i} onPress={() => pick(d)} disabled={future} style={{ width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 3 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: isSel ? C.primary : 'transparent', borderWidth: !isSel && isToday ? 1.5 : 0, borderColor: C.primary }}>
                  <Text style={{ color: isSel ? C.onPrimary : future ? C.faint : C.ink, fontWeight: isSel || isToday ? '800' : '600', fontSize: 14 }}>{d}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={{ marginTop: 16, marginBottom: 4 }}>
          <GButton label="Jump to today" icon="today-outline" onPress={() => { onChange(Date.now()); setOpen(false); }} />
        </View>
      </SheetShell>
    </>
  );
}

function AddScreen({ go, openCategory }: any) {
  const { state, dispatch } = useStore();
  const [amount, setAmount] = useState('0');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());
  const parsedAmt = evalExpr(amount);
  const canSave = parsedAmt != null;
  const hasOp = exprHasOp(amount);
  const display = hasOp ? fmtExpr(amount) : formatTyped(amount);
  const press = (k: string) => setAmount((p) => applyKey(p, k));

  const save = () => {
    if (!canSave) return;
    dispatch({
      type: 'addTransaction',
      txn: { id: newId(), amount: parsedAmt as number, categoryId: type === 'expense' ? catId : null, type, note: note.trim(), date },
    });
    setAmount('0'); setNote(''); setCatId(null); setType('expense'); setDate(Date.now());
    go('home');
  };

  return (
    <View style={styles.addPage}>
      <Text style={styles.pageTitle}>Add transaction</Text>

      <View style={styles.seg}>
        {(['expense', 'income'] as const).map((t) => (
          <Pressable key={t} style={styles.segItem} onPress={() => { tick(); setType(t); }}>
            {type === t ? (
              <LinearGradient colors={t === 'income' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{t === 'income' ? 'Income' : 'Expense'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{t === 'income' ? 'Income' : 'Expense'}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <View style={styles.amountWrap}>
        <Text style={styles.amountCur}>RM</Text>
        <Text style={styles.amountNum} numberOfLines={1} adjustsFontSizeToFit>{display}</Text>
      </View>
      {hasOp ? (
        <Text style={styles.amountSub}>{parsedAmt != null ? `= RM ${money(parsedAmt)}` : 'keep typing…'}</Text>
      ) : null}

      {type === 'expense' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2 }} keyboardShouldPersistTaps="handled">
          {state.categories.map((c) => {
            const on = catId === c.id;
            return (
              <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => openCategory()} style={styles.chipAdd}>
            <Ionicons name="add" size={16} color={C.primary} />
            <Text style={[styles.chipT, { color: C.primary }]}>New</Text>
          </Pressable>
        </ScrollView>
      ) : (
        // income has no category — identical ScrollView wrapper + chip as expense, so the row below sits at the exact same height
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 6, paddingHorizontal: 2 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.chip, { borderColor: tint(C.positive, '40'), backgroundColor: C.positiveSoft }]}>
            <Ionicons name="trending-up" size={16} color={C.positive} />
            <Text style={[styles.chipT, { color: C.positive }]}>Counts as extra income</Text>
          </View>
        </ScrollView>
      )}

      {/* Date + note on one row — keeps the category chips above the fold. */}
      <View style={styles.metaRow}>
        <DateField value={date} onChange={setDate} compact />
        <View style={styles.metaNote}>
          <Ionicons name="create-outline" size={16} color={C.muted} />
          <TextInput value={note} onChangeText={setNote} placeholder="Note (optional)" placeholderTextColor={C.faint} style={styles.metaNoteInput} />
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 8 }} />

      <CalcPad onKey={press} />

      <View style={{ marginTop: 10 }}>
        <GButton label="Save transaction" icon="checkmark" onPress={save} disabled={!canSave} />
      </View>
    </View>
  );
}

// Category donut (svg) — colored arcs sized by amount.
function Donut({ data, size = 144, stroke = 22 }: { data: { color: string; amt: number }[]; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const total = data.reduce((a, d) => a + d.amt, 0) || 1;
  let acc = 0;
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
      {data.map((d, i) => {
        const len = (d.amt / total) * circ;
        const node = (
          <Circle
            key={i}
            cx={c}
            cy={c}
            r={r}
            stroke={d.color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${len} ${circ - len}`}
            strokeDashoffset={-acc}
            strokeLinecap="butt"
            rotation={-90}
            originX={c}
            originY={c}
          />
        );
        acc += len;
        return node;
      })}
    </Svg>
  );
}

// Tappable 6-month spending bars; tap a bar to jump to that month.
function TrendsChart({ data, selected, onSelect }: { data: { key: number; label: string; total: number }[]; selected: number; onSelect: (k: number) => void }) {
  const H = 110;
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: H + 24, marginTop: 4 }}>
      {data.map((d) => {
        const h = d.total > 0 ? Math.max(6, (d.total / max) * H) : 3;
        const on = d.key === selected;
        return (
          <Pressable key={d.key} onPress={() => onSelect(d.key)} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: 20, height: h, borderRadius: 7, backgroundColor: on ? C.primary : C.primarySoft }} />
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: on ? C.primary : C.muted, marginTop: 7 }}>{d.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Total-saved summary card for Home — grand total + this month + stacked-by-goal bar.
function SavingsTotalCard({ goals, total, thisMonth }: { goals: Goal[]; total: number; thisMonth: number }) {
  const funded = goals.filter((g) => g.saved > 0);
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>TOTAL SAVED</Text>
        {thisMonth > 0 ? <Text style={styles.savTotDelta}>+RM{money(thisMonth)} this month</Text> : null}
      </View>
      <Text style={styles.savTotBig}>RM{money(total)}</Text>
      {total > 0 ? (
        <>
          <View style={styles.savBar}>
            {funded.map((g) => (<View key={g.id} style={{ flex: g.saved, backgroundColor: g.color }} />))}
          </View>
          <View style={styles.savLegend}>
            {funded.map((g) => (
              <View key={g.id} style={styles.savLegendItem}>
                <View style={[styles.legendDot, { backgroundColor: g.color }]} />
                <Text style={styles.savLegendT} numberOfLines={1}>{g.name} <Text style={{ color: C.muted, fontWeight: '600' }}>RM{money(g.saved)}</Text></Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>Tap a goal below and add savings to start your total.</Text>
      )}
    </Card>
  );
}

// Savings block for Insights — grand total + this month + a 6-month savings trend.
function SavingsInsights({ month, setMonth }: any) {
  const { state } = useStore();
  const total = state.goals.reduce((a, g) => a + g.saved, 0);
  const trend = useMemo(() => {
    const cur = monthKey(Date.now());
    const arr: { key: number; label: string; total: number }[] = [];
    for (let i = 5; i >= 0; i--) { const k = cur - i; arr.push({ key: k, label: SHORT[k % 12], total: savingsForMonth(state, k) }); }
    return arr;
  }, [state.savings]);
  if (state.savings.length === 0 && total === 0) return null;
  const thisMonth = savingsForMonth(state, month);
  return (
    <Card style={{ marginTop: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={styles.cardTitle}>Savings</Text>
        <Text style={{ fontSize: 13, fontWeight: '800', color: C.positive }}>+RM{money(thisMonth)} this month</Text>
      </View>
      <Text style={{ fontSize: 26, fontWeight: '800', color: C.ink, marginTop: 4, letterSpacing: -0.5 }}>
        RM{money(total)} <Text style={{ fontSize: 13, fontWeight: '700', color: C.muted }}>saved in total</Text>
      </Text>
      <View style={{ marginTop: 8 }}>
        <TrendsChart data={trend} selected={month} onSelect={setMonth} />
      </View>
    </Card>
  );
}

// One card, two trends: tap the tab to switch Spending <-> Savings (both 6-month bars).
function TrendsCard({ month, setMonth }: any) {
  const { state } = useStore();
  const [view, setView] = useState<'spending' | 'savings'>('spending');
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

  const savedTotal = state.goals.reduce((a: number, g: any) => a + g.saved, 0);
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
          <View style={{ marginTop: 6 }}>
            <TrendsChart data={saveTrend} selected={month} onSelect={setMonth} />
          </View>
        </View>
      )}
    </Card>
  );
}

function InsightsScreen({ month, setMonth }: any) {
  const { state } = useStore();
  const [donutSel, setDonutSel] = useState<number | null>(null);
  const ym = month;
  // Single pass: month total + per-category breakdown (sorted, incl. Uncategorized).
  // Hooks must run unconditionally, so this lives above the empty-state early return.
  const { mTxns, spent, byCat } = useMemo(() => {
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
      .map((c) => ({ name: c.name, icon: c.icon, color: c.color, amt: byId.get(c.id) ?? 0 }))
      .filter((x) => x.amt > 0);
    if (uncat > 0) byCat.push({ name: 'Uncategorized', icon: 'shape-outline', color: C.muted, amt: uncat });
    byCat.sort((a, b) => b.amt - a.amt);
    return { mTxns, spent, byCat };
  }, [state.transactions, state.categories, ym]);

  const trends = useMemo(() => {
    const cur = monthKey(Date.now());
    const arr: { key: number; label: string; total: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const k = cur - i;
      let total = 0;
      for (const t of state.transactions) if (t.type === 'expense' && monthKey(t.date) === k) total += t.amount;
      arr.push({ key: k, label: SHORT[k % 12], total });
    }
    return arr;
  }, [state.transactions]);

  if (mTxns.length === 0) {
    return (
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.pageTitle}>Insights</Text>
        <MonthBar month={month} setMonth={setMonth} />
        <SavingsInsights month={month} setMonth={setMonth} />
        <Card style={{ paddingVertical: 8, marginTop: 6 }}>
          <EmptyState icon="bar-chart-outline" title="Nothing to show yet" sub="Log a few transactions and your spending breakdown will appear here." />
        </Card>
      </ScrollView>
    );
  }

  // group the month's transactions by day (newest day first) for the records list
  const days = (() => {
    const sorted = [...mTxns].sort((a, b) => b.date - a.date);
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

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* tapping anywhere that isn't an interactive control clears the donut focus */}
      <Pressable onPress={() => setDonutSel(null)}>
      <Text style={styles.pageTitle}>Insights</Text>
      <MonthBar month={month} setMonth={setMonth} />

      <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.stat, shadow.md]}>
        <Text style={styles.statLabel}>Spent this month</Text>
        <Text style={styles.statBig}>RM {money(spent)}</Text>
        <Text style={styles.statSub}>across {mTxns.length} transaction{mTxns.length === 1 ? '' : 's'}</Text>
      </LinearGradient>

      <TrendsCard month={month} setMonth={setMonth} />

      {byCat.length ? (
        <Card style={{ marginTop: 16 }}>
          <Text style={styles.cardTitle}>Where your money went</Text>
          <Pressable style={{ marginTop: 8 }} onPress={() => setDonutSel(null)}>
            <DonutChart
              data={byCat.map((b) => ({ key: b.name, label: b.name, color: b.color, amount: b.amt }))}
              size={210}
              format={(n) => `RM${money(n)}`}
              centerLabel="Spent"
              inkColor={C.ink}
              mutedColor={C.muted}
              selected={donutSel}
              onSelect={setDonutSel}
            />
            <Text style={{ fontSize: 11.5, color: C.muted, fontWeight: '600', textAlign: 'center', marginTop: 2 }}>Tap a slice — or anywhere here — to reset</Text>
            <View style={{ marginTop: 14 }}>
              {byCat.slice(0, 6).map((b, i) => (
                <View key={i} style={styles.legendRow}>
                  <View style={[styles.legendDot, { backgroundColor: b.color }]} />
                  <Text style={styles.legendName} numberOfLines={1}>{b.name}</Text>
                  <Text style={styles.legendAmt}>RM{money(b.amt)}</Text>
                </View>
              ))}
            </View>
          </Pressable>
        </Card>
      ) : null}

      <Card style={{ marginTop: 16 }}>
        <Text style={styles.cardTitle}>Transactions</Text>
        {days.map((g, gi) => (
          <View key={g.key}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: gi === 0 ? 4 : 18, marginBottom: 4 }}>
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: C.inkSoft, letterSpacing: 0.2 }}>{dayLabel(g.ts)}</Text>
              {g.out > 0 ? <Text style={{ fontSize: 12, fontWeight: '700', color: C.muted }}>-RM{money(g.out)}</Text> : null}
            </View>
            {g.items.map((t) => (
              <TxnRow key={t.id} t={t} categories={state.categories} />
            ))}
          </View>
        ))}
      </Card>
      </Pressable>
    </ScrollView>
  );
}

function ProfileScreen({ openIncome }: any) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [histOpen, setHistOpen] = useState(false);
  const { mode, setMode } = useContext(ThemeCtx);
  const confirmReset = () =>
    dialog('Reset all data?', 'This permanently clears your income, categories and transactions.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => dispatch({ type: 'reset' }) },
    ]);

  // Save the backup as a real .json file. On Android we use the Storage Access
  // Framework so the user can drop it straight into a real folder (Downloads, etc.);
  // on iOS we hand it to the share sheet (Save to Files / iCloud).
  const saveBackupFile = async (json: string) => {
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const fileName = `budget-planner-backup-${stamp}`;
    try {
      if (Platform.OS === 'android') {
        // Ask the user to pick a folder (Downloads, etc.), then write the file into it.
        const perm = await StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) return; // folder picker cancelled
        const uri = await StorageAccessFramework.createFileAsync(perm.directoryUri, fileName, 'application/json');
        await writeAsStringAsync(uri, json);
        dialog('Backup saved', `${fileName}.json was saved to the folder you picked.`);
      } else {
        const file = new File(Paths.document, `${fileName}.json`);
        if (file.exists) file.delete();
        file.create();
        file.write(json);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your budget backup' });
        } else {
          dialog('Backup saved', 'Saved to:\n' + file.uri);
        }
      }
    } catch (e: any) {
      dialog('Backup failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Backup copies the data to the clipboard — this works in Expo Go and in real builds
  // alike, unlike picking a file (which Expo Go can't read back). "Save as file" is
  // offered too, for durable storage.
  const exportData = async () => {
    try {
      const json = JSON.stringify({ ...state, version: 2 }, null, 2);
      await Clipboard.setStringAsync(json);
      dialog(
        'Backup copied',
        'Your backup is on the clipboard. Paste it somewhere safe — Notes, an email to yourself, or Google Drive — so you can restore it later.',
        [
          { text: 'Done' },
          { text: 'Save as file', onPress: () => saveBackupFile(json) },
        ],
      );
    } catch (e: any) {
      dialog('Backup failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Shared: validate the restored JSON text, then confirm + apply.
  const applyRestore = (raw: string) => {
    let parsed: any;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      dialog('Restore failed', "That backup couldn't be read. Make sure it's the complete backup you saved.");
      return;
    }
    const looksLikeBackup =
      parsed && typeof parsed === 'object' &&
      (parsed.version === 2 ||
        Array.isArray(parsed.transactions) ||
        Array.isArray(parsed.categories) ||
        Array.isArray(parsed.goals));
    if (!looksLikeBackup) {
      dialog('Not a backup', 'That does not look like a Budget Planner backup.');
      return;
    }
    dialog('Restore backup?', 'This replaces all of your current data with the backup. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', style: 'destructive', onPress: () => dispatch({ type: 'importState', raw: parsed }) },
    ]);
  };

  // Restore from the clipboard (works on every build).
  const restoreFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text || !text.trim()) {
        dialog('Nothing to restore', 'First copy your backup text: open the backup you saved, copy all of it, then try again.');
        return;
      }
      applyRestore(text);
    } catch (e: any) {
      dialog('Restore failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Restore from a picked .json file. Works in a real build; Expo Go can't read picked
  // files, so on failure we steer the user to the clipboard option instead.
  const restoreFromFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const picked = new File(res.assets[0].uri);
      const local = new File(Paths.document, 'budget-restore-temp.json');
      let content = '';
      try { if (local.exists) local.delete(); picked.copy(local); content = local.textSync(); }
      catch { try { content = picked.textSync(); } catch {} }
      try { if (local.exists) local.delete(); } catch {}
      if (!content) {
        dialog('Could not read that file', 'Reading a picked file is blocked in Expo Go — it works in the installed app. For now, copy your backup and use "Paste from clipboard".', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Paste from clipboard', onPress: restoreFromClipboard },
        ]);
        return;
      }
      applyRestore(content);
    } catch (e: any) {
      dialog('Restore failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // "Restore data" lets the user choose where their backup lives.
  const importData = () => {
    dialog('Restore backup', 'Where is your backup?', [
      { text: 'Pick a file', onPress: restoreFromFile },
      { text: 'Paste from clipboard', onPress: restoreFromClipboard },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const Row = ({ icon, label, value, onPress, danger }: any) => (
    <PressableScale onPress={onPress ?? (() => {})} style={styles.setRow}>
      <View style={[styles.setIc, { backgroundColor: tint(danger ? C.danger : C.primary, '18') }]}>
        <Ionicons name={icon} size={18} color={danger ? C.danger : C.primary} />
      </View>
      <Text style={[styles.setLabel, danger && { color: C.danger }]}>{label}</Text>
      {value ? <Text style={styles.setValue}>{value}</Text> : null}
      {onPress && !value ? <Ionicons name="chevron-forward" size={18} color={C.faint} /> : null}
    </PressableScale>
  );

  return (
    <>
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>Profile</Text>
      <Card style={{ paddingVertical: 6 }}>
        <Row icon="cash-outline" label="Monthly income" value={state.income > 0 ? `RM${money(state.income)}` : 'Not set'} onPress={openIncome} />
        <View style={styles.setDivider} />
        <Row icon="time-outline" label="Income history" value={state.incomeHistory.length ? `${state.incomeHistory.length} change${state.incomeHistory.length === 1 ? '' : 's'}` : 'None yet'} onPress={() => setHistOpen(true)} />
        <View style={styles.setDivider} />
        <Row icon="globe-outline" label="Currency" value="Ringgit (RM)" />
        <View style={styles.setDivider} />
        <Row icon="information-circle-outline" label="Budget Planner" value="v1.0" />
      </Card>

      <Card style={{ paddingVertical: 14, marginTop: 16 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted, marginBottom: 10, marginLeft: 2, letterSpacing: 0.5 }}>APPEARANCE</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['system', 'light', 'dark'] as const).map((m) => {
            const on = mode === m;
            const lbl = m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark';
            const ic = m === 'system' ? 'phone-portrait-outline' : m === 'light' ? 'sunny-outline' : 'moon-outline';
            return (
              <PressableScale key={m} onPress={() => setMode(m)} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: on ? C.primary : C.primarySoft }}>
                <Ionicons name={ic as any} size={18} color={on ? C.onPrimary : C.primary} />
                <Text style={{ marginTop: 5, fontSize: 12.5, fontWeight: '700', color: on ? C.onPrimary : C.inkSoft }}>{lbl}</Text>
              </PressableScale>
            );
          })}
        </View>
      </Card>
      <Card style={{ paddingVertical: 10, marginTop: 16 }}>
        <View style={styles.setRow}>
          <View style={[styles.setIc, { backgroundColor: tint(C.positive, '18') }]}>
            <Ionicons name="sparkles-outline" size={18} color={C.positive} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.setLabel}>Auto-save leftover</Text>
            <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '600', marginTop: 1 }}>At month-end, sweep what's left into Savings</Text>
          </View>
          <Switch
            value={state.sweepEnabled}
            onValueChange={(v) => dispatch({ type: 'setSweepEnabled', value: v })}
            trackColor={{ true: C.primary, false: C.line }}
            thumbColor="#fff"
          />
        </View>
      </Card>
      <Card style={{ paddingVertical: 6, marginTop: 16 }}>
        <Row icon="cloud-upload-outline" label="Back up data" onPress={exportData} />
        <View style={styles.setDivider} />
        <Row icon="cloud-download-outline" label="Restore data" onPress={importData} />
      </Card>
      <Card style={{ paddingVertical: 6, marginTop: 16 }}>
        <Row icon="trash-outline" label="Reset all data" onPress={confirmReset} danger />
      </Card>
      <Text style={styles.footNote}>Your data lives only on this phone.</Text>
    </ScrollView>
    <IncomeHistorySheet visible={histOpen} onClose={() => setHistOpen(false)} />
    </>
  );
}

/* ───────────────────────── sheets ───────────────────────── */
// Backdrop fades in place; only the sheet slides up. Lifts above the keyboard
// and scrolls internally so the field you're typing is never covered.
function SheetShell({ visible, onClose, children }: any) {
  const [mounted, setMounted] = useState(visible);
  const [kb, setKb] = useState(0);
  // Reanimated shared values drive the sheet on the UI thread (no JS-thread jank):
  const progress = useSharedValue(0); // 0 = offscreen/closed, 1 = fully open
  const dragY = useSharedValue(0);    // live downward drag offset
  const sheetH = useSharedValue(WIN); // measured sheet height = how far to slide it off
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEvt, (e) => setKb(e.endCoordinates?.height ?? 0));
    const h = Keyboard.addListener(hideEvt, () => setKb(0));
    return () => { s.remove(); h.remove(); };
  }, []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      dragY.value = 0;
      progress.value = withTiming(1, { duration: 280, easing: REasing.out(REasing.cubic) });
    } else if (mounted) {
      progress.value = withTiming(0, { duration: 200, easing: REasing.in(REasing.cubic) }, (fin) => {
        if (fin) runOnJS(setMounted)(false);
      });
    }
  }, [visible]);

  const requestClose = () => { Keyboard.dismiss(); closeRef.current(); };

  // Drag the handle down to dismiss; a small drag springs back. The whole gesture
  // runs on the UI thread via gesture-handler + Reanimated worklets, so it tracks
  // the finger at the display's refresh rate even when JS is busy.
  const dragGesture = Gesture.Pan()
    .activeOffsetY(8)
    .onUpdate((e) => {
      'worklet';
      dragY.value = e.translationY > 0 ? e.translationY : 0;
    })
    .onEnd((e) => {
      'worklet';
      if (e.translationY > 120 || e.velocityY > 800) runOnJS(requestClose)();
      else dragY.value = withSpring(0, { damping: 20, stiffness: 220, mass: 0.6 });
    });

  const sheetStyle = useAnimatedStyle(() => {
    const travel = sheetH.value || WIN;
    return { transform: [{ translateY: (1 - progress.value) * travel + dragY.value }] };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  if (!mounted) return null;

  const maxH = kb > 0 ? WIN - kb - TOP - 8 : Math.round(WIN * 0.9);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* A RN Modal is a separate native root, so gestures inside it need their own GH root. */}
      <GestureHandlerRootView style={styles.flex}>
        <Reanimated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={styles.flex} onPress={requestClose} />
        </Reanimated.View>
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <Reanimated.View
            onLayout={(e) => { sheetH.value = e.nativeEvent.layout.height; }}
            style={[styles.sheet, { marginBottom: kb, maxHeight: maxH }, sheetStyle]}
          >
            <GestureDetector gesture={dragGesture}>
              <View style={styles.handleZone}>
                <View style={styles.handle} />
              </View>
            </GestureDetector>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              bounces={false}
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: 6 }}
            >
              {children}
            </ScrollView>
          </Reanimated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// Income history — review / add / edit / delete dated income changes.
function IncomeHistorySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [editMonth, setEditMonth] = useState<number | null>(null); // original month being edited; null = new
  const [month, setMonth] = useState(monthKey(Date.now()));        // effective-from month for the form
  const [mode, setMode] = useState<'net' | 'gross'>('net');
  const [val, setVal] = useState('');
  const [tax, setTax] = useState('');
  const [pickOpen, setPickOpen] = useState(false);

  const resetForm = () => { setEditMonth(null); setMonth(monthKey(Date.now())); setMode('net'); setVal(''); setTax(''); };
  useEffect(() => { if (visible) resetForm(); }, [visible]);

  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const bd = calcSalary(num(val), num(tax));
  const net = mode === 'gross' ? bd.net : num(val);
  const gross = mode === 'gross' ? bd.gross : 0;
  const canSave = net > 0;

  const entries = [...state.incomeHistory].sort((a, b) => b.month - a.month); // newest first
  const mLabel = (m: number) => `${MONTHS[((m % 12) + 12) % 12]} ${Math.floor(m / 12)}`;

  const loadEntry = (e: { month: number; income: number; grossSalary: number }) => {
    setEditMonth(e.month);
    setMonth(e.month);
    if (e.grossSalary > 0) { setMode('gross'); setVal(String(e.grossSalary / 100)); }
    else { setMode('net'); setVal(String(e.income / 100)); }
    setTax('');
  };

  const save = () => {
    if (!canSave) return;
    if (editMonth != null) dispatch({ type: 'updateIncomeEntry', oldMonth: editMonth, month, income: net, grossSalary: gross });
    else dispatch({ type: 'setSalary', month, gross, net });
    resetForm();
  };

  const removeEntry = (m: number) =>
    dialog('Delete this income change?', `${mLabel(m)} will be removed. Months that relied on it fall back to the previous change.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { if (editMonth === m) resetForm(); dispatch({ type: 'deleteIncomeEntry', month: m }); } },
    ]);

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Income history</Text>
      <Text style={styles.sheetSub}>Each change applies from its month onward. Earlier months keep what they had.</Text>

      {entries.length > 0 ? (
        <View style={{ marginTop: 14, gap: 8 }}>
          {entries.map((e) => {
            const on = editMonth === e.month;
            return (
              <View key={e.month} style={[styles.histRow, on && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}>
                <Pressable onPress={() => loadEntry(e)} style={{ flex: 1 }}>
                  <Text style={styles.histMonth}>{mLabel(e.month)}</Text>
                  <Text style={styles.histSub}>{e.grossSalary > 0 ? `from RM${money(e.grossSalary)} gross` : 'take-home'}</Text>
                </Pressable>
                <Text style={styles.histAmt}>RM{money(e.income)}</Text>
                <Pressable onPress={() => loadEntry(e)} hitSlop={8} style={styles.histIconBtn}>
                  <Ionicons name="pencil" size={15} color={C.primary} />
                </Pressable>
                <Pressable onPress={() => removeEntry(e.month)} hitSlop={8} style={styles.histIconBtn}>
                  <Ionicons name="trash-outline" size={15} color={C.danger} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, marginTop: 14 }}>No income changes recorded yet.</Text>
      )}

      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 18 }} />

      <Text style={{ fontSize: 14.5, fontWeight: '800', color: C.ink }}>{editMonth != null ? `Editing ${mLabel(editMonth)}` : 'Add a change'}</Text>

      <Text style={styles.fieldLabel}>Effective from</Text>
      <Pressable onPress={() => setPickOpen(true)} style={[styles.field, { justifyContent: 'space-between' }]}>
        <Text style={{ color: C.ink, fontWeight: '700' }}>{mLabel(month)}</Text>
        <Ionicons name="calendar-outline" size={16} color={C.primary} />
      </Pressable>

      <View style={[styles.seg, { marginTop: 14 }]}>
        {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
          <Pressable key={m} style={styles.segItem} onPress={() => setMode(m)}>
            {mode === m ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>{mode === 'gross' ? 'Full (gross) salary' : 'Monthly take-home'}</Text>
      <AmountField value={val} onChangeText={setVal} label="Amount" />

      {mode === 'gross' ? (
        <>
          <Text style={styles.fieldLabel}>Income tax / PCB · optional</Text>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Net each month</Text>
            <Text style={{ fontSize: 16, fontWeight: '800', color: C.positive }}>RM{money(bd.net)}</Text>
          </View>
        </>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <GButton label={editMonth != null ? 'Update change' : 'Add change'} icon="checkmark" onPress={save} disabled={!canSave} />
      </View>
      {editMonth != null ? (
        <Pressable onPress={resetForm} style={{ alignSelf: 'center', marginTop: 12 }}>
          <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>+ Add a new change instead</Text>
        </Pressable>
      ) : null}

      <MonthPickerSheet visible={pickOpen} month={month} onClose={() => setPickOpen(false)} onPick={(m) => { setPickOpen(false); setMonth(m); }} />
    </SheetShell>
  );
}

function IncomeSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const [mode, setMode] = useState<'net' | 'gross'>('net');
  const [val, setVal] = useState('');   // net (net mode) or gross (gross mode)
  const [tax, setTax] = useState('');   // optional monthly PCB

  useEffect(() => {
    if (visible) {
      const isGross = state.grossSalary > 0;
      setMode(isGross ? 'gross' : 'net');
      setVal(isGross ? String(state.grossSalary / 100) : state.income ? String(state.income / 100) : '');
      setTax('');
    }
  }, [visible]);

  const num = (s: string) => Math.round((parseFloat(s.replace(/,/g, '')) || 0) * 100); // → sen
  const bd = calcSalary(num(val), num(tax));

  const save = () => {
    if (mode === 'gross') dispatch({ type: 'setSalary', month: monthKey(Date.now()), gross: bd.gross, net: bd.net });
    else dispatch({ type: 'setSalary', month: monthKey(Date.now()), gross: 0, net: num(val) });
    onClose();
  };

  const Line = ({ label, sub, amount }: { label: string; sub?: string; amount: string }) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 11 }}>
      <Text style={{ fontSize: 13.5, color: C.inkSoft, fontWeight: '600' }}>
        {label}{sub ? <Text style={{ color: C.faint }}>  {sub}</Text> : null}
      </Text>
      <Text style={{ fontSize: 14, color: C.ink, fontWeight: '700' }}>{amount}</Text>
    </View>
  );

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Monthly income</Text>
      <Text style={styles.sheetSub}>
        {mode === 'gross'
          ? 'Enter your full salary — EPF, SOCSO & EIS come off automatically.'
          : 'Your take-home pay each month.'}
      </Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
          <Pressable key={m} style={styles.segItem} onPress={() => setMode(m)}>
            {mode === m ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}>
                <Text style={styles.segIdleT}>{label}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      <AmountField big value={val} onChangeText={setVal} label="Monthly income" />
      <Text style={{ textAlign: 'center', color: C.muted, fontSize: 12.5, fontWeight: '600', marginTop: 4 }}>
        {mode === 'gross' ? 'Full (gross) monthly salary' : 'Monthly take-home pay'}
      </Text>

      {mode === 'gross' ? (
        <>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" suffix="tax / PCB · optional" />

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 16, marginTop: 16 }}>
            <Line label="EPF" sub="11%" amount={`– RM${money(bd.epf)}`} />
            <Line label="SOCSO" sub="0.5%" amount={`– RM${money(bd.socso)}`} />
            <Line label="EIS" sub="0.2%" amount={`– RM${money(bd.eis)}`} />
            {bd.tax > 0 ? <Line label="Income tax (PCB)" amount={`– RM${money(bd.tax)}`} /> : null}
            <View style={{ height: 1, backgroundColor: C.line, marginTop: 3, marginBottom: 13 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: C.ink }}>Net take-home</Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: C.primary }}>RM{money(bd.net)}</Text>
            </View>
          </View>
          <Text style={{ color: C.faint, fontSize: 11.5, fontWeight: '600', marginTop: 10, lineHeight: 17 }}>
            For employees under 60. EPF/SOCSO/EIS match your payslip within a couple of ringgit. Income tax (PCB) depends on your reliefs — add it from your payslip if you have any.
          </Text>
        </>
      ) : null}

      <View style={{ marginTop: 20 }}>
        <GButton
          label={mode === 'gross' ? `Save · net RM${money(bd.net)}` : 'Save income'}
          icon="checkmark"
          onPress={save}
          disabled={num(val) <= 0}
        />
      </View>
    </SheetShell>
  );
}

function CategorySheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.categories.find((c) => c.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [icon, setIcon] = useState(ICONS[0]);
  const [color, setColor] = useState<string>(PALETTE[0]);

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setBudget(editing ? String(editing.budget / 100) : '');
      setIcon(editing?.icon ?? ICONS[0]);
      setColor(editing?.color ?? PALETTE[0]);
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const save = () => {
    if (!nameOk) return;
    const b = parseNonNeg(budget);
    if (editing) dispatch({ type: 'updateCategory', id: editing.id, patch: { name: name.trim(), budget: b, icon, color } });
    else dispatch({ type: 'addCategory', category: { id: newId(), name: name.trim(), budget: b, icon, color } });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog(
      'Delete category?',
      `"${editing.name}" will be removed. Its transactions are kept but become uncategorized.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteCategory', id: editing.id }); onClose(); } },
      ]
    );
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit category' : 'New category'}</Text>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Groceries" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Monthly budget</Text>
      <AmountField value={budget} onChangeText={setBudget} label="Monthly budget" />

      <Text style={styles.fieldLabel}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {ICONS.map((ic) => (
          <Pressable key={ic} onPress={() => setIcon(ic)} style={[styles.iconPick, icon === ic && { borderColor: color, backgroundColor: tint(color, '1A') }]}>
            <MaterialCommunityIcons name={ic as any} size={24} color={icon === ic ? color : C.inkSoft} />
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.fieldLabel}>Color</Text>
      <View style={styles.swatchRow}>
        {PALETTE.map((p) => (
          <Pressable key={p} onPress={() => setColor(p)} style={[styles.swatch, { backgroundColor: p }, color === p && styles.swatchOn]} />
        ))}
      </View>

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save changes' : 'Create category'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete category</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

/* ───────────────────────── goals ───────────────────────── */
// Add savings to a goal for the selected month — reduces that month's left-to-spend.
function ContributeSheet({ goalId, month, onClose, openEdit }: { goalId: string | null; month: number; onClose: () => void; openEdit: (id: string) => void }) {
  const { state, dispatch } = useStore();
  const goal = state.goals.find((g) => g.id === goalId);
  const [amt, setAmt] = useState('');
  useEffect(() => { if (goalId) setAmt(''); }, [goalId]);
  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const amtSen = num(amt);
  const mLabel = `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
  const thisMo = goal ? savedInMonth(state, goal.id, month) : 0;
  const entries = goal ? state.savings.filter((e) => e.goalId === goal.id && e.month === month) : [];
  const remaining = goal && goal.monthlyTarget > 0 ? Math.max(0, goal.monthlyTarget - thisMo) : 0;
  const add = () => {
    if (!goal || amtSen <= 0) return;
    dispatch({ type: 'addSaving', entry: { id: newId(), goalId: goal.id, amount: amtSen, month } });
    setAmt('');
    Keyboard.dismiss();
  };
  return (
    <SheetShell visible={!!goalId} onClose={onClose}>
      {goal ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.goalIc, { backgroundColor: tint(goal.color, '22'), marginBottom: 0 }]}>
              <MaterialCommunityIcons name={goal.icon as any} size={22} color={goal.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{goal.name}</Text>
              <Text style={styles.sheetSub}>RM{money(goal.saved)} saved in total{goal.kind === 'sinking' ? ' · sinking fund' : ''}</Text>
            </View>
          </View>

          <View style={{ backgroundColor: C.bg, borderRadius: 16, padding: 16, marginTop: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', color: C.inkSoft, fontSize: 13 }}>{mLabel}</Text>
              <Text style={{ fontWeight: '800', color: C.ink, fontSize: 14 }}>
                RM{money(thisMo)}{goal.monthlyTarget > 0 ? ` / ${money(goal.monthlyTarget)}` : ''}
              </Text>
            </View>
            {goal.monthlyTarget > 0 ? (
              <View style={{ marginTop: 10 }}>
                <Bar pct={(thisMo / goal.monthlyTarget) * 100} color={goal.color} />
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600', marginTop: 6 }}>
                  {remaining > 0 ? `RM${money(remaining)} to reach this month's goal` : "This month's goal reached!"}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.fieldLabel}>Add savings for {mLabel}</Text>
          <AmountField value={amt} onChangeText={setAmt} label="Add savings" />
          {remaining > 0 ? (
            <Pressable onPress={() => setAmt(String(remaining / 100))} style={{ alignSelf: 'flex-start', marginTop: 8 }}>
              <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13 }}>Fill RM{money(remaining)} to hit this month's goal</Text>
            </Pressable>
          ) : null}

          <View style={{ marginTop: 16 }}>
            <GButton label="Add to savings" icon="add" onPress={add} disabled={amtSen <= 0} />
          </View>

          {entries.length > 0 ? (
            <>
              <Text style={styles.fieldLabel}>This month's contributions</Text>
              {entries.map((e) => (
                <View key={e.id} style={[styles.histRow, { marginBottom: 8 }]}>
                  <Text style={{ flex: 1, color: C.ink, fontWeight: '700' }}>RM{money(e.amount)}</Text>
                  <Pressable onPress={() => dispatch({ type: 'deleteSaving', id: e.id })} hitSlop={8} style={styles.histIconBtn}>
                    <Ionicons name="trash-outline" size={15} color={C.danger} />
                  </Pressable>
                </View>
              ))}
            </>
          ) : null}

          <Pressable onPress={() => openEdit(goal.id)} style={{ alignSelf: 'center', marginTop: 16 }}>
            <Text style={{ color: C.primary, fontWeight: '700', fontSize: 13.5 }}>Edit goal settings</Text>
          </Pressable>
        </>
      ) : null}
    </SheetShell>
  );
}

/* ───────────────────────── goals ───────────────────────── */
function GoalSheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.goals.find((g) => g.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [monthly, setMonthly] = useState('');
  const [icon, setIcon] = useState('piggy-bank');
  const [color, setColor] = useState<string>(PALETTE[5]);
  const [kind, setKind] = useState<'savings' | 'sinking'>('savings');

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setTarget(editing ? String(editing.target / 100) : '');
      setSaved(editing ? String(editing.saved / 100) : '');
      setMonthly(editing && editing.monthlyTarget ? String(editing.monthlyTarget / 100) : '');
      setIcon(editing?.icon ?? 'piggy-bank');
      setColor(editing?.color ?? PALETTE[5]);
      setKind(editing?.kind ?? 'savings');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const targetSen = parseNonNeg(target); // 0 = open-ended goal (no fixed target)
  const save = () => {
    if (!nameOk) return;
    const savedSen = parseNonNeg(saved);
    const monthlySen = parseNonNeg(monthly) || 0;
    if (editing) dispatch({ type: 'updateGoal', id: editing.id, patch: { name: name.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind } });
    else dispatch({ type: 'addGoal', goal: { id: newId(), name: name.trim(), target: targetSen, monthlyTarget: monthlySen, saved: savedSen, icon, color, kind } });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog('Delete goal?', `"${editing.name}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteGoal', id: editing.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit goal' : 'New goal'}</Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {([['savings', 'Savings'], ['sinking', 'Sinking fund']] as const).map(([k, label]) => (
          <Pressable key={k} style={styles.segItem} onPress={() => setKind(k)}>
            {kind === k ? (
              <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{label}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Emergency Fund" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />
      {name.trim().length > 40 ? <Text style={styles.errText}>Keep the name under 40 characters.</Text> : null}

      <Text style={styles.fieldLabel}>Target · optional</Text>
      <AmountField value={target} onChangeText={setTarget} label="Target amount" />

      <Text style={styles.fieldLabel}>Monthly goal · how much to save each month</Text>
      <AmountField value={monthly} onChangeText={setMonthly} label="Monthly goal" />

      <Text style={styles.fieldLabel}>Saved so far</Text>
      <AmountField value={saved} onChangeText={setSaved} label="Saved so far" />

      <Text style={styles.fieldLabel}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
        {ICONS.map((ic) => (
          <Pressable key={ic} onPress={() => setIcon(ic)} style={[styles.iconPick, icon === ic && { borderColor: color, backgroundColor: tint(color, '1A') }]}>
            <MaterialCommunityIcons name={ic as any} size={24} color={icon === ic ? color : C.inkSoft} />
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.fieldLabel}>Color</Text>
      <View style={styles.swatchRow}>
        {PALETTE.map((p) => (
          <Pressable key={p} onPress={() => setColor(p)} style={[styles.swatch, { backgroundColor: p }, color === p && styles.swatchOn]} />
        ))}
      </View>

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save goal' : 'Create goal'} icon="checkmark" onPress={save} disabled={!nameOk} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete goal</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

/* ───────────────────────── recurring ───────────────────────── */
function RecurringSheet({ sheet, onClose }: { sheet: { open: boolean; editId?: string }; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const editing = sheet.editId ? state.recurring.find((r) => r.id === sheet.editId) : null;
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [day, setDay] = useState('1');
  const [salMode, setSalMode] = useState<'net' | 'gross'>('net');
  const [tax, setTax] = useState('');

  useEffect(() => {
    if (sheet.open) {
      setName(editing?.name ?? '');
      setAmount(editing ? String(editing.amount / 100) : '');
      setType(editing?.type ?? 'expense');
      setCatId(editing?.categoryId ?? null);
      setDay(editing ? String(editing.dayOfMonth) : '1');
      setSalMode('net');
      setTax('');
    }
  }, [sheet.open]);

  const nameOk = name.trim().length > 0 && name.trim().length <= 40;
  const num = (s: string) => Math.round((parseFloat((s || '').replace(/,/g, '')) || 0) * 100);
  const isGrossIncome = type === 'income' && salMode === 'gross';
  const bd = calcSalary(num(amount), num(tax));
  const amtSen = isGrossIncome ? (num(amount) > 0 ? bd.net : null) : parseMoney(amount);
  const dayNum = Math.min(28, Math.max(1, Math.round(parseFloat(day) || 1)));
  const save = () => {
    if (!nameOk || amtSen == null) return;
    const patch = { name: name.trim(), amount: amtSen, type, categoryId: type === 'expense' ? catId : null, dayOfMonth: dayNum };
    if (editing) dispatch({ type: 'updateRecurring', id: editing.id, patch });
    else dispatch({ type: 'addRecurring', rule: { id: newId(), ...patch, lastPostedMonth: null } });
    onClose();
  };
  const remove = () => {
    if (!editing) return;
    dialog('Delete recurring?', `"${editing.name}" will stop auto-posting. Past transactions are kept.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteRecurring', id: editing.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={sheet.open} onClose={onClose}>
      <Text style={styles.sheetTitle}>{editing ? 'Edit recurring' : 'New recurring'}</Text>
      <Text style={styles.sheetSub}>Auto-added on its day each month.</Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {(['expense', 'income'] as const).map((tp) => (
          <Pressable key={tp} style={styles.segItem} onPress={() => setType(tp)}>
            {type === tp ? (
              <LinearGradient colors={tp === 'income' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{tp === 'income' ? 'Income' : 'Expense'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{tp === 'income' ? 'Income' : 'Expense'}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      {type === 'income' ? (
        <View style={[styles.seg, { marginTop: 10 }]}>
          {([['net', 'Take-home'], ['gross', 'Full salary']] as const).map(([m, label]) => (
            <Pressable key={m} style={styles.segItem} onPress={() => setSalMode(m)}>
              {salMode === m ? (
                <LinearGradient colors={G.positive} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                  <Text style={styles.segActiveT}>{label}</Text>
                </LinearGradient>
              ) : (
                <View style={styles.segIdle}><Text style={styles.segIdleT}>{label}</Text></View>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.fieldLabel}>Name</Text>
      <TextInput value={name} onChangeText={setName} placeholder="e.g. Rent" placeholderTextColor={C.faint} style={styles.field} maxLength={48} />

      <Text style={styles.fieldLabel}>{isGrossIncome ? 'Full (gross) salary' : 'Amount'}</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />

      {isGrossIncome ? (
        <>
          <Text style={styles.fieldLabel}>Income tax / PCB · optional</Text>
          <AmountField value={tax} onChangeText={setTax} label="Income tax / PCB" />
          <View style={{ backgroundColor: C.bg, borderRadius: 14, padding: 14, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: C.inkSoft, fontWeight: '600', fontSize: 13 }}>EPF · SOCSO · EIS{bd.tax > 0 ? ' · tax' : ''}</Text>
              <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13 }}>– RM{money(bd.epf + bd.socso + bd.eis + bd.tax)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: C.ink }}>Net each month</Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: C.positive }}>RM{money(bd.net)}</Text>
            </View>
          </View>
        </>
      ) : null}

      {type === 'expense' ? (
        <>
          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
            {state.categories.map((c) => {
              const on = catId === c.id;
              return (
                <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                  <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                  <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
                </Pressable>
              );
            })}
            {state.categories.length === 0 ? (
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, alignSelf: 'center' }}>No categories yet</Text>
            ) : null}
          </ScrollView>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Day of month (1–28)</Text>
      <View style={styles.field}>
        <TextInput value={day} onChangeText={setDay} keyboardType="numeric" placeholder="1" placeholderTextColor={C.faint} style={styles.fieldInline} maxLength={2} />
      </View>

      <View style={{ marginTop: 22 }}>
        <GButton label={editing ? 'Save recurring' : 'Create recurring'} icon="checkmark" onPress={save} disabled={!nameOk || amtSen == null} />
      </View>
      {editing ? (
        <Pressable onPress={remove} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={18} color={C.danger} />
          <Text style={styles.deleteT}>Delete recurring</Text>
        </Pressable>
      ) : null}
    </SheetShell>
  );
}

/* ───────────────────────── transactions ───────────────────────── */
function TransactionsScreen({ go, openTxn }: any) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nameOf = (id: string | null) => state.categories.find((c) => c.id === id)?.name ?? '';
    return state.transactions.filter((t) => {
      if (filter !== 'all' && t.type !== filter) return false;
      if (!q) return true;
      return (t.note + ' ' + nameOf(t.categoryId)).toLowerCase().includes(q);
    });
  }, [state.transactions, state.categories, query, filter]);
  const del = (t: Txn) =>
    dialog(
      'Delete transaction?',
      `${t.type === 'income' ? '+' : '-'}RM${money(t.amount)}${t.note ? ' · ' + t.note : ''}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => dispatch({ type: 'deleteTransaction', id: t.id }) },
      ]
    );
  // group the (filtered) records by day, newest first, with per-day income/expense totals
  const days = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => b.date - a.date);
    const groups: { key: string; ts: number; items: Txn[]; income: number; expense: number }[] = [];
    const idx: Record<string, number> = {};
    for (const t of sorted) {
      const d = new Date(t.date);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (idx[key] == null) { idx[key] = groups.length; groups.push({ key, ts: t.date, items: [], income: 0, expense: 0 }); }
      const g = groups[idx[key]];
      g.items.push(t);
      if (t.type === 'income') g.income += t.amount; else g.expense += t.amount;
    }
    return groups;
  }, [filtered]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggleDay = (key: string) => { tick(); setCollapsed((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; }); };
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayLabel = (ts: number) => {
    const d = new Date(ts); const now = new Date();
    const same = (a: Date, b: Date) => a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    const yest = new Date(now); yest.setDate(now.getDate() - 1);
    if (same(d, now)) return 'Today';
    if (same(d, yest)) return 'Yesterday';
    return `${WD[d.getDay()]}, ${d.getDate()} ${SHORT[d.getMonth()]}`;
  };
  const allCollapsed = days.length > 0 && days.every((d) => collapsed.has(d.key));
  const toggleAll = () => setCollapsed(allCollapsed ? new Set<string>() : new Set(days.map((d) => d.key)));
  return (
    <View style={styles.flex}>
      <View style={styles.subHeader}>
        <Pressable onPress={() => go('home')} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color={C.ink} />
        </Pressable>
        <Text style={styles.subTitle}>All transactions</Text>
        {days.length > 0 ? (
          <Pressable onPress={toggleAll} hitSlop={12} style={styles.backBtn}>
            <MaterialCommunityIcons name={allCollapsed ? 'arrow-expand-vertical' : 'arrow-collapse-vertical'} size={20} color={C.primary} />
          </Pressable>
        ) : (
          <View style={{ width: 36 }} />
        )}
      </View>
      {state.transactions.length === 0 ? (
        <Card style={{ marginHorizontal: 18, paddingVertical: 8 }}>
          <EmptyState icon="receipt-outline" title="No transactions yet" sub="Income and expenses you log will appear here. Tap ＋ to add one." />
        </Card>
      ) : (
        <>
          <View style={styles.searchRow}>
            <Ionicons name="search" size={18} color={C.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search note or category"
              placeholderTextColor={C.faint}
              style={styles.searchInput}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={C.faint} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filterRow}>
            {(['all', 'expense', 'income'] as const).map((f) => (
              <Pressable key={f} onPress={() => setFilter(f)} style={[styles.filterChip, filter === f && styles.filterChipOn]}>
                <Text style={[styles.filterChipT, filter === f && { color: C.primary }]}>
                  {f === 'all' ? 'All' : f === 'expense' ? 'Expenses' : 'Income'}
                </Text>
              </Pressable>
            ))}
          </View>
          {filtered.length === 0 ? (
            <Text style={styles.subHint}>No matching transactions.</Text>
          ) : (
            <FlatList
              data={days}
              keyExtractor={(d) => d.key}
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 130 }}
              showsVerticalScrollIndicator={false}
              initialNumToRender={8}
              maxToRenderPerBatch={8}
              windowSize={11}
              removeClippedSubviews={Platform.OS === 'android'}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: g }) => {
                const open = !collapsed.has(g.key);
                const net = g.income - g.expense;
                const netColor = net > 0 ? C.positive : net < 0 ? C.inkSoft : C.muted;
                return (
                  <View style={{ marginBottom: 12 }}>
                    <Pressable onPress={() => toggleDay(g.key)} style={styles.dayHeader}>
                      <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={15} color={C.muted} />
                      <Text style={styles.dayHeaderT}>{dayLabel(g.ts)}</Text>
                      <Text style={styles.dayCount}>{g.items.length}</Text>
                      <View style={styles.flex} />
                      <Text style={[styles.daySum, { color: netColor }]}>{net > 0 ? '+' : net < 0 ? '−' : ''}RM{money(Math.abs(net))}</Text>
                    </Pressable>
                    {open ? (
                      <Card>
                        {g.items.map((t, i) => (
                          <View key={t.id}>
                            {i > 0 ? <View style={styles.txnSep} /> : null}
                            <Pressable onPress={() => openTxn(t.id)} onLongPress={() => del(t)} delayLongPress={280}>
                              <TxnRow t={t} categories={state.categories} />
                            </Pressable>
                          </View>
                        ))}
                      </Card>
                    ) : null}
                  </View>
                );
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

/* ───────────────────────── edit transaction ───────────────────────── */
function TxnSheet({ txnId, onClose }: { txnId: string | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const txn = txnId ? state.transactions.find((t) => t.id === txnId) : null;
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [catId, setCatId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState<number>(Date.now());

  useEffect(() => {
    if (txn) {
      setAmount(String(txn.amount / 100));
      setType(txn.type);
      setCatId(txn.categoryId);
      setNote(txn.note);
      setDate(txn.date);
    }
  }, [txnId]);

  const amt = parseMoney(amount);
  const save = () => {
    if (amt == null || !txn) return;
    dispatch({
      type: 'updateTransaction',
      id: txn.id,
      patch: { amount: amt, type, categoryId: type === 'expense' ? catId : null, note: note.trim(), date },
    });
    onClose();
  };
  const del = () => {
    if (!txn) return;
    dialog('Delete transaction?', `${type === 'income' ? '+' : '-'}RM${money(amt ?? txn.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { dispatch({ type: 'deleteTransaction', id: txn.id }); onClose(); } },
    ]);
  };

  return (
    <SheetShell visible={!!txnId} onClose={onClose}>
      <Text style={styles.sheetTitle}>Edit transaction</Text>

      <View style={[styles.seg, { marginTop: 16 }]}>
        {(['expense', 'income'] as const).map((tp) => (
          <Pressable key={tp} style={styles.segItem} onPress={() => setType(tp)}>
            {type === tp ? (
              <LinearGradient colors={tp === 'income' ? G.positive : G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segActive}>
                <Text style={styles.segActiveT}>{tp === 'income' ? 'Income' : 'Expense'}</Text>
              </LinearGradient>
            ) : (
              <View style={styles.segIdle}><Text style={styles.segIdleT}>{tp === 'income' ? 'Income' : 'Expense'}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.fieldLabel}>Amount</Text>
      <AmountField value={amount} onChangeText={setAmount} label="Amount" />
      {amount.length > 0 && amt == null ? <Text style={styles.errText}>Enter an amount greater than 0.</Text> : null}

      {type === 'expense' ? (
        <>
          <Text style={styles.fieldLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9, paddingVertical: 2 }} keyboardShouldPersistTaps="handled">
            {state.categories.map((c) => {
              const on = catId === c.id;
              return (
                <Pressable key={c.id} onPress={() => { tick(); setCatId(on ? null : c.id); }} style={[styles.chip, on && { borderColor: c.color, backgroundColor: tint(c.color, '1A') }]}>
                  <MaterialCommunityIcons name={c.icon as any} size={16} color={on ? c.color : C.inkSoft} />
                  <Text style={[styles.chipT, on && { color: c.color }]}>{c.name}</Text>
                </Pressable>
              );
            })}
            {state.categories.length === 0 ? (
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13, alignSelf: 'center' }}>No categories yet</Text>
            ) : null}
          </ScrollView>
        </>
      ) : null}

      <Text style={styles.fieldLabel}>Note</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={C.faint} style={styles.field} maxLength={80} />

      <Text style={styles.fieldLabel}>Date</Text>
      <DateField value={date} onChange={setDate} />

      <View style={{ marginTop: 22 }}>
        <GButton label="Save changes" icon="checkmark" onPress={save} disabled={amt == null} />
      </View>
      <Pressable onPress={del} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={18} color={C.danger} />
        <Text style={styles.deleteT}>Delete transaction</Text>
      </Pressable>
    </SheetShell>
  );
}

/* ───────────────────────── tab bar ───────────────────────── */
function TabBar({ tab, setTab }: { tab: string; setTab: (t: string) => void }) {
  const Tab = ({ name, icon, iconOn, label }: { name: string; icon: IconName; iconOn: IconName; label: string }) => {
    const on = tab === name;
    return (
      <Pressable style={styles.tab} onPress={() => { tick(); setTab(name); }}>
        <View style={[styles.tabIcon, on && { backgroundColor: C.primarySoft }]}>
          <Ionicons name={on ? iconOn : icon} size={22} color={on ? C.primary : C.faint} />
        </View>
        <Text style={[styles.tabT, { color: on ? C.primary : C.faint }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.tabbar}>
      <Tab name="home" icon="home-outline" iconOn="home" label="Home" />
      <Tab name="budget" icon="wallet-outline" iconOn="wallet" label="Budget" />
      <PressableScale onPress={() => setTab('add')}>
        <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.fab, shadow.md]}>
          <Ionicons name="add" size={28} color="#fff" />
        </LinearGradient>
      </PressableScale>
      <Tab name="insights" icon="stats-chart-outline" iconOn="stats-chart" label="Insights" />
      <Tab name="profile" icon="person-outline" iconOn="person" label="Profile" />
    </View>
  );
}

/* ───────────────────────── onboarding ───────────────────────── */
function WelcomeSheet({ visible, onClose, onSetup }: { visible: boolean; onClose: () => void; onSetup: () => void }) {
  return (
    <SheetShell visible={visible} onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        <View style={styles.welcomeIc}>
          <MaterialCommunityIcons name="wallet" size={30} color={C.primary} />
        </View>
        <Text style={styles.welcomeTitle}>Welcome to Budget Planner</Text>
        <Text style={styles.welcomeSub}>Give every ringgit a job — set your income, add categories, and log spending. It's all private and stored only on your phone.</Text>
      </View>
      <View style={{ marginTop: 22 }}>
        <GButton label="Set up my budget" icon="rocket-outline" onPress={onSetup} />
      </View>
      <Pressable onPress={onClose} style={{ paddingVertical: 14, alignItems: 'center' }}>
        <Text style={styles.welcomeSkip}>I'll explore on my own</Text>
      </Pressable>
    </SheetShell>
  );
}

/* ───────────────────────── custom dialog (replaces native Alert) ───────────────────────── */
type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
const DialogCtx = createContext<(title: string, message?: string, buttons?: DialogButton[]) => void>(() => {});
function useDialog() { return useContext(DialogCtx); }

// App-wide confirm/alert modal. Mirrors Alert.alert's (title, message, buttons) API so the
// call sites read the same, but renders our themed centered card instead of the OS popup.
function DialogProvider({ children }: { children: React.ReactNode }) {
  const [cfg, setCfg] = useState<{ title: string; message?: string; buttons: DialogButton[] } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (title: string, message?: string, buttons?: DialogButton[]) => {
    setCfg({ title, message, buttons: buttons && buttons.length ? buttons : [{ text: 'OK' }] });
    setOpen(true);
  };
  // Close, then run the action. We only hide (keep cfg) so the card keeps its content
  // through the fade-out; an action that opens another dialog re-opens with fresh cfg.
  const run = (b: DialogButton) => { setOpen(false); b.onPress?.(); };
  // A "dismiss" button is Cancel, or any plain button with no action (e.g. OK / Done).
  const isDismiss = (b: DialogButton) => b.style === 'cancel' || (!b.onPress && b.style !== 'destructive');
  const dismiss = () => run(cfg?.buttons.find(isDismiss) ?? { text: '' });
  // Real actions on top, the dismiss/Cancel option last.
  const ordered = cfg ? [...cfg.buttons.filter((b) => !isDismiss(b)), ...cfg.buttons.filter(isDismiss)] : [];
  // Two short buttons sit side by side (dismiss left, action right) like a standard
  // dialog; one button is full-width; 3+ (or long labels) stack so text stays readable.
  const row = ordered.length === 2 && ordered.every((b) => b.text.length <= 14);
  const lone = ordered.length === 1;
  const display = row ? [...ordered].reverse() : ordered;

  return (
    <DialogCtx.Provider value={show}>
      {children}
      <Modal visible={open} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
        <Pressable style={styles.centerBackdrop} onPress={dismiss}>
          <Pressable style={styles.centerCard} onPress={() => {}}>
            <Text style={styles.dialogTitle}>{cfg?.title}</Text>
            {cfg?.message ? <Text style={styles.dialogMsg}>{cfg.message}</Text> : null}
            <View style={row ? styles.dialogRow : styles.dialogBtns}>
              {display.map((b, i) => {
                const fx = row ? styles.flex : null;
                if (b.style === 'destructive') return (
                  <PressableScale key={i} onPress={() => run(b)} style={[styles.dialogBtn, styles.dialogDanger, fx]}>
                    <Text style={styles.dialogBtnT}>{b.text}</Text>
                  </PressableScale>
                );
                if (!isDismiss(b) || lone) return (
                  <PressableScale key={i} onPress={() => run(b)} style={fx}>
                    <LinearGradient colors={G.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dialogBtn}>
                      <Text style={styles.dialogBtnT}>{b.text}</Text>
                    </LinearGradient>
                  </PressableScale>
                );
                return (
                  <PressableScale key={i} onPress={() => run(b)} style={[styles.dialogBtn, styles.dialogNeutral, fx]}>
                    <Text style={styles.dialogNeutralT}>{b.text}</Text>
                  </PressableScale>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </DialogCtx.Provider>
  );
}

/* ───────────────────────── root ───────────────────────── */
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
      if (goalSheet.open) { setGoalSheet({ open: false }); return true; }
      if (recSheet.open) { setRecSheet({ open: false }); return true; }
      if (catSheet.open) { setCatSheet({ open: false }); return true; }
      if (incomeOpen) { setIncomeOpen(false); return true; }
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [welcome, txnId, goalSheet.open, recSheet.open, catSheet.open, incomeOpen, tab]);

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
      if (t.type === 'income') incByM.set(m, (incByM.get(m) || 0) + t.amount);
      else expByM.set(m, (expByM.get(m) || 0) + t.amount);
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
            <HomeScreen go={setTab} goBudget={goBudget} openIncome={openIncome} openCategory={openCategory} openGoal={openGoal} openTxn={setTxnId} month={month} setMonth={setMonth} />
          </View>
          <View key="budget" style={styles.flex}>
            <BudgetScreen openIncome={openIncome} openCategory={openCategory} openRecurring={openRecurring} openGoal={openGoal} month={month} jump={budgetJump} onJumped={() => setBudgetJump(null)} />
          </View>
          <View key="insights" style={styles.flex}>
            <InsightsScreen month={month} setMonth={setMonth} />
          </View>
          <View key="profile" style={styles.flex}>
            <ProfileScreen openIncome={openIncome} />
          </View>
        </PagerView>
        {tab === 'add' && <View style={styles.overlay}><AddScreen go={setTab} openCategory={openCategory} /></View>}
        {tab === 'transactions' && <View style={styles.overlay}><TransactionsScreen go={setTab} openTxn={setTxnId} /></View>}
      </View>
      <TabBar tab={tab} setTab={setTab} />
      <IncomeSheet visible={incomeOpen} onClose={() => setIncomeOpen(false)} />
      <CategorySheet sheet={catSheet} onClose={() => setCatSheet({ open: false })} />
      <GoalSheet sheet={goalSheet} onClose={() => setGoalSheet({ open: false })} />
      <RecurringSheet sheet={recSheet} onClose={() => setRecSheet({ open: false })} />
      <TxnSheet txnId={txnId} onClose={() => setTxnId(null)} />
      <WelcomeSheet visible={welcome} onClose={finishWelcome} onSetup={() => { finishWelcome(); openIncome(); }} />
    </View>
    </DialogProvider>
  );
}

// Catches any render-time crash so the app shows a recovery screen instead of a white screen.
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  reset = () => this.setState({ error: null });
  wipe = async () => {
    try { await AsyncStorage.clear(); } catch {}
    this.setState({ error: null });
  };
  render() {
    if (this.state.error) {
      return (
        <View style={styles.fallback}>
          <Ionicons name="alert-circle-outline" size={46} color={C.danger} />
          <Text style={styles.fallbackTitle}>Something went wrong</Text>
          <Text style={styles.fallbackSub}>The app hit an unexpected error. Try again — your saved data is safe.</Text>
          <View style={{ marginTop: 22, width: '100%' }}>
            <GButton label="Try again" icon="refresh" onPress={this.reset} />
          </View>
          <Pressable onPress={this.wipe} style={{ marginTop: 14 }}>
            <Text style={styles.fallbackReset}>Reset app data</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    IBMPlexSans_700Bold,
  });
  const [mode, setMode] = useState<ThemeMode>('system');
  const sys = useColorScheme();
  const scheme: 'light' | 'dark' = mode === 'system' ? (sys === 'dark' ? 'dark' : 'light') : mode;

  useEffect(() => {
    AsyncStorage.getItem('themeMode').then((m) => {
      if (m === 'light' || m === 'dark' || m === 'system') setMode(m);
    });
  }, []);
  useEffect(() => { AsyncStorage.setItem('themeMode', mode).catch(() => {}); }, [mode]);

  ensureScheme(scheme); // swap palette + rebuild styles when the scheme changes

  if (!fontsLoaded) return null;
  return (
    <ThemeCtx.Provider value={{ mode, setMode, scheme }}>
      <GestureHandlerRootView style={styles.flex}>
        <ErrorBoundary>
          <StoreProvider>
            {/* key remounts the tree so every screen re-skins instantly on theme change */}
            <Root key={scheme} />
          </StoreProvider>
        </ErrorBoundary>
      </GestureHandlerRootView>
    </ThemeCtx.Provider>
  );
}

/* ───────────────────────── styles ───────────────────────── */
const makeStyles = () => StyleSheet.create({
  app: { flex: 1, backgroundColor: C.bg, paddingTop: TOP },
  flex: { flex: 1 },
  hidden: { display: 'none' },
  scroll: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 130 },
  addPage: { flex: 1, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 84 },
  addMid: { flex: 1, justifyContent: 'center' },

  subHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, ...shadow.sm },
  subTitle: { fontSize: 17, fontWeight: '800', color: C.ink },
  subHint: { fontSize: 12, color: C.muted, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  txnSep: { height: 1, backgroundColor: C.line, marginLeft: 52 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 4 },
  dayHeaderT: { fontSize: 13.5, fontWeight: '800', color: C.ink, letterSpacing: 0.2 },
  dayCount: { fontSize: 11, fontWeight: '800', color: C.muted, backgroundColor: C.line, minWidth: 18, textAlign: 'center', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  daySum: { fontSize: 12.5, fontWeight: '800', marginLeft: 10, fontVariant: ['tabular-nums'] },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 18, marginHorizontal: 4 },
  hLabel: { fontSize: 13, color: C.muted, fontWeight: '600' },
  hTitle: { fontSize: 21, color: C.ink, fontWeight: '800', marginTop: 3, letterSpacing: -0.3 },
  avatar: { borderRadius: 16 },
  avatarFill: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  hero: { borderRadius: 28, padding: 24, overflow: 'hidden' },
  heroGlow: { position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.18)' },
  heroLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 42, fontWeight: '800', marginTop: 6, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  heroCur: { fontSize: 20, fontWeight: '700', color: 'rgba(255,255,255,0.88)' },
  heroWelcome: { color: 'rgba(255,255,255,0.94)', fontSize: 14.5, fontWeight: '500', marginTop: 8, lineHeight: 21 },
  heroTrack: { height: 8, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 999, marginTop: 20, marginBottom: 14, overflow: 'hidden' },
  heroFill: { height: '100%', backgroundColor: '#fff', borderRadius: 999 },
  heroLegend: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  heroStat: { flex: 1 },
  heroStatL: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600', marginBottom: 3 },
  heroStatV: { color: '#fff', fontSize: 15, fontWeight: '800' },

  quickRow: { flexDirection: 'row', gap: 16, marginTop: 16, paddingHorizontal: 2, paddingVertical: 2 },
  quick: { alignItems: 'center', width: 62 },
  dayNav: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  dayNavBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: C.primarySoft },
  dateHero: { alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  dateHeroTitle: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  dateHeroSubRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  dateHeroSub: { fontSize: 12.5, fontWeight: '600', color: C.muted },
  daySummary: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4 },
  daySummaryAmt: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  daySummaryCount: { fontSize: 12.5, color: C.muted, fontWeight: '700' },
  quickIc: { width: 58, height: 58, borderRadius: 18, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginBottom: 8, ...shadow.sm },
  quickT: { fontSize: 12, fontWeight: '700', color: C.inkSoft },

  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12, marginHorizontal: 4 },
  sectionT: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  sectionA: { fontSize: 13.5, color: C.primary, fontWeight: '700' },

  card: { backgroundColor: C.card, borderRadius: 22, padding: 18, ...shadow.sm },
  cardTitle: { fontSize: 15, fontWeight: '800', color: C.ink, marginBottom: 16 },

  catCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 15, marginBottom: 11 },
  catIc: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 9 },
  catName: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  catAmt: { fontSize: 13, fontWeight: '800', color: C.ink },
  catAmtSub: { color: C.muted, fontWeight: '600', fontSize: 12 },
  catFoot: { fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 8 },

  track: { backgroundColor: C.line, borderRadius: 999, overflow: 'hidden' },

  pageTitle: { fontSize: 24, fontWeight: '800', color: C.ink, marginVertical: 8, marginHorizontal: 4, letterSpacing: -0.4 },

  incomeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 20, padding: 16, marginTop: 6 },
  incomeIc: { width: 42, height: 42, borderRadius: 13, backgroundColor: C.positiveSoft, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  incomeLabel: { fontSize: 12.5, color: C.muted, fontWeight: '600' },
  incomeValue: { fontSize: 18, color: C.ink, fontWeight: '800', marginTop: 2 },

  assign: { borderRadius: 24, padding: 22, alignItems: 'center', marginTop: 14, overflow: 'hidden' },
  assignBig: { color: '#fff', fontSize: 32, fontWeight: '800', letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  assignLabel: { fontSize: 13, fontWeight: '600', marginTop: 4 },

  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 9 },
  rowL: { flexDirection: 'row', alignItems: 'center' },
  rowIc: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  rowName: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  pill: { backgroundColor: C.primarySoft, paddingVertical: 7, paddingHorizontal: 13, borderRadius: 11 },
  pillT: { color: C.primary, fontWeight: '800', fontSize: 13 },

  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 16, padding: 5, marginTop: 6, marginBottom: 8, ...shadow.sm },
  segItem: { flex: 1 },
  segActive: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  segActiveT: { color: '#fff', fontWeight: '800', fontSize: 14 },
  segIdle: { paddingVertical: 12, alignItems: 'center' },
  segIdleT: { color: C.muted, fontWeight: '800', fontSize: 14 },

  amountWrap: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', marginTop: 4, marginBottom: 2 },
  amountCur: { fontSize: 20, fontWeight: '700', color: C.muted, marginTop: 8, marginRight: 4 },
  amountNum: { fontSize: 46, fontWeight: '800', color: C.ink, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  amountSub: { textAlign: 'center', color: C.primary, fontWeight: '800', fontSize: 17, marginBottom: 8 },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 14 },
  chipAdd: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderColor: C.primarySoft, backgroundColor: C.primarySoft, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 14 },
  chipT: { fontSize: 13, fontWeight: '700', color: C.ink },

  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 4, marginTop: 14, marginBottom: 6, ...shadow.sm },
  noteInput: { flex: 1, fontSize: 14.5, color: C.ink, paddingVertical: 12, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginTop: 8, marginBottom: 4 },
  metaNote: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line },
  metaNoteInput: { flex: 1, fontSize: 13.5, color: C.ink, paddingVertical: 9, fontWeight: '600' },

  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 6 },
  key: { width: '23%', backgroundColor: C.card, paddingVertical: 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 7, borderWidth: 1, borderColor: C.line },
  keyOp: { backgroundColor: tint(C.primary, '12') },
  keyT: { fontSize: 22, fontWeight: '600', color: C.ink },
  calcBottom: { flexDirection: 'row', gap: 10 },
  calcClear: { width: '23%', backgroundColor: C.card, paddingVertical: 12, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line },
  calcClearT: { fontSize: 20, fontWeight: '700', color: C.muted },
  calcEq: { flex: 1, backgroundColor: C.primary, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  calcEqT: { fontSize: 24, fontWeight: '800', color: '#fff' },
  calcBackdrop: { flex: 1, backgroundColor: 'rgba(24,22,40,0.4)' },
  calcPanel: { backgroundColor: C.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 26 },
  calcHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  calcLabel: { fontSize: 13, fontWeight: '700', color: C.muted },
  calcDone: { fontSize: 15, fontWeight: '800', color: C.primary },
  calcExpr: { fontSize: 34, fontWeight: '800', color: C.ink, textAlign: 'right', letterSpacing: -1, marginTop: 8 },
  calcResult: { fontSize: 14, fontWeight: '700', color: C.primary, textAlign: 'right', minHeight: 18, marginBottom: 8 },

  gBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 18, paddingVertical: 17, paddingHorizontal: 28 },
  gBtnT: { color: '#fff', fontSize: 16, fontWeight: '800' },
  lightBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 20 },
  lightBtnT: { color: C.primary, fontSize: 15, fontWeight: '800' },

  empty: { alignItems: 'center', paddingVertical: 26, paddingHorizontal: 20 },
  emptyIc: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { fontSize: 16.5, fontWeight: '800', color: C.ink },
  emptySub: { fontSize: 13.5, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 6, lineHeight: 20 },

  stat: { borderRadius: 24, padding: 22, marginTop: 6, overflow: 'hidden' },
  statLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  statBig: { color: '#fff', fontSize: 34, fontWeight: '800', marginTop: 4, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  statSub: { color: 'rgba(255,255,255,0.82)', fontSize: 12.5, fontWeight: '600', marginTop: 4 },

  tcTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  tcName: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  tcAmt: { fontSize: 13.5, fontWeight: '800', color: C.ink },

  txnRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  txnIc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  recordCard: { backgroundColor: C.card, borderRadius: radii.lg, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 10 },
  txnName: { fontSize: 14, fontWeight: '700', color: C.ink },
  txnDate: { fontSize: 12, color: C.muted, fontWeight: '500', marginTop: 2 },
  txnAmt: { fontSize: 14.5, fontWeight: '800', fontVariant: ['tabular-nums'] },

  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 4 },
  setIc: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  setLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  setValue: { fontSize: 14, fontWeight: '700', color: C.muted },
  setDivider: { height: 1, backgroundColor: C.line, marginLeft: 55 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
  histMonth: { fontSize: 14, fontWeight: '800', color: C.ink },
  histSub: { fontSize: 11.5, fontWeight: '600', color: C.muted, marginTop: 1 },
  histAmt: { fontSize: 14.5, fontWeight: '800', color: C.ink },
  histIconBtn: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  savTotLabel: { fontSize: 11.5, fontWeight: '800', color: C.muted, letterSpacing: 0.4 },
  savTotDelta: { fontSize: 12.5, fontWeight: '800', color: C.positive },
  savTotBig: { fontSize: 30, fontWeight: '800', color: C.ink, marginTop: 2, letterSpacing: -0.5 },
  savBar: { flexDirection: 'row', height: 10, borderRadius: 6, overflow: 'hidden', marginTop: 12, backgroundColor: C.line },
  savLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  savLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '47%' },
  savLegendT: { fontSize: 12, fontWeight: '700', color: C.ink },
  footNote: { textAlign: 'center', color: C.faint, fontSize: 12, fontWeight: '600', marginTop: 22 },

  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,22,40,0.42)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 34 },
  handleZone: { alignItems: 'center', paddingTop: 4, paddingBottom: 2 },
  handle: { width: 42, height: 5, borderRadius: 999, backgroundColor: C.line, alignSelf: 'center', marginBottom: 18 },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: C.ink, letterSpacing: -0.3 },
  sheetSub: { fontSize: 13.5, color: C.muted, fontWeight: '500', marginTop: 4 },

  bigInput: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  bigInputCur: { fontSize: 24, fontWeight: '700', color: C.muted, marginRight: 6 },
  bigInputField: { fontSize: 44, fontWeight: '800', color: C.ink, minWidth: 120, textAlign: 'center', padding: 0, letterSpacing: -1 },

  fieldLabel: { fontSize: 12.5, fontWeight: '700', color: C.muted, marginTop: 18, marginBottom: 8 },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bg, borderRadius: 14, paddingHorizontal: 15, paddingVertical: 14, fontSize: 15, fontWeight: '600', color: C.ink },
  fieldInline: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink, padding: 0 },

  iconPick: { width: 50, height: 50, borderRadius: 15, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  swatchRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatch: { width: 34, height: 34, borderRadius: 999 },
  swatchOn: { borderWidth: 3, borderColor: '#fff', ...shadow.sm },

  deleteBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 15, marginTop: 6 },
  deleteT: { color: C.danger, fontWeight: '700', fontSize: 14.5 },
  errText: { color: C.danger, fontSize: 12, fontWeight: '600', marginTop: 6, marginLeft: 4 },
  fallback: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36 },
  fallbackTitle: { fontSize: 19, fontWeight: '800', color: C.ink, marginTop: 14 },
  fallbackSub: { fontSize: 14, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  fallbackReset: { color: C.danger, fontWeight: '700', fontSize: 14 },
  goalCard: { width: 158, backgroundColor: C.card, borderRadius: 20, padding: 16 },
  goalIc: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  goalName: { fontSize: 14, fontWeight: '700', color: C.ink },
  goalSub: { fontSize: 12.5, color: C.ink, fontWeight: '700', marginTop: 3 },
  goalPct: { fontSize: 11, fontWeight: '800', marginTop: 8 },
  recSub: { fontSize: 11.5, color: C.muted, fontWeight: '600', marginTop: 2 },
  monthBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2, marginBottom: 14 },
  monthBtn: { width: 34, height: 34, borderRadius: 11, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow.sm },
  monthLabel: { fontSize: 17, fontWeight: '800', color: C.ink, letterSpacing: -0.2 },
  monthLabelBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 4 },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, marginTop: 16, marginBottom: 14 },
  yearLabel: { fontSize: 17, fontWeight: '800', color: C.ink, minWidth: 70, textAlign: 'center' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  monthCell: { width: '23%', paddingVertical: 14, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', marginBottom: 10 },
  monthCellOn: { backgroundColor: C.primary },
  monthCellT: { fontSize: 13, fontWeight: '700', color: C.ink },
  centerBackdrop: { flex: 1, backgroundColor: 'rgba(24,22,40,0.45)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  centerCard: { width: '100%', maxWidth: 360, backgroundColor: C.card, borderRadius: 24, padding: 22, ...shadow.lg },
  dialogTitle: { fontSize: 19, fontWeight: '800', color: C.ink, letterSpacing: -0.3, textAlign: 'center' },
  dialogMsg: { fontSize: 14, color: C.inkSoft, fontWeight: '500', lineHeight: 20, textAlign: 'center', marginTop: 8 },
  dialogBtns: { marginTop: 22, gap: 10 },
  dialogRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
  dialogBtn: { borderRadius: radii.md, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  dialogBtnT: { color: '#fff', fontSize: 15, fontWeight: '800' },
  dialogDanger: { backgroundColor: C.danger },
  dialogNeutral: { backgroundColor: C.line },
  dialogNeutralT: { color: C.inkSoft, fontSize: 15, fontWeight: '800' },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  legendDot: { width: 10, height: 10, borderRadius: 3, marginRight: 9 },
  legendName: { flex: 1, fontSize: 12.5, fontWeight: '600', color: C.inkSoft },
  legendAmt: { fontSize: 12.5, fontWeight: '800', color: C.ink },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, marginHorizontal: 18, borderRadius: 14, paddingHorizontal: 14, ...shadow.sm },
  searchInput: { flex: 1, fontSize: 14.5, color: C.ink, fontWeight: '600', paddingVertical: 12 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginTop: 12, marginBottom: 10 },
  filterChip: { paddingVertical: 7, paddingHorizontal: 16, borderRadius: 999, backgroundColor: C.card, ...shadow.sm },
  filterChipOn: { backgroundColor: C.primarySoft },
  filterChipT: { fontSize: 13, fontWeight: '700', color: C.muted },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg },
  welcomeIc: { width: 64, height: 64, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  welcomeTitle: { fontSize: 20, fontWeight: '800', color: C.ink, textAlign: 'center' },
  welcomeSub: { fontSize: 14, color: C.muted, fontWeight: '500', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  welcomeSkip: { color: C.muted, fontWeight: '700', fontSize: 14 },

  tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 9, paddingBottom: Platform.OS === 'android' ? 14 : 28, paddingHorizontal: 10 },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { paddingHorizontal: 16, paddingVertical: 5, borderRadius: 12, marginBottom: 3 },
  tabT: { fontSize: 10, fontWeight: '700' },
  fab: { width: 58, height: 58, borderRadius: 19, alignItems: 'center', justifyContent: 'center', marginTop: -20 },
});

// ── Theme switching ──────────────────────────────────────────────────────
// Styles are rebuilt from the active palette and the tree is remounted (via a
// key on <Root>), so the whole app re-skins instantly when Appearance changes.
type ThemeMode = 'system' | 'light' | 'dark';
let styles = makeStyles();
let activeScheme: 'light' | 'dark' = 'dark';
function ensureScheme(s: 'light' | 'dark') {
  if (activeScheme !== s) {
    applyScheme(s);
    styles = makeStyles();
    activeScheme = s;
  }
}
const ThemeCtx = createContext<{ mode: ThemeMode; setMode: (m: ThemeMode) => void; scheme: 'light' | 'dark' }>({
  mode: 'system',
  setMode: () => {},
  scheme: 'dark',
});
