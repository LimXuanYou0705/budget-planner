import type { IconName } from './format';

// Keep in step with `version` in package.json and app.json. Kept as a plain
// constant rather than read from package.json so the release notes and the
// version they describe can never drift apart.
export const APP_VERSION = '1.1.0';

export type ReleaseNote = { icon: IconName; title: string; body: string };

// What changed in APP_VERSION. Shown once after updating, and any time from
// Profile → What's new.
export const WHATS_NEW: ReleaseNote[] = [
  {
    icon: 'briefcase-outline',
    title: 'Assets register',
    body: "Record what each of your accounts actually holds, then check it against what the app expects you to have.",
  },
  {
    icon: 'wallet-outline',
    title: 'Tag where money moves',
    body: 'Every transaction can say which account it came from or went into. It defaults to the one you used last, so it costs no extra taps.',
  },
  {
    icon: 'swap-horizontal-outline',
    title: 'Transfers',
    body: "Move money between your own accounts without it counting as spending or income.",
  },
  {
    icon: 'calculator-outline',
    title: 'Computed assets',
    body: 'The Budget page shows what you hold right now — goals plus this month’s unspent income — and Assets breaks it down account by account.',
  },
  {
    icon: 'calendar-outline',
    title: 'Report over any period',
    body: 'Insights now covers the last 3, 6 or 12 months, this or last year, or a custom date range you pick yourself.',
  },
  {
    icon: 'pie-chart-outline',
    title: 'Tap a category to filter',
    body: 'Tap a slice of the donut, or a category beneath it, and the transaction list narrows to just that category.',
  },
  {
    icon: 'list-outline',
    title: 'Home by month',
    body: 'Home now shows the whole month grouped by day, with each day collapsible, instead of a single day at a time.',
  },
];

// Storage key holding the last version whose notes were shown.
export const WHATS_NEW_KEY = 'budgetPlanner.whatsNewSeen.v1';
