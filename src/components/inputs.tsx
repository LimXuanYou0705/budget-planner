import React, { useState, useEffect, useRef } from 'react';
import { View, Pressable, Modal, Keyboard, Platform, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { useSharedValue, useAnimatedStyle, useAnimatedScrollHandler, withTiming, withSpring, runOnJS, Easing as REasing } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { colors as C, money, formatTyped, radii } from '../../theme';
import { styles } from '../theme/styles';
import { Text, PressableScale, GButton } from './primitives';
import { TOP, WIN, MONTHS, SHORT, monthKey, startOfDay, OPS, PAD_KEYS, evalExpr, applyKey, fmtExpr, exprHasOp, tick } from '../lib/format';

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

  // Drag anywhere on the sheet to dismiss; a small drag springs back. The whole
  // gesture runs on the UI thread via gesture-handler + Reanimated worklets, so it
  // tracks the finger at the display's refresh rate even when JS is busy.
  //
  // The pan runs *simultaneously* with the content ScrollView, and only takes
  // over when the content is scrolled to the top and the finger moves down —
  // so a long form still scrolls normally, and pulling past the top closes it.
  const scrollY = useSharedValue(0);
  const startedAtTop = useSharedValue(true);
  const onScroll = useAnimatedScrollHandler({ onScroll: (e) => { scrollY.value = e.contentOffset.y; } });
  const nativeScroll = Gesture.Native();
  const dragGesture = Gesture.Pan()
    .activeOffsetY(10)
    .failOffsetX([-20, 20])
    .simultaneousWithExternalGesture(nativeScroll)
    .onBegin(() => {
      'worklet';
      startedAtTop.value = scrollY.value <= 0;
    })
    .onUpdate((e) => {
      'worklet';
      dragY.value = startedAtTop.value && e.translationY > 0 ? e.translationY : 0;
    })
    .onEnd((e) => {
      'worklet';
      if (startedAtTop.value && (e.translationY > 120 || e.velocityY > 800)) runOnJS(requestClose)();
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
          <GestureDetector gesture={dragGesture}>
            <Reanimated.View
              onLayout={(e) => { sheetH.value = e.nativeEvent.layout.height; }}
              style={[styles.sheet, { marginBottom: kb, maxHeight: maxH }, sheetStyle]}
            >
              <View style={styles.handleZone}>
                <View style={styles.handle} />
              </View>
              <GestureDetector gesture={nativeScroll}>
                <Reanimated.ScrollView
                  onScroll={onScroll}
                  scrollEventThrottle={16}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  nestedScrollEnabled
                  bounces={false}
                  overScrollMode="never"
                  style={{ flexShrink: 1 }}
                  contentContainerStyle={{ paddingBottom: 6 }}
                >
                  {children}
                </Reanimated.ScrollView>
              </GestureDetector>
            </Reanimated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

// Inline search box used at the top of picker sheets (icons, categories).
function SearchField({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return (
    <View style={[styles.field, { marginTop: 14, gap: 8 }]}>
      <Ionicons name="search" size={16} color={C.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.faint} style={styles.fieldInline} autoCorrect={false} />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={8}>
          <Ionicons name="close-circle" size={16} color={C.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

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

type DateFieldProps = {
  value: number;
  onChange: (ts: number) => void;
  compact?: boolean;
  hero?: boolean;
  // selectable window (timestamps, day precision). Defaults: no lower bound, today as upper bound.
  min?: number;
  max?: number;
  // shown on the compact pill instead of the date when `placeholder` is set and value is null-ish
  label?: string;
};

function DateField({ value, onChange, compact, hero, min, max, label }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayStart = (y: number, m: number, d: number) => new Date(y, m, d).getTime();
  const now = new Date();
  const todayTs = dayStart(now.getFullYear(), now.getMonth(), now.getDate());
  const maxTs = max != null ? Math.min(startOfDay(max), todayTs) : todayTs;
  const minTs = min != null ? startOfDay(min) : Number.NEGATIVE_INFINITY;
  const maxMonth = monthKey(maxTs);
  const minMonth = min != null ? monthKey(minTs) : Number.NEGATIVE_INFINITY;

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
  const viewMonth = vy * 12 + vm;
  const atLastMonth = viewMonth >= maxMonth;
  const atFirstMonth = viewMonth <= minMonth;
  const prevMonth = () => { if (atFirstMonth) return; if (vm === 0) { setVy(vy - 1); setVm(11); } else setVm(vm - 1); };
  const nextMonth = () => { if (atLastMonth) return; if (vm === 11) { setVy(vy + 1); setVm(0); } else setVm(vm + 1); };
  const outOfRange = (dts: number) => dts > maxTs || dts < minTs;
  const todayAllowed = !outOfRange(todayTs);
  const pick = (d: number) => {
    if (outOfRange(dayStart(vy, vm, d))) return;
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
          <Text style={{ color: C.ink, fontWeight: '700', fontSize: 13.5 }} numberOfLines={1}>{label ? `${label} ${labelText}` : labelText}</Text>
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
          <PressableScale onPress={prevMonth} style={{ padding: 8, opacity: atFirstMonth ? 0.25 : 1 }}><Ionicons name="chevron-back" size={22} color={C.ink} /></PressableScale>
          <Text style={{ color: C.ink, fontWeight: '800', fontSize: 16 }}>{MONTHS[vm]} {vy}</Text>
          <PressableScale onPress={nextMonth} style={{ padding: 8, opacity: atLastMonth ? 0.25 : 1 }}><Ionicons name="chevron-forward" size={22} color={C.ink} /></PressableScale>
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
            const off = outOfRange(dts);
            const isSel = dts === selTs;
            const isToday = dts === todayTs;
            return (
              <Pressable key={i} onPress={() => pick(d)} disabled={off} style={{ width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', padding: 3 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: isSel ? C.primary : 'transparent', borderWidth: !isSel && isToday ? 1.5 : 0, borderColor: C.primary }}>
                  <Text style={{ color: isSel ? C.onPrimary : off ? C.faint : C.ink, fontWeight: isSel || isToday ? '800' : '600', fontSize: 14 }}>{d}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {todayAllowed ? (
          <View style={{ marginTop: 16, marginBottom: 4 }}>
            <GButton label="Jump to today" icon="today-outline" onPress={() => { onChange(Date.now()); setOpen(false); }} />
          </View>
        ) : null}
      </SheetShell>
    </>
  );
}

export { SheetShell, SearchField, MonthPickerSheet, MonthBar, CalcPad, AmountField, DateField };
