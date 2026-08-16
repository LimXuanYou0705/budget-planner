// Splitting a reporting period into readable time slices.
//
// Insights lets you pick anything from a single day to all time, and one fixed
// slice can't serve both: 365 daily points is a smear, and 3 monthly points is
// not a chart. So the slice follows the span, and can be overridden.
//
// Every boundary is built with `new Date(y, m, d)` rather than by adding
// 86_400_000 — a day is not always 24 hours, and arithmetic on milliseconds
// drifts by an hour twice a year wherever daylight saving applies.

import { SHORT } from './format';

export type Grain = 'day' | 'week' | 'month' | 'quarter';

export const GRAINS: { key: Grain; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: 'Quarter' },
];

export type Bucket = { label: string; startTs: number; endTs: number };

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const dayEnd = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();

// Whole days between two moments, counting both ends — the unit every tier
// below is measured in.
export const spanDays = (fromTs: number, toTs: number) => {
  const a = new Date(dayStart(new Date(fromTs)));
  const b = new Date(dayStart(new Date(toTs)));
  // round(): the difference is a whole number of days apart from a DST hour,
  // and rounding absorbs that where a floor would lose a day twice a year
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
};

// Roughly how many slices a grain would cut this span into. Only used to choose
// and to disable — the real count comes from bucketsFor.
export const countFor = (fromTs: number, toTs: number, grain: Grain) => {
  const d = spanDays(fromTs, toTs);
  if (grain === 'day') return d;
  if (grain === 'week') return Math.ceil(d / 7);
  if (grain === 'month') return Math.ceil(d / 30.44);
  return Math.ceil(d / 91.3);
};

// The finest slice that still fits in a plot you can read. 35 points across a
// phone-width chart is about 8px each, which is where a line stops being a shape
// and starts being noise.
//
// Months get a looser bound than that. Three years of monthly points is a
// perfectly legible line and is what anyone would expect from a three-year view;
// dropping to quarters there would answer a question nobody asked. Quarters are
// for the spans where even months run out of room.
const TARGET = 35;
const MONTH_TARGET = 48;
export const autoGrain = (fromTs: number, toTs: number): Grain => {
  if (countFor(fromTs, toTs, 'day') <= TARGET) return 'day';
  if (countFor(fromTs, toTs, 'week') <= TARGET) return 'week';
  if (countFor(fromTs, toTs, 'month') <= MONTH_TARGET) return 'month';
  return 'quarter';
};

// Whether to offer a grain at all. The ceiling sits well above TARGET, because
// forcing a denser view than the automatic one is a legitimate thing to want —
// this only rules out the choices that would draw a solid block.
//
// The automatic choice is always offered, whatever it costs. A chip that is
// greyed out while being the one in use reads as a broken control, and over a
// long enough span even quarters pass the ceiling.
const CEILING = 70;
export const grainAllowed = (fromTs: number, toTs: number, grain: Grain) =>
  grain === autoGrain(fromTs, toTs) || countFor(fromTs, toTs, grain) <= CEILING;

// Inclusive slices covering [fromTs, toTs] with no gaps and no overlaps. The
// first and last are clipped to the period, so a month-grained range that starts
// mid-month opens with a part-month rather than reaching back before the period
// and counting transactions that are not in it.
export function bucketsFor(fromTs: number, toTs: number, grain: Grain): Bucket[] {
  const from = new Date(fromTs);
  const to = new Date(toTs);
  const lo = dayStart(from);
  const hi = dayEnd(to);
  if (hi < lo) return [];
  const out: Bucket[] = [];

  if (grain === 'day') {
    const d = new Date(lo);
    while (dayStart(d) <= hi) {
      out.push({ label: String(d.getDate()), startTs: dayStart(d), endTs: dayEnd(d) });
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  if (grain === 'week') {
    // Weeks start on the period's own first day rather than on a Sunday. A
    // "last 3 months" range would otherwise open with a 2-day stub week whose
    // total looks like a collapse in spending.
    const d = new Date(lo);
    while (dayStart(d) <= hi) {
      const start = dayStart(d);
      const e = new Date(d);
      e.setDate(e.getDate() + 6);
      out.push({
        label: `${d.getDate()} ${SHORT[d.getMonth()]}`,
        startTs: start,
        endTs: Math.min(dayEnd(e), hi),
      });
      d.setDate(d.getDate() + 7);
    }
    return out;
  }

  // Months and quarters follow the calendar — those are the boundaries the rest
  // of the app reports against, so a "March" slice has to mean March.
  const step = grain === 'month' ? 1 : 3;
  const d = new Date(from.getFullYear(), grain === 'month' ? from.getMonth() : Math.floor(from.getMonth() / 3) * 3, 1);
  while (d.getTime() <= hi) {
    const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    const end = new Date(d.getFullYear(), d.getMonth() + step, 0, 23, 59, 59, 999).getTime();
    out.push({
      label: grain === 'month'
        ? SHORT[d.getMonth()]
        : `Q${Math.floor(d.getMonth() / 3) + 1} ${String(d.getFullYear()).slice(2)}`,
      startTs: Math.max(start, lo),
      endTs: Math.min(end, hi),
    });
    d.setMonth(d.getMonth() + step);
  }
  return out;
}

// Which slice a moment falls in, or -1 when it falls outside the period. The
// slices are contiguous and ascending, so one binary search on the end edges is
// enough — worth it because this runs once per transaction.
export function bucketOf(buckets: Bucket[], ts: number): number {
  if (buckets.length === 0 || ts < buckets[0].startTs) return -1;
  let lo = 0;
  let hi = buckets.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (buckets[mid].endTs < ts) lo = mid + 1; else hi = mid; }
  return lo < buckets.length ? lo : -1;
}

export const grainLabel = (g: Grain) =>
  g === 'day' ? 'daily' : g === 'week' ? 'weekly' : g === 'month' ? 'monthly' : 'quarterly';
