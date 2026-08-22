import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as C, tint } from '../../theme';
import { styles } from '../theme/styles';
import { tick } from '../lib/format';
import { RANGES, boundsFor, rangeLabel } from '../lib/period';
import type { RangeKey } from '../lib/period';
import { Text } from './primitives';
import { SheetShell, MonthBar, DateField } from './inputs';

// The whole period control: the dates it resolves to, the pill that opens the
// list, the month navigator when the period IS a month, and the two date fields
// when it is a custom span.
//
// One component rather than the same forty lines on two pages — a period picked
// here has to mean the same thing wherever it is read.
function PeriodPicker({
  range,
  onRange,
  month,
  setMonth,
  earliest,
  customFrom,
  customTo,
  onCustomFrom,
  onCustomTo,
}: {
  range: RangeKey;
  onRange: (k: RangeKey) => void;
  month: number;
  setMonth: (m: number) => void;
  earliest: number;
  customFrom: number;
  customTo: number;
  onCustomFrom: (ts: number) => void;
  onCustomTo: (ts: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const { fromTs, toTs } = boundsFor(range, month, earliest, customFrom, customTo);

  return (
    <>
      {/* Eight periods is too many for a chip row — half of them ended up off
          the edge. A single control that names the current one, with the dates
          it resolves to beside it, says more in less space. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2, marginBottom: 10 }}>
        {/* Dates on the left, the control on the right — the thumb reaches the
            right-hand side, and the reading order runs value then change. */}
        <Text style={{ flex: 1, color: C.muted, fontWeight: '700', fontSize: 12.5 }} numberOfLines={1}>
          {rangeLabel(range, fromTs, toTs)}
        </Text>
        <Pressable onPress={() => { tick(); setOpen(true); }} style={[styles.pickerPill, { borderColor: tint(C.primary, '55') }]}>
          <Ionicons name="calendar-outline" size={16} color={C.primary} />
          <Text style={styles.chipT}>{RANGES.find((r) => r.key === range)?.label ?? 'Period'}</Text>
          <Ionicons name="chevron-down" size={12} color={C.faint} />
        </Pressable>
      </View>

      <SheetShell visible={open} onClose={() => setOpen(false)}>
        <Text style={styles.sheetTitle}>Reporting period</Text>
        <Text style={styles.sheetSub}>Everything on this page covers the period you pick.</Text>
        <View style={{ marginTop: 14 }}>
          {RANGES.map((r) => {
            const on = range === r.key;
            // each option carries the dates it resolves to, so the choice can be
            // made without picking one to find out
            const b = boundsFor(r.key, month, earliest, customFrom, customTo);
            return (
              <Pressable
                key={r.key}
                onPress={() => { setOpen(false); tick(); onRange(r.key); }}
                style={[styles.histRow, { marginBottom: 8 }, on && { borderColor: C.primary, backgroundColor: tint(C.primary, '12') }]}
              >
                <View style={[styles.rowIc, { backgroundColor: tint(C.primary, '18'), marginRight: 0 }]}>
                  <Ionicons name={r.key === 'custom' ? 'options-outline' : 'calendar-outline'} size={18} color={C.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histMonth}>{r.label}</Text>
                  <Text style={styles.histSub} numberOfLines={1}>
                    {r.key === 'custom' ? 'Pick your own start and end dates' : rangeLabel(r.key, b.fromTs, b.toTs)}
                  </Text>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={20} color={C.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
      </SheetShell>

      {range === 'month' ? (
        <MonthBar month={month} setMonth={setMonth} />
      ) : range === 'custom' ? (
        <View style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 6 }]}>From</Text>
              <DateField value={customFrom} onChange={onCustomFrom} compact />
            </View>
            <Ionicons name="arrow-forward" size={16} color={C.faint} style={{ marginTop: 20 }} />
            <View style={styles.flex}>
              <Text style={[styles.fieldLabel, { marginTop: 0, marginBottom: 6 }]}>To</Text>
              <DateField value={customTo} onChange={onCustomTo} compact />
            </View>
          </View>
        </View>
      ) : null}
    </>
  );
}

export { PeriodPicker };
