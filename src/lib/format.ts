import React from 'react';
import { Platform, StatusBar as RNStatusBar, Dimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { colors as C } from '../../theme';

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
// first / last instant of a monthKey, for date-range bounds
const monthStartTs = (month: number) => new Date(Math.floor(month / 12), month % 12, 1).getTime();
const monthEndTs = (month: number) => new Date(Math.floor(month / 12), (month % 12) + 1, 0, 23, 59, 59, 999).getTime();
const monthLabel = (month: number) => `${MONTHS[month % 12]} ${Math.floor(month / 12)}`;
// local midnight of the day containing ts
const startOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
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

const tick = () => { Haptics.selectionAsync().catch(() => {}); };
const TABS = ['home', 'budget', 'insights', 'profile']; // swipeable pager order

const PAD_KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', 'del', '+'];

export {
  TOP, WIN, MONTHS, SHORT, fmtDate, greetNow, monthKey, monthStartTs, monthEndTs, monthLabel, startOfDay, MAX_RM,
  parseMoney, parseNonNeg, OPS, lastSeg, evalExpr, applyKey, fmtExpr,
  exprHasOp, tick, TABS, PAD_KEYS,
};
export type { IconName };
