// DonutChart.tsx — clean, flat, interactive spending donut (react-native-svg).
// Premium charts are flat 2D, never faux-3D: a 3D tilt distorts slice sizes and
// reads as dated. This is a crisp segmented ring with a faint track, a live
// center readout, and tiny slices folded into "Other" so it stays readable.

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, StyleSheet, Pressable } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

export type DonutSlice = { key: string; label: string; color: string; amount: number };

export default function DonutChart({
  data,
  size = 210,
  thickness = 22,
  format = (n: number) => String(n),
  centerLabel = 'Total',
  inkColor = '#1B1E33',
  mutedColor = '#9A9DB5',
  trackColor = 'rgba(148,163,184,0.25)',
  selected,
  onSelect,
}: {
  data: DonutSlice[];
  size?: number;
  thickness?: number;
  format?: (n: number) => string;
  centerLabel?: string;
  inkColor?: string;
  mutedColor?: string;
  trackColor?: string;
  selected?: number | null;          // controlled selection (lets a parent reset it)
  onSelect?: (i: number | null) => void;
}) {
  // Every category gets its own slice — nothing is folded into an "Other"
  // bucket, so a tap always maps back to exactly one real category.
  const slices: DonutSlice[] = data;

  const [internalSel, setInternalSel] = useState<number | null>(null);
  const sel = selected !== undefined ? selected : internalSel; // controlled if a parent passes `selected`
  const setSel = (v: number | null) => { if (onSelect) onSelect(v); else setInternalSel(v); };
  const intro = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(intro, { toValue: 1, useNativeDriver: true, speed: 12, bounciness: 5 }).start();
  }, []);

  const grand = slices.reduce((a, d) => a + d.amount, 0);
  const total = grand || 1;
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  // Visual gap between slices, scaled down as slices multiply — a fixed gap can
  // exceed a thin slice's arc and erase it entirely once nothing is folded away.
  const GAP = slices.length > 1 ? Math.min(3, (circ / slices.length) * 0.3) : 0;

  let acc = 0;
  const segs = slices.map((d, i) => {
    const full = (d.amount / total) * circ;
    // any slice with a real amount keeps at least a hairline, so it stays
    // visible and tappable however small its share
    const seg = { ...d, i, frac: d.amount / total, draw: full > 0 ? Math.max(1, full - GAP) : 0, offset: -acc };
    acc += full;
    return seg;
  });

  const scale = intro.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  const active = sel != null && segs[sel] ? segs[sel] : null;

  // Hit-test a tap by geometry (reliable, unlike react-native-svg onPress):
  // a tap in the hole or outside the ring clears the selection; a tap on the
  // ring picks the slice by its clockwise angle from the top.
  const onTap = (e: any) => {
    const { locationX, locationY } = e.nativeEvent;
    const dx = locationX - c;
    const dy = locationY - c;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const inner = c - thickness;
    if (dist < inner - 6 || dist > c + 8) { setSel(null); return; }
    let theta = Math.atan2(dx, -dy); // 0 = top (12 o'clock), increasing clockwise
    if (theta < 0) theta += 2 * Math.PI;
    const frac = theta / (2 * Math.PI);
    let cum = 0;
    for (const s of segs) {
      if (frac >= cum && frac < cum + s.frac) { setSel(sel === s.i ? null : s.i); return; }
      cum += s.frac;
    }
    setSel(null);
  };

  return (
    <View style={{ width: size, height: size, alignSelf: 'center' }}>
      {/* a real RN Pressable behind the ring reliably clears the selection when you
          tap the hole or anywhere off a slice — SVG onPress for a backdrop was flaky */}
      <Pressable onPress={onTap}>
        <Animated.View style={{ opacity: intro, transform: [{ scale }] }}>
          <Svg width={size} height={size}>
            {/* faint full track */}
            <Circle cx={c} cy={c} r={r} stroke={trackColor} strokeWidth={thickness} fill="none" />
            {/* slices */}
            {segs.map((s) => (
              <Circle
                key={s.i}
                cx={c}
                cy={c}
                r={r}
                stroke={s.color}
                strokeWidth={thickness}
                fill="none"
                opacity={sel == null || sel === s.i ? 1 : 0.22}
                strokeDasharray={`${s.draw} ${circ}`}
                strokeDashoffset={s.offset}
                strokeLinecap="butt"
                rotation={-90}
                originX={c}
                originY={c}
              />
            ))}
          </Svg>
        </Animated.View>
      </Pressable>

      {/* live center readout (taps pass through to the slices) */}
      <View style={[styles.center, { width: size, height: size }]} pointerEvents="none">
        <Text style={[styles.lbl, { color: mutedColor }]} numberOfLines={1}>
          {active ? active.label : centerLabel}
        </Text>
        <Text style={[styles.amt, { color: active ? active.color : inkColor }]} numberOfLines={1}>
          {format(active ? active.amount : grand)}
        </Text>
        <Text style={[styles.pct, { color: active ? active.color : mutedColor }]} numberOfLines={1}>
          {active ? `${Math.round(active.frac * 100)}% of spending` : `${slices.length} categories`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34 },
  lbl: { fontSize: 10.5, fontFamily: 'IBMPlexSans_700Bold', letterSpacing: 1, textTransform: 'uppercase' },
  amt: { fontSize: 25, fontFamily: 'IBMPlexSans_700Bold', marginTop: 4, letterSpacing: -0.6 },
  pct: { fontSize: 11.5, fontFamily: 'IBMPlexSans_600SemiBold', marginTop: 3 },
});
