import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Svg, { Circle } from 'react-native-svg';
import { colors as C, money, tint } from '../../theme';
import { styles } from '../theme/styles';
import { Text, Card } from './primitives';
import { useAmount, usePrivacy } from '../lib/privacy';
import { useLocked } from '../lib/locked';
import type { Goal } from '../../store';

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

// Short money for an axis tick: RM1.2k rather than RM1,234.00, which would be
// wider than the plot it labels.
export const axisLabel = (sen: number) => {
  const rm = sen / 100;
  const a = Math.abs(rm);
  const n = a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : String(Math.round(a));
  return `${rm < 0 ? '−' : ''}RM${n}`;
};

// Where the bars and gridlines land, in pixels, for a set of values plotted in a
// box `H` tall.
//
// Zero is forced inside the range so the baseline means the same thing whether
// or not this particular series happens to go negative — otherwise an all-loss
// stretch would draw its smallest loss sitting on the floor, which reads as
// break-even. `span` is floored at 1 so a set of all-zero months can't divide by
// zero, and every bar keeps 2px so an empty month is still visible as an empty
// month rather than nothing at all.
export function barScale(values: number[], H: number) {
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = Math.max(1, hi - lo);
  return {
    hi,
    lo,
    span,
    zero: (hi / span) * H, // px from the top down to the zero line
    px: (v: number) => Math.max(2, (Math.abs(v) / span) * H),
    ticks: [hi, hi - span / 2, lo],
  };
}

// The same job for a LINE, where the rules are different. A bar is a distance
// from zero, so barScale must keep zero in view. A line is a path, and what it
// has to show is movement — a net-worth line living between RM40k and RM50k
// would render as a flat stripe at the top of a zero-based box, which is exactly
// the shape that hides the thing you opened the chart to see.
//
// So the domain fits the data, with a little padding, and zero is included only
// when the values actually reach it. `zero` is null when the line never crosses
// it, telling the caller not to draw a baseline that isn't there.
//
// Degenerate input is handled the way barScale handles it: a flat series gets a
// span rather than dividing by zero, and lands mid-box instead of on an edge.
export function fitScale(values: number[], H: number) {
  const has = values.length > 0;
  let hi = has ? Math.max(...values) : 0;
  let lo = has ? Math.min(...values) : 0;
  if (hi === lo) { hi += 50; lo -= 50; } // a flat line belongs in the middle, not on the floor
  const pad = (hi - lo) * 0.08;
  hi += pad;
  lo -= pad;
  const span = Math.max(1, hi - lo);
  return {
    hi,
    lo,
    span,
    // px from the top of the box for a value
    y: (v: number) => ((hi - v) / span) * H,
    // null when the data never reaches zero — no baseline to draw
    zero: lo <= 0 && hi >= 0 ? (hi / span) * H : null,
    ticks: [hi, lo + span / 2, lo],
  };
}

// A month-by-month bar chart with a value axis. Handles negatives, because a Net
// month can legitimately be below zero — bars then hang beneath the zero line
// rather than being clamped flat, which would hide the very months worth seeing.
//
// Tap a bar to move the whole page to that month; hold one to read its exact
// value without moving anything.
function TrendsChart({ data, selected, onSelect, colorFor }: { data: { key: number; label: string; total: number }[]; selected: number; onSelect: (k: number) => void; colorFor: (v: number) => string }) {
  const H = 124;
  const AXIS = 48;
  // The bars and the axis sit beside the new line charts, which mask; leaving
  // this one legible would make the hide-amounts switch look broken.
  const { hidden } = usePrivacy();
  const [held, setHeld] = useState<number | null>(null);
  const { zero, px, ticks, lo } = barScale(data.map((d) => d.total), H);
  const heldItem = held != null ? data.find((d) => d.key === held) ?? null : null;

  return (
    <View style={{ marginTop: 4 }}>
      {/* Held value goes here rather than in a bubble over the bar: a bubble on
          the first or last column would be clipped by the card. */}
      <View style={{ height: 20, justifyContent: 'center' }}>
        {heldItem ? (
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: colorFor(heldItem.total), textAlign: 'right' }}>
            {heldItem.label} · {heldItem.total < 0 ? '−' : ''}RM{hidden ? '••••' : money(Math.abs(heldItem.total))}
          </Text>
        ) : (
          <Text style={{ fontSize: 11, fontWeight: '600', color: C.faint, textAlign: 'right' }}>Tap a bar to jump · hold to read</Text>
        )}
      </View>

      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: AXIS, height: H + 12, marginTop: -6, justifyContent: 'space-between' }}>
          {ticks.map((t, i) => (
            <Text key={i} style={{ fontSize: 9.5, fontWeight: '700', color: C.faint, textAlign: 'right', paddingRight: 6 }} numberOfLines={1}>
              {hidden ? '••' : axisLabel(t)}
            </Text>
          ))}
        </View>

        <View style={{ flex: 1, height: H }}>
          {ticks.map((_, i) => (
            <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: (i * H) / 2, height: 1, backgroundColor: C.line }} />
          ))}
          {/* the zero line only needs calling out when bars cross it */}
          {lo < 0 ? <View style={{ position: 'absolute', left: 0, right: 0, top: zero, height: 1.5, backgroundColor: C.muted }} /> : null}

          <View style={{ flexDirection: 'row', height: H }}>
            {data.map((d) => {
              const on = d.key === selected;
              const color = colorFor(d.total);
              const h = px(d.total);
              return (
                <Pressable
                  key={d.key}
                  onPress={() => onSelect(d.key)}
                  onLongPress={() => setHeld(d.key)}
                  onPressOut={() => setHeld(null)}
                  delayLongPress={180}
                  style={{ flex: 1, height: H }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      alignSelf: 'center',
                      width: 20,
                      borderRadius: 6,
                      height: h,
                      backgroundColor: on || held === d.key ? color : tint(color, '4D'),
                      ...(d.total < 0 ? { top: zero } : { top: zero - h }),
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      <View style={{ flexDirection: 'row', marginLeft: AXIS, marginTop: 7 }}>
        {data.map((d) => {
          const on = d.key === selected;
          return (
            <Text key={d.key} style={{ flex: 1, fontSize: 10.5, fontWeight: '700', textAlign: 'center', color: on ? C.primary : C.muted }}>
              {d.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

// A stacked bar and its legend, with each slice's share of the whole.
//
// The percentages are of the BAR, not of some outer headline the caller happens
// to be showing above it. A slice drawn as a third of the bar has to read as a
// third; basing the width and the number on different totals is how a legend
// ends up disagreeing with the picture right above it.
//
// Only positive slices are drawn — a negative one has no width — so a caller
// with a figure that can go below zero reports that separately.
export type Slice = { key: string; name: string; color: string; amount: number };

// assetSplit() returns data; this puts a colour on the one entry that has no
// category to take one from. Kept beside SplitBar so both callers dress the
// residual identically.
export const toSlices = (split: { byCat: { id: string; name: string; color: string; amount: number }[]; residual: number }): Slice[] => [
  ...split.byCat.map((c) => ({ key: c.id, name: c.name, color: c.color, amount: c.amount })),
  { key: 'residual', name: 'Not attributed', color: C.muted, amount: split.residual },
];

// `cur` is the symbol on each legend figure — the app's own unless a caller is
// showing something denominated elsewhere, like a trading account.
function SplitBar({ slices, cur = 'RM' }: { slices: Slice[]; cur?: string }) {
  const amt = useAmount();
  const shown = slices.filter((s) => s.amount > 0);
  if (shown.length === 0) return null;
  const base = shown.reduce((a, s) => a + s.amount, 0);
  // "<1%" rather than "0%": something drawn on the bar can't honestly be nothing
  const pct = (v: number) => { const p = (v / base) * 100; return p < 1 ? '<1%' : `${Math.round(p)}%`; };
  return (
    <>
      <View style={styles.savBar}>
        {shown.map((s) => (<View key={s.key} style={{ flex: s.amount, backgroundColor: s.color }} />))}
      </View>
      <View style={styles.savLegend}>
        {shown.map((s) => (
          <View key={s.key} style={styles.savLegendItem}>
            <View style={[styles.legendDot, { backgroundColor: s.color, marginRight: 0 }]} />
            {/* The share stays readable when amounts are hidden — a proportion
                gives nothing away, and the bar is showing it anyway. */}
            <Text style={[styles.savLegendT, { flexShrink: 1 }]}>
              {s.name} <Text style={{ color: C.muted, fontWeight: '600' }}>{cur}{amt(s.amount)} · {pct(s.amount)}</Text>
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

function SavingsTotalCard({ goals, total, thisMonth, keepTotal, committedTotal, excludedTotal }: { goals: Goal[]; total: number; thisMonth: number; keepTotal?: number; committedTotal?: number; excludedTotal?: number }) {
  // amt() is money(), or dots when amounts are hidden — see lib/privacy. The bar
  // and its colours stay: proportions give nothing away on their own.
  const amt = useAmount();
  // Two honest answers to "how much have I saved", and which one you want
  // depends on why you're asking. Everything, including what's locked away, is
  // what you have put by; without it is what you could actually reach. The card
  // shows one at a time and says which — showing both at once is what made the
  // headline and computed assets look like they disagreed.
  //
  // The choice is app-wide, not this card's own: the back of the Home hero
  // quotes the same total, and it has to be the same number.
  const { withLocked, toggle } = useLocked();
  const locked = excludedTotal ?? 0;
  const showLocked = locked > 0 && withLocked;
  const shownTotal = showLocked ? total : total - locked;
  const funded = goals.filter((g) => g.saved > 0 && (showLocked || !g.excluded));
  return (
    <Card style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={styles.savTotLabel}>TOTAL SAVED</Text>
        {thisMonth > 0 ? <Text style={styles.savTotDelta}>+RM{amt(thisMonth)} this month</Text> : null}
      </View>
      <Text style={styles.savTotBig}>RM{amt(shownTotal)}</Text>
      {/* The headline lumps everything together, so break out what's actually
          free, what's already promised to a bill, and what you can't reach. The
          three don't overlap, so they add back up to the figure above.
          Wraps rather than overflowing — two long figures side by side would run
          off the card, and these are the numbers most worth reading. */}
      {committedTotal || locked ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2, marginTop: 6 }}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.positive }}>RM{amt(keepTotal ?? 0)} to keep</Text>
          {committedTotal ? <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted }}>RM{amt(committedTotal)} committed</Text> : null}
          {showLocked ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="lock-closed" size={11} color={C.warn} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.warn }}>RM{amt(locked)} locked</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* The switch lives on the line that explains the difference, because
          that line is the only reason anyone would want it. Tapping states what
          it will do next, not what it just did. */}
      {locked > 0 ? (
        <Pressable
          onPress={toggle}
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: tint(C.warn, '14'), borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10, marginTop: 10 }}
        >
          <Ionicons name={showLocked ? 'information-circle-outline' : 'lock-closed'} size={15} color={C.warn} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: C.inkSoft, includeFontPadding: false }}>
              {showLocked ? (
                <>Only <Text style={{ fontWeight: '800', color: C.ink }}>RM{amt(total - locked)}</Text> counts toward what you hold.</>
              ) : (
                <><Text style={{ fontWeight: '800', color: C.ink }}>RM{amt(locked)}</Text> locked away is not shown.</>
              )}
            </Text>
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: C.warn, marginTop: 3 }}>
              {showLocked ? 'Tap to leave it out' : 'Tap to include it'}
            </Text>
          </View>
        </Pressable>
      ) : null}
      {total > 0 ? (
        <SplitBar slices={funded.map((g) => ({ key: g.id, name: g.name, color: g.color, amount: g.saved }))} />
      ) : (
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, marginTop: 6 }}>Tap a goal below and add savings to start your total.</Text>
      )}
    </Card>
  );
}

export { Donut, TrendsChart, SavingsTotalCard, SplitBar };
