import type { IconName } from './format';

// Keep in step with `version` in package.json and app.json. Kept as a plain
// constant rather than read from package.json so the release notes and the
// version they describe can never drift apart.
export const APP_VERSION = '1.2.0';

export type ReleaseNote = { icon: IconName; title: string; body: string };
export type Release = { version: string; notes: ReleaseNote[] };

// Every release, newest first. The pop-up after an update shows only the top
// entry — nobody wants a wall of history they've already read — while Profile →
// What's new lists them all, so an older change is still findable later.
export const RELEASES: Release[] = [
  {
    version: '1.2.0',
    notes: [
      {
        icon: 'cash-outline',
        title: 'Your income is now a record',
        body: 'On the 1st of each month it is added as a real income entry you can open, edit or delete — and it lands in the account you choose under Profile, so your balances tally.',
      },
      {
        icon: 'add-circle-outline',
        title: 'Save and pay out from Add',
        body: "Two new kinds of record sit alongside Expense, Income and Transfer. Save sets money aside into a goal; Pay out spends a fund on what it was for. Neither is stuck on the Budget page any more.",
      },
      {
        icon: 'today-outline',
        title: 'Savings have dates and notes',
        body: 'Every contribution and pay-out is a dated record. Open a goal, step through the months, and see what you added, what you spent, and what the sweep put in.',
      },
      {
        icon: 'sparkles-outline',
        title: 'Swept leftovers are recorded too',
        body: "When a month finishes, the leftover moved into savings is written down as a Save dated on that month's last day, instead of just appearing.",
      },
      {
        icon: 'pricetags-outline',
        title: 'Income has its own categories',
        body: 'Label where money came from — Salary, Bonus, a refund — from a list of its own, so picking one never offers you "Groceries". Your budget cards stay about spending.',
      },
      {
        icon: 'lock-closed-outline',
        title: 'Track savings you can’t spend',
        body: "Turn off “Counts as available” on a goal — EPF, a locked deposit — and it keeps its balance and history but stays out of computed assets, so what you reconcile against your accounts is money you could really move.",
      },
      {
        icon: 'archive-outline',
        title: 'Archive instead of delete',
        body: "A category your records already use can't be deleted without changing what they say, so it is archived instead. Profile → Archived lists everything retired, ready to restore.",
      },
      {
        icon: 'link-outline',
        title: 'Pay-outs stay in step',
        body: 'A fund payment and its expense are one event. Edit or delete either and the other follows, so a goal can never claim money that has already been spent.',
      },
      {
        icon: 'hand-left-outline',
        title: 'No more buzzing while you scroll',
        body: 'Cards used to vibrate the moment a finger touched them. They now respond to a tap and stay quiet during a swipe.',
      },
    ],
  },
  {
    version: '1.1.0',
    notes: [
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
    ],
  },
];

// What changed in APP_VERSION — what the after-update pop-up shows.
export const WHATS_NEW: ReleaseNote[] = RELEASES[0].notes;

// Storage key holding the last version whose notes were shown.
export const WHATS_NEW_KEY = 'budgetPlanner.whatsNewSeen.v1';
