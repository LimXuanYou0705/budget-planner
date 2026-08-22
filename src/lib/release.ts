import type { IconName } from './format';

// Keep in step with `version` in package.json and app.json. Kept as a plain
// constant rather than read from package.json so the release notes and the
// version they describe can never drift apart.
export const APP_VERSION = '1.4.0';

export type ReleaseNote = { icon: IconName; title: string; body: string };
export type Release = { version: string; notes: ReleaseNote[] };

// Every release, newest first. The pop-up after an update shows only the top
// entry — nobody wants a wall of history they've already read — while Profile →
// What's new lists them all, so an older change is still findable later.
export const RELEASES: Release[] = [
  {
    version: '1.4.0',
    notes: [
      {
        icon: 'speedometer-outline',
        title: 'Petrol tracker',
        body: 'Switch on fuel tracking for your petrol category, add the car under Profile, and every fill asks for its odometer and litres. The petrol page — the button beside the Insights title — turns those into km/L, L/100km and RM/km over time.',
      },
      {
        icon: 'calculator-outline',
        title: 'Any two numbers fill in the third',
        body: 'Type the price and the litres and the total appears; correct the total from the receipt and the price follows. The price per litre is remembered as you type it, so next time it is already there.',
      },
      {
        icon: 'car-sport-outline',
        title: 'Part-fills are handled honestly',
        body: 'Economy can only be measured between two full tanks, so a top-up still records its litres and its cost but does not invent a reading. Its fuel is charged against the next full tank — the distance it was actually burned over.',
      },
      {
        icon: 'alert-circle-outline',
        title: 'A wrong odometer is named, not averaged in',
        body: 'If a reading goes backwards the page says how many it left out rather than quietly moving your average, and the fill is one tap away so you can fix it.',
      },
      {
        icon: 'create-outline',
        title: 'The edit form matches the add form',
        body: 'Editing a transaction now picks its account from the same dropdown, and the category pill hugs its label instead of sitting in a fixed-width box.',
      },
      {
        icon: 'square-outline',
        title: 'The type selector has all four sides',
        body: 'Inside a sheet it was drawn on the same colour as the sheet itself, so only its shadow showed — and that shadow falls downward, which left an edge on the top and bottom but none at the sides.',
      },
    ],
  },
  {
    version: '1.3.0',
    notes: [
      {
        icon: 'speedometer-outline',
        title: 'Risk calculator',
        body: 'A tool for leveraged trading, under Profile. Pick a trading account, log the lots you hold, and it works out the margin they tie up — price × multiplier × quantity, added up and shown against the balance behind them.',
      },
      {
        icon: 'warning-outline',
        title: 'It tells you when you are over',
        body: 'The moment your open margin passes the account balance, the page turns red and says so plainly, with the amount you are over by. No reading a number and working out what it means.',
      },
      {
        icon: 'pie-chart-outline',
        title: 'See what each lot is costing you',
        body: "Every position shows its own margin and its share of the total, with the working — price, multiplier and quantity — underneath, so a figure that looks wrong can be traced without opening the form.",
      },
      {
        icon: 'lock-closed-outline',
        title: 'Kept apart from your budget',
        body: 'Trading accounts are not budget accounts. Nothing in the risk calculator reaches your goals, your transactions or what you have left to spend — margin is not money you can spend.',
      },
      {
        icon: 'calendar-outline',
        title: 'A calendar on Home',
        body: "Switch this month's records between the day list and a month grid. Each day carries how it went — the net on All, or just the kind you filtered to — shaded so a heavy week stands out at a glance. Tap a day to open it.",
      },
      {
        icon: 'analytics-outline',
        title: 'Two new charts on Insights',
        body: 'A line showing what you have moving across the period, with a dot for each asset record so you can see the gap between what the app worked out and what you actually held. Plus a cash-flow line whose slice follows the period — daily over a month, weekly over a quarter, monthly over a year.',
      },
      {
        icon: 'sync-outline',
        title: 'One answer for "total saved"',
        body: 'Whether locked savings count is now an app-wide choice. Flip it on the Budget savings card and the back of the Home card and the new Insights chart both follow, instead of each quoting a different figure.',
      },
      {
        icon: 'eye-off-outline',
        title: 'Insights hides amounts too',
        body: 'The privacy switch now reaches the Insights page — the charts, their axes and the totals above them. Shapes and proportions stay, so the page is still readable without showing the numbers.',
      },
      {
        icon: 'phone-portrait-outline',
        title: 'No more accidental tab swipes',
        body: 'Pages no longer slide sideways to the next tab. Every screen is a tall scroll with horizontal strips inside it, and a thumb that drifted while scrolling kept throwing you onto Budget.',
      },
      {
        icon: 'keypad-outline',
        title: 'The keyboard stays down',
        body: 'Typing a name, then entering an amount, used to bring the keyboard back over the form the moment you pressed = on the calculator. It now stays out of the way — on the date picker too.',
      },
    ],
  },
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
