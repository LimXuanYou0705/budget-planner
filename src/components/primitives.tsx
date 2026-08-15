import React, { useRef, useState, useEffect, memo } from 'react';
import { View, Text as RNText, Pressable, Animated, Easing, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, shadow, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { fmtDate, tick } from '../lib/format';
import { usePrivacy } from '../lib/privacy';
import { byType, typeColor } from '../lib/txnType';
import type { IconName } from '../lib/format';
import type { Category, Txn, AssetAccount, Goal } from '../../store';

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

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
function PressableScale({ children, onPress, style }: any) {
  const s = useRef(new Animated.Value(1)).current;
  // Scale + caller style live on the Pressable itself, so percentage widths
  // and flex (e.g. the number-pad keys at 31.5%) resolve against the real layout box.
  return (
    <AnimatedPressable
      // Haptic on press, not press-in. onPressIn fires the moment a finger lands,
      // before the gesture responder can tell a tap from the start of a scroll —
      // which made every swipe over a card buzz. onPress only fires once the
      // touch is released without becoming a scroll.
      onPress={() => { tick(); onPress?.(); }}
      onPressIn={() => { Animated.spring(s, { toValue: 0.96, useNativeDriver: true, speed: 60, bounciness: 0 }).start(); }}
      onPressOut={() => Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 50, bounciness: 7 }).start()}
      style={[style, { transform: [{ scale: s }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

function FadeInUp({ children, style }: any) {
  return <View style={style}>{children}</View>;
}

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

const TxnRow = memo(function TxnRow({ t, categories, showDate = true, accounts, goalOf }: { t: Txn; categories: Category[]; showDate?: boolean; accounts?: AssetAccount[]; goalOf?: Map<string, Goal> }) {
  const cat = categories.find((c) => c.id === t.categoryId);
  // The goal this row is half of, when it is one — a 'save' that set money aside
  // or an expense paid out of a fund. Passed in as a prebuilt lookup so a long
  // list doesn't search the savings for every row.
  const goal = goalOf?.get(t.id);
  // "where the money moved" — only rendered when the caller passes accounts
  const nameOf = (id: string | null) => (id ? accounts?.find((a) => a.id === id)?.name : undefined);
  const acct = accounts
    ? byType(t, {
        income: () => (nameOf(t.accountId) ? `into ${nameOf(t.accountId)}` : undefined),
        expense: () => (nameOf(t.accountId) ? `from ${nameOf(t.accountId)}` : undefined),
        transfer: () => (nameOf(t.accountId) || nameOf(t.toAccountId)
          ? `${nameOf(t.accountId) ?? '?'} → ${nameOf(t.toAccountId) ?? '?'}`
          : undefined),
        // "in", not "from": the money is set aside but still sitting there
        save: () => (nameOf(t.accountId) ? `held in ${nameOf(t.accountId)}` : undefined),
      })
    : undefined;
  // The icon takes the category's own colour where there is one; the AMOUNT
  // always takes the type's colour from typeColor, so red/green/grey/blue mean
  // the same thing here as they do in the type picker. A transfer carries no
  // sign — the money never left your hands. A save does, because it comes out of
  // what's left to spend, but it is blue rather than red: nothing was lost.
  const look = byType(t, {
    income: () => ({ color: C.positive, icon: 'cash-plus', title: 'Income', sign: '+' }),
    expense: () => ({ color: cat?.color ?? C.muted, icon: cat?.icon ?? 'shape-outline', title: cat?.name ?? 'Uncategorized', sign: '−' }),
    transfer: () => ({ color: C.inkSoft, icon: 'swap-horizontal', title: 'Transfer', sign: '' }),
    save: () => ({ color: C.primary, icon: 'piggy-bank-outline', title: 'Saved', sign: '−' }),
  });
  // under a day header the date is redundant — show just the note then
  const sub = showDate ? (t.note ? `${t.note} · ${fmtDate(t.date)}` : fmtDate(t.date)) : t.note;
  return (
    <View style={styles.txnRow}>
      <View style={[styles.txnIc, { backgroundColor: tint(look.color, '22') }]}>
        <MaterialCommunityIcons name={look.icon as any} size={18} color={look.color} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.txnName}>{look.title}</Text>
        {sub ? <Text style={styles.txnDate} numberOfLines={1}>{sub}</Text> : null}
        {/* columnGap only. A plain `gap` sets the ROW gap too, so once the goal
            and the account wrapped onto separate lines they sat 10px apart —
            far looser than the lines above them. */}
        {goal || acct ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 10, rowGap: 0, marginTop: 2, flexWrap: 'wrap' }}>
            {/* which goal the money went into, or came back out of */}
            {goal ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <MaterialCommunityIcons name={goal.icon as any} size={11} color={goal.color} />
                <Text style={[styles.txnDate, { marginTop: 0, color: goal.color }]} numberOfLines={1}>
                  {t.type === 'save' ? 'into' : 'from'} {goal.name}
                </Text>
              </View>
            ) : null}
            {acct ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="wallet-outline" size={11} color={C.faint} />
                <Text style={[styles.txnDate, { marginTop: 0, color: C.faint }]} numberOfLines={1}>{acct}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* An expense paid out of a fund is orange, not red — the same colour it
          carries inside the goal. The store has no separate type for it, so the
          goal link is what tells the two apart. */}
      <Text style={[styles.txnAmt, { color: typeColor(goal && t.type === 'expense' ? 'payout' : t.type), fontVariant: ['tabular-nums'] }]}>
        {look.sign}RM{money(t.amount)}
      </Text>
    </View>
  );
});

// The privacy switch, so Home and Budget offer the identical control rather
// than each rolling its own.
function HideToggle() {
  const { hidden, toggle } = usePrivacy();
  return (
    <Pressable
      onPress={() => { tick(); toggle(); }}
      hitSlop={10}
      accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
      style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card, ...shadow.sm }}
    >
      <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={19} color={hidden ? C.primary : C.muted} />
    </Pressable>
  );
}

export { Text, PressableScale, FadeInUp, Bar, useCountUp, Card, GButton, EmptyState, SectionHeader, TxnRow, HideToggle };
