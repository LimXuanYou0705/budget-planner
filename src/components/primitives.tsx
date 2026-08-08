import React, { useRef, useState, useEffect, memo } from 'react';
import { View, Text as RNText, Pressable, Animated, Easing, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors as C, gradient as G, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { fmtDate, tick } from '../lib/format';
import { byType } from '../lib/txnType';
import type { IconName } from '../lib/format';
import type { Category, Txn, AssetAccount } from '../../store';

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
      onPress={onPress}
      onPressIn={() => { tick(); Animated.spring(s, { toValue: 0.96, useNativeDriver: true, speed: 60, bounciness: 0 }).start(); }}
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

const TxnRow = memo(function TxnRow({ t, categories, showDate = true, accounts }: { t: Txn; categories: Category[]; showDate?: boolean; accounts?: AssetAccount[] }) {
  const cat = categories.find((c) => c.id === t.categoryId);
  // "where the money moved" — only rendered when the caller passes accounts
  const nameOf = (id: string | null) => (id ? accounts?.find((a) => a.id === id)?.name : undefined);
  const acct = accounts
    ? byType(t, {
        income: () => (nameOf(t.accountId) ? `into ${nameOf(t.accountId)}` : undefined),
        expense: () => (nameOf(t.accountId) ? `from ${nameOf(t.accountId)}` : undefined),
        transfer: () => (nameOf(t.accountId) || nameOf(t.toAccountId)
          ? `${nameOf(t.accountId) ?? '?'} → ${nameOf(t.toAccountId) ?? '?'}`
          : undefined),
      })
    : undefined;
  // A transfer is its own thing: neutral colour and no sign, because the money
  // never left your hands — showing it red would read as spending.
  const look = byType(t, {
    income: () => ({ color: C.positive, icon: 'cash-plus', title: 'Income', sign: '+' }),
    expense: () => ({ color: cat?.color ?? C.muted, icon: cat?.icon ?? 'shape-outline', title: cat?.name ?? 'Uncategorized', sign: '−' }),
    transfer: () => ({ color: C.inkSoft, icon: 'swap-horizontal', title: 'Transfer', sign: '' }),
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
        {acct ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Ionicons name="wallet-outline" size={11} color={C.faint} />
            <Text style={[styles.txnDate, { marginTop: 0, color: C.faint }]} numberOfLines={1}>{acct}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.txnAmt, { color: t.type === 'expense' ? C.danger : look.color, fontVariant: ['tabular-nums'] }]}>{look.sign}RM{money(t.amount)}</Text>
    </View>
  );
});

export { Text, PressableScale, FadeInUp, Bar, useCountUp, Card, GButton, EmptyState, SectionHeader, TxnRow };
