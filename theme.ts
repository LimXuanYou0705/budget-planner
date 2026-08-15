// Design system — single source of truth, now THEME-AWARE (light + dark).
// `colors` and `shadow` are swapped at runtime by applyScheme(); gradients are
// shared (they sit on colored surfaces). The app rebuilds styles + remounts on
// theme change, so every screen re-skins instantly.

type Palette = {
  bg: string; card: string; ink: string; inkSoft: string; muted: string; faint: string; line: string;
  primary: string; primaryDeep: string; primarySoft: string; onPrimary: string;
  positive: string; positiveSoft: string; danger: string; dangerSoft: string; warn: string;
  c1: string; c2: string; c3: string; c4: string; c5: string; c6: string; c7: string; c8: string;
};

const darkColors: Palette = {
  bg: '#0F172A', card: '#172033', ink: '#F8FAFC', inkSoft: '#AEB7C7',
  muted: '#7C8AA3', faint: '#3B4761', line: '#26304A',
  primary: '#3B82F6', primaryDeep: '#1E40AF', primarySoft: '#1B2B4D', onPrimary: '#FFFFFF',
  positive: '#10B981', positiveSoft: '#0E2A22', danger: '#F87171', dangerSoft: '#3A1B22', warn: '#FBBF24',
  c1: '#3B82F6', c2: '#10B981', c3: '#F59E0B', c4: '#FB7185',
  c5: '#22D3EE', c6: '#A3E635', c7: '#38BDF8', c8: '#FBBF24',
};

const lightColors: Palette = {
  bg: '#F4F6FB', card: '#FFFFFF', ink: '#0F172A', inkSoft: '#475569',
  muted: '#64748B', faint: '#94A3B8', line: '#E6EAF2',
  primary: '#2563EB', primaryDeep: '#1D4ED8', primarySoft: '#EAF1FF', onPrimary: '#FFFFFF',
  positive: '#059669', positiveSoft: '#E6F7F1', danger: '#DC2626', dangerSoft: '#FCEAEA', warn: '#D97706',
  c1: '#3B82F6', c2: '#10B981', c3: '#F59E0B', c4: '#FB7185',
  c5: '#22D3EE', c6: '#A3E635', c7: '#38BDF8', c8: '#FBBF24',
};

const darkShadow = {
  sm: { shadowColor: '#000000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  md: { shadowColor: '#000000', shadowOpacity: 0.4, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  lg: { shadowColor: '#000000', shadowOpacity: 0.5, shadowRadius: 32, shadowOffset: { width: 0, height: 16 }, elevation: 8 },
};

const lightShadow = {
  sm: { shadowColor: '#2563EB', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  md: { shadowColor: '#2563EB', shadowOpacity: 0.09, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  lg: { shadowColor: '#2563EB', shadowOpacity: 0.14, shadowRadius: 32, shadowOffset: { width: 0, height: 16 }, elevation: 8 },
};

// Active palette + elevation (mutable; swapped by applyScheme). Default: dark.
export let colors: Palette = darkColors;
export let shadow = darkShadow;

// Switch the active theme. App.tsx calls this then rebuilds styles + remounts.
export function applyScheme(scheme: 'light' | 'dark') {
  colors = scheme === 'dark' ? darkColors : lightColors;
  shadow = scheme === 'dark' ? darkShadow : lightShadow;
}

// Gradients live on colored surfaces, so they're shared across both themes.
export const gradient = {
  primary: ['#3B82F6', '#2563EB', '#1E40AF'] as const,
  positive: ['#34D399', '#10B981', '#059669'] as const,
  ink: ['#1F2A40', '#131B2E'] as const,
};

export const PALETTE = ['#3B82F6', '#10B981', '#F59E0B', '#FB7185', '#22D3EE', '#A3E635', '#38BDF8', '#FBBF24'];

// MaterialCommunityIcons names (rendered as colored vector icons).
// One pool for both category lists — spending first, then the ones that suit
// income — so nothing is off limits to either. A refund belongs in an income
// category and a bank fee in a spending one; the picker shouldn't decide that.
export const ICONS = [
  'cart', 'food', 'home', 'car', 'gas-station', 'lightbulb', 'cellphone', 'movie',
  'dumbbell', 'medical-bag', 'airplane', 'gift', 'tshirt-crew', 'coffee', 'piggy-bank', 'chart-line', 'school', 'parking',
  'cash-plus', 'account-cash', 'briefcase', 'laptop', 'hand-coin', 'cash-refund',
  'bank', 'trending-up', 'currency-usd', 'wallet-giftcard', 'sack', 'cash-multiple',
];

// Icons for the assets register — places money sits, rather than things you buy.
export const ASSET_ICONS = [
  'bank', 'wallet', 'cash', 'cash-multiple', 'credit-card', 'piggy-bank',
  'chart-line', 'safe', 'bitcoin', 'cellphone', 'home-city', 'briefcase',
];

export const radii = { sm: 12, md: 16, lg: 20, xl: 24, xxl: 28, pill: 999 };

// translucent tint of a solid color (append 2-digit alpha hex)
export const tint = (hex: string, alpha = '1A') => hex + alpha;

// Money is stored everywhere as integer sen (cents) to avoid float drift;
// money(sen) renders it as a Ringgit string with 2 decimals. Hermes-safe (no Intl).
export const money = (sen: number) => {
  const neg = sen < 0;
  const abs = Math.round(Math.abs(sen));
  const ringgit = Math.floor(abs / 100);
  const cents = abs % 100;
  const withSep = String(ringgit).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + withSep + '.' + String(cents).padStart(2, '0');
};

// format a raw typed numeric string for display (keeps a trailing ".")
export const formatTyped = (raw: string) => {
  if (!raw || raw === '.') return '0';
  const [i, d] = raw.split('.');
  const iFmt = (i || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return raw.includes('.') ? `${iFmt}.${d ?? ''}` : iFmt;
};
