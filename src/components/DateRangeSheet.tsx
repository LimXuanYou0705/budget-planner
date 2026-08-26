import React, { useState, useEffect } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C } from '../../theme';
import { styles } from '../theme/styles';
import { SHORT, startOfDay, tick } from '../lib/format';
import { Text, GButton } from './primitives';
import { SheetShell, DateField } from './inputs';

// A day range; null on both sides means "no limit" (the whole window).
type DateRange = { from: number | null; to: number | null };

type Props = {
  visible: boolean;
  value: DateRange;
  // the selectable window — for Insights this is the month being viewed, capped at today
  min: number;
  max: number;
  onChange: (r: DateRange) => void;
  onClose: () => void;
};

const DAY = 86400000;

// Quick presets plus a custom From/To. Presets are clamped to the window so
// "Last 7 days" on a past month still makes sense (its final week).
function DateRangeSheet({ visible, value, min, max, onChange, onClose }: Props) {
  const [from, setFrom] = useState<number | null>(value.from);
  const [to, setTo] = useState<number | null>(value.to);
  useEffect(() => { if (visible) { setFrom(value.from); setTo(value.to); } }, [visible]);

  const lo = startOfDay(min);
  const hi = startOfDay(max);
  const clamp = (ts: number) => Math.min(hi, Math.max(lo, ts));
  const apply = (r: DateRange) => { tick(); onChange(r); onClose(); };

  const weekStart = (() => { const d = new Date(hi); return startOfDay(hi - d.getDay() * DAY); })();
  const presets: { label: string; range: DateRange }[] = [
    { label: 'Whole month', range: { from: null, to: null } },
    { label: 'Last 7 days', range: { from: clamp(hi - 6 * DAY), to: hi } },
    { label: 'This week', range: { from: clamp(weekStart), to: hi } },
    { label: 'First half', range: { from: lo, to: clamp(lo + 14 * DAY) } },
    { label: 'Second half', range: { from: clamp(lo + 15 * DAY), to: hi } },
  ];
  const same = (a: DateRange, b: DateRange) =>
    (a.from == null ? null : startOfDay(a.from)) === (b.from == null ? null : startOfDay(b.from)) &&
    (a.to == null ? null : startOfDay(a.to)) === (b.to == null ? null : startOfDay(b.to));

  return (
    <SheetShell visible={visible} onClose={onClose}>
      <Text style={styles.sheetTitle}>Filter by dates</Text>
      <Text style={styles.sheetSub}>Within {SHORT[new Date(lo).getMonth()]} {new Date(lo).getFullYear()}.</Text>

      <View style={[styles.pickerGrid, { marginTop: 16 }]}>
        {presets.map((p) => {
          const on = same(p.range, { from, to });
          return (
            <Pressable key={p.label} onPress={() => apply(p.range)} style={[styles.presetPill, on && styles.presetPillOn]}>
              <Text style={[styles.presetPillT, on && { color: C.primary }]}>{p.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.fieldLabel}>Custom range</Text>
      <View style={styles.rangeRow}>
        <View style={styles.flex}>
          <DateField compact label="From" value={from ?? lo} onChange={(ts) => { setFrom(ts); if (to != null && to < ts) setTo(ts); }} min={lo} max={hi} />
        </View>
        <Ionicons name="arrow-forward" size={14} color={C.faint} />
        <View style={styles.flex}>
          <DateField compact label="To" value={to ?? hi} onChange={(ts) => { setTo(ts); if (from != null && from > ts) setFrom(ts); }} min={from ?? lo} max={hi} />
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <GButton label="Apply" icon="checkmark" onPress={() => apply({ from: from ?? lo, to: to ?? hi })} />
      </View>
    </SheetShell>
  );
}

// Button label like "5–20 Aug" / "5 Aug – 2 Sep", or null when no range is set.
function dateRangeLabel(r: DateRange): string | null {
  if (r.from == null && r.to == null) return null;
  const f = r.from != null ? new Date(r.from) : null;
  const t = r.to != null ? new Date(r.to) : null;
  if (f && t) {
    if (f.getMonth() === t.getMonth()) return f.getDate() === t.getDate() ? `${f.getDate()} ${SHORT[f.getMonth()]}` : `${f.getDate()}–${t.getDate()} ${SHORT[f.getMonth()]}`;
    return `${f.getDate()} ${SHORT[f.getMonth()]} – ${t.getDate()} ${SHORT[t.getMonth()]}`;
  }
  if (f) return `From ${f.getDate()} ${SHORT[f.getMonth()]}`;
  return `To ${t!.getDate()} ${SHORT[t!.getMonth()]}`;
}

// Does a transaction timestamp fall inside the range (day precision)?
function inDateRange(ts: number, r: DateRange): boolean {
  if (r.from != null && ts < startOfDay(r.from)) return false;
  if (r.to != null && ts > startOfDay(r.to) + DAY - 1) return false;
  return true;
}

export { DateRangeSheet, dateRangeLabel, inDateRange };
export type { DateRange };
