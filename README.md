# 💜 Budget Planner

A private, offline-first personal budgeting app for tracking income, expenses, and savings goals — built with React Native + Expo. Designed with a premium light/dark UI and tuned for Malaysian users (RM currency, EPF / SOCSO / EIS salary math).

<p>
  <img alt="Expo SDK 56" src="https://img.shields.io/badge/Expo-SDK%2056-000020?logo=expo&logoColor=white">
  <img alt="React Native" src="https://img.shields.io/badge/React%20Native-0.85-61DAFB?logo=react&logoColor=black">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Android%20%C2%B7%20iOS-lightgrey">
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-green">
</p>

> **Privacy first:** the app has no server, no account, and no analytics. Every ringgit you enter stays on your device. See [PRIVACY.md](PRIVACY.md).

## ✨ Features

- 📊 **Zero-based budgeting** — categories with spending limits, every ringgit assigned
- 🕰️ **Budget history** — change a budget from any month; earlier months keep what they had
- 🏦 **Categories keep what they don't spend** — unspent budget stays with its category month after month, ready for a bigger buy; it counts toward Total saved
- 🎯 **Savings goals** — emergency fund, investments, and sinking funds (with monthly targets)
- ✨ **Auto-save at month end** — income that no budget claimed is moved into your Savings goal automatically
- 🔁 **Recurring bills** — auto-posted each month on their due day
- 💰 **Malaysian salary calculator** — EPF / SOCSO / EIS / PCB deductions
- 📈 **Insights** — Spending and Savings views: trends, a donut of where the money went / where your savings sit, and transactions filterable by category and date range
- 🔎 **Category detail** — tap a category to see this month's spend vs budget, what it has kept, its budget history and its transactions
- ⚡ **Fast logging** — category picker remembers your most recent choices; 250+ icons and 50+ colours to tell categories apart
- 🧭 **Stays tidy as you grow** — collapsible sections, a five-category preview with "Show all", and every sheet drags down to close
- 🗓️ **Any-day logging** — record transactions on past days, not just today
- 🌗 **Light & dark themes** — follows the system, or pick your own
- 💾 **Local backup & restore** — export/import your data as JSON, no cloud required

## 🧰 Tech stack

React Native · Expo SDK 56 · TypeScript · Reanimated + Gesture Handler · AsyncStorage

## 🚀 Getting started

```bash
git clone https://github.com/LimXuanYou0705/budget-planner.git
cd budget-planner
npm install
npx expo start
```

Then scan the QR code with **Expo Go**, or press `a` (Android) / `i` (iOS).

Run the unit tests (pure logic: kept-budget maths, the month-end sweep, the data migration, calculator parsing, category ordering) with:

```bash
npm test
```

In development builds, **Profile → Load sample data (dev)** fills the app with five months of example data. It never appears in a release build.

## 💡 How savings are counted

- Each category has a monthly budget. **Whatever it doesn't spend in a finished month stays with that category** ("kept"), so next month it has its budget *plus* what it kept. A RM150 Shopping budget untouched in June and July gives RM450 to spend in August — log the purchase as Shopping, nothing extra to do.
- A category never goes into debt: spending past budget + kept is covered by that month's unassigned income, and it restarts at zero.
- **Total saved = money in goals + budget kept by categories.** Home, Budget and Insights all show the same figure.
- At month end, only the income that **no budget claimed** is moved into your Savings goal. Your own goal contributions are separate and never touched.
- Budgets keep a history: change a budget "from" a month and earlier months keep their old figure.

Upgrading from a version before 1.1.0? On first launch the app moves past leftovers that the old rule had swept into the Savings goal back into "kept in categories". Total saved is unchanged — only the split is. Back up first (Profile → Back up data) as a precaution.

## 🗂️ Project structure

The UI lives under `src/`, grouped by responsibility:

```
App.tsx               # entry point (theme + providers + <Root/>)
index.ts              # registers the root component
theme.ts              # design system (light/dark palette, gradients, money helpers)
store.tsx             # app state + persistence (AsyncStorage), reducer + selectors
salary.ts             # EPF / SOCSO / EIS / PCB salary calculator
DonutChart.tsx        # standalone donut chart
src/
  lib/                # pure logic: money/date/calculator helpers, kept-budget maths (kept.ts),
                      #   category ordering, icon & colour catalogues, persisted UI prefs, sample data
  lib/__tests__/      # Jest unit tests for the above
  theme/styles.ts     # StyleSheet + theme context (rebuilt on theme change)
  components/         # shared UI: primitives, inputs, charts, flip card, collapsible section,
                      #   pickers (category, icon, colour, date range), filter bar, dialog
  screens/            # Home, Budget, Add, Insights, Profile, Transactions
  sheets/             # bottom-sheet modals: income, category, category detail, goal,
                      #   savings detail, recurring, transaction, welcome
  app/                # Root, TabBar, ErrorBoundary
```

## 📦 Building the app

Builds are configured in [`eas.json`](eas.json) and run in the cloud on [EAS Build](https://docs.expo.dev/build/introduction/). One-time setup:

```bash
npm install -g eas-cli
eas login
```

| Profile | Command | Output | Use for |
|---|---|---|---|
| `development` | `eas build --profile development --platform android` | Dev-client APK | On-device dev with native code |
| `preview` | `eas build --profile preview --platform android` | Internal APK | Sideloading a test build |
| `production` | `eas build --profile production --platform android` | Play Store `.aab` | Releasing to the store |

Swap `--platform android` for `ios` to build for iOS (requires an Apple Developer account; iOS binaries are produced in EAS's cloud, so they build fine from Windows).

> ⚠️ **Expo Go is for development only.** It runs your JavaScript inside Expo's generic prebuilt shell. To ship to users, produce a real build with the `production` profile (a signed `.aab` / `.ipa`) — that bundles *your* app with its own icon, name, and config. Expo Go can't be published to the stores.
>
> 🧩 When you add a library that ships its own **native code** (push notifications, in-app purchases, biometrics, widgets…), Expo Go can no longer load it — switch to a **development build**. The current dependencies are all Expo-Go-compatible, so no dev build is required yet.

## 🤝 Contributing

1. Pull the latest `main`
2. Create a branch: `git checkout -b your-feature`
3. Commit and push your branch
4. Open a Pull Request for review

## 🔒 Privacy & data

All data is stored **locally** on your device via AsyncStorage — nothing is transmitted. Your personal `*-backup.json` exports are git-ignored so financial data never lands in the repo. Full policy: [PRIVACY.md](PRIVACY.md).

## 📄 License

Released under the [MIT License](LICENSE).
