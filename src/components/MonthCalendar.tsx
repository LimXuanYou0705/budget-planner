import React from 'react';
import { View, Pressable } from 'react-native';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { usePrivacy } from '../lib/privacy';
import { Text } from './primitives';

// One figure per day, already reduced by the caller. Home decides WHICH figure —
// the net, the spending, the income — from the chip row above the grid, so the
// calendar has no opinion about the filter and cannot disagree with the list it
// replaces. `neutral` is for movements that are neither in nor out (transfers,
// money set aside): a sign on those would claim something untrue.
export type CalDay = { key: string; amount: number; neutral?: boolean };

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// A cell is about 46px wide on a small phone, so the full "RM1,234.00" has no
// chance. Ringgit only, thousands folded to k and millions to m.
//
// The m tier matters more than it looks: a single record may legitimately be up
// to RM100m (the MAX_RM ceiling the amount fields enforce), and without it a
// ten-million day rendered as "10000k" — six characters, wider than the cell it
// has to sit in. Every branch now comes back at five characters or fewer.
const short = (sen: number) => {
  const rm = Math.round(sen / 100);
  if (rm >= 1000000) return `${Math.round(rm / 1000000)}m`;
  if (rm >= 10000) return `${Math.round(rm / 1000)}k`;
  if (rm >= 1000) return `${(rm / 1000).toFixed(1)}k`;
  return String(rm);
};

function MonthCalendar({ month, days, caption, onPickDay }: { month: number; days: CalDay[]; caption: string; onPickDay: (key: string) => void }) {
  const { hidden } = usePrivacy();
  const year = Math.floor(month / 12);
  const mIdx = ((month % 12) + 12) % 12;

  const byKey = new Map(days.map((d) => [d.key, d]));
  const daysInMonth = new Date(year, mIdx + 1, 0).getDate();
  const firstWd = new Date(year, mIdx, 1).getDay();
  // Floored at 1 so a month whose figures are all zero can't divide by zero.
  const maxAbs = Math.max(1, ...days.map((d) => Math.abs(d.amount)));

  const now = new Date();
  const todayNum = now.getFullYear() === year && now.getMonth() === mIdx ? now.getDate() : -1;

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWd; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  // Green gained, red lost, grey neither — so a net view reads as a month of
  // wins and losses at a glance.
  const colorOf = (d: CalDay) => (d.neutral || d.amount === 0 ? C.inkSoft : d.amount > 0 ? C.positive : C.danger);
  // Darker = bigger, measured against the heaviest day of THIS month rather than
  // a fixed ringgit scale — the question is which days stand out from your own
  // month, and a fixed scale would render a frugal one uniformly blank.
  const shade = (d: CalDay) => {
    const a = Math.round(20 + 50 * Math.min(1, Math.abs(d.amount) / maxAbs));
    return tint(colorOf(d), a.toString(16).padStart(2, '0'));
  };
  const figure = (d: CalDay) => {
    if (d.neutral) return short(Math.abs(d.amount));
    if (d.amount === 0) return '·';
    return `${d.amount > 0 ? '+' : '−'}${short(Math.abs(d.amount))}`;
  };

  return (
    <>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        {WD.map((w, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: C.muted, fontWeight: '700', fontSize: 11, paddingBottom: 4 }}>{w}</Text>
        ))}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {cells.map((d, i) => {
          if (d == null) return <View key={`pad${i}`} style={{ width: '14.2857%', aspectRatio: 1 }} />;
          const g = byKey.get(`${year}-${mIdx}-${d}`);
          const isToday = d === todayNum;
          // The tint and the figure always describe the same thing, whatever the
          // chip row above asked for — a shading the number doesn't explain is
          // worse than no shading.
          const bg = g ? shade(g) : 'transparent';
          return (
            <View key={d} style={{ width: '14.2857%', aspectRatio: 1, padding: 2 }}>
              <Pressable
                onPress={g ? () => { tick(); onPickDay(g.key); } : undefined}
                disabled={!g}
                style={{
                  flex: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: bg,
                  borderWidth: isToday ? 1.5 : 0,
                  borderColor: C.primary,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: g ? '800' : '600', color: g ? C.ink : C.faint }}>{d}</Text>
                {g ? (
                  <Text style={{ fontSize: 8.5, lineHeight: 12, fontWeight: '800', color: colorOf(g) }} numberOfLines={1}>
                    {hidden ? '••' : figure(g)}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      <Text style={[styles.subHint, { marginTop: 10, marginBottom: 0 }]}>{caption}</Text>
    </>
  );
}

export { MonthCalendar };
