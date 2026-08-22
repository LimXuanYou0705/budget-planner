// The reporting period, shared by Insights and the petrol page.
//
// Extracted rather than copied: eight period definitions plus the month/day
// boundary rules is exactly the sort of thing that drifts between two files
// within a month, and then the same label means two different spans.

import { monthKey, SHORT, MONTHS } from './format';

export type RangeKey = 'month' | 'last3' | 'last6' | 'last12' | 'ytd' | 'lastyear' | 'all' | 'custom';

export const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'month', label: 'Month' },
  { key: 'last3', label: 'Last 3 mo' },
  { key: 'last6', label: 'Last 6 mo' },
  { key: 'last12', label: 'Last 12 mo' },
  { key: 'ytd', label: 'This year' },
  { key: 'lastyear', label: 'Last year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom' },
];

export const startOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const endOfDay = (ts: number) => { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime(); };
export const monthStart = (k: number) => new Date(Math.floor(k / 12), ((k % 12) + 12) % 12, 1).getTime();
export const monthEnd = (k: number) => new Date(Math.floor(k / 12), ((k % 12) + 12) % 12 + 1, 0, 23, 59, 59, 999).getTime();

// Inclusive timestamp bounds for a period.
export function boundsFor(key: RangeKey, month: number, earliest: number, cFrom: number, cTo: number): { fromTs: number; toTs: number } {
  const cur = monthKey(Date.now());
  const year = Math.floor(cur / 12);
  const months = (a: number, b: number) => ({ fromTs: monthStart(a), toTs: monthEnd(b) });
  switch (key) {
    case 'month': return months(month, month);
    case 'last3': return months(cur - 2, cur);
    case 'last6': return months(cur - 5, cur);
    case 'last12': return months(cur - 11, cur);
    case 'ytd': return months(year * 12, cur);
    case 'lastyear': return months((year - 1) * 12, (year - 1) * 12 + 11);
    case 'all': return months(Math.min(earliest, cur), cur);
    // tolerate the two pickers being set "backwards" rather than showing nothing
    case 'custom': return { fromTs: startOfDay(Math.min(cFrom, cTo)), toTs: endOfDay(Math.max(cFrom, cTo)) };
  }
}

const mLabel = (k: number) => `${SHORT[((k % 12) + 12) % 12]} ${Math.floor(k / 12)}`;
const dLabel = (ts: number) => { const d = new Date(ts); return `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`; };

export function rangeLabel(key: RangeKey, fromTs: number, toTs: number) {
  if (key === 'custom') {
    return startOfDay(fromTs) === startOfDay(toTs) ? dLabel(fromTs) : `${dLabel(fromTs)} to ${dLabel(toTs)}`;
  }
  const a = monthKey(fromTs);
  const b = monthKey(toTs);
  return a === b ? `${MONTHS[((a % 12) + 12) % 12]} ${Math.floor(a / 12)}` : `${mLabel(a)} - ${mLabel(b)}`;
}
