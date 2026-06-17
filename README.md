# Budget Planner

A personal budgeting app to track income, expenses, and savings goals — built with React Native + Expo.

## Features
- 📊 Budget categories with spending limits
- 🎯 Savings goals (emergency fund, investments, sinking funds)
- 💰 Malaysian salary calculator (EPF / SOCSO / EIS)
- 📈 Visual charts
- 💾 Local backup & restore

## Tech stack
React Native · Expo SDK 56 · TypeScript

## Getting started
1. Clone the repo
2. Run `npm install` to install dependencies
3. Run `npx expo start` to launch
4. Scan the QR code with **Expo Go**, or press `a` (Android) / `i` (iOS)

## Project structure
The UI lives under `src/`, grouped by responsibility:

```
App.tsx               # entry point (theme + providers + <Root/>)
index.ts              # registers the root component
theme.ts              # design system (light/dark palette, gradients)
store.tsx             # app state + persistence (AsyncStorage)
salary.ts             # EPF / SOCSO / EIS / PCB salary calculator
DonutChart.tsx        # standalone chart component
src/
  lib/format.ts       # money/date/calculator helpers, constants, types
  theme/styles.ts     # StyleSheet + theme context (rebuilt on theme change)
  components/          # shared UI: primitives, inputs, charts, dialog
  screens/            # Home, Budget, Add, Insights, Profile, Transactions
  sheets/             # bottom-sheet modals (income, category, goal, …)
  app/                # Root, TabBar, ErrorBoundary
```

## Building the app
Builds are configured in [`eas.json`](eas.json) and run on [EAS Build](https://docs.expo.dev/build/introduction/).
You'll need the CLI and an Expo account once:

```bash
npm install -g eas-cli
eas login
```

| Profile | Command | Output | Use for |
|---|---|---|---|
| `development` | `eas build --profile development --platform android` | Dev-client APK | On-device development with native code |
| `preview` | `eas build --profile preview --platform android` | Internal APK | Sharing a test build with others |
| `production` | `eas build --profile production --platform android` | Play Store `.aab` | Releasing to the store |

Swap `--platform android` for `ios` to build for iOS (requires an Apple
Developer account; iOS builds can't be produced on Windows locally — EAS
handles them in the cloud).

> ⚠️ **Expo Go is for development only — it is *not* your production app.**
> Scanning the QR code in Expo Go runs your JavaScript inside Expo's generic
> prebuilt shell. To ship to users you must produce a real build with the
> `production` profile above (a signed `.aab`/`.ipa`), which bundles *your* app
> with its own icon, name, and config. Expo Go can't be published to the stores.

> 🧩 **When you add custom native code, Expo Go stops being enough.**
> Expo Go only includes the native modules in the Expo SDK. The moment you add a
> library that ships its own native code (e.g. push notifications via Firebase,
> in-app purchases, biometric auth, widgets) — or a config plugin that changes
> native files — Expo Go can no longer load it and you'll hit a
> `Cannot find native module` error. At that point switch to a **development
> build** (the `development` profile): build it once, install it on your device,
> then keep iterating on JavaScript with fast reload just like Expo Go. You only
> rebuild when the native layer changes (new native library or native config),
> not for everyday JS/TS edits. The app's current dependencies are all supported
> by Expo Go, so no dev build is required yet.

## Contributing
1. Pull the latest `main`
2. Create a branch: `git checkout -b your-feature`
3. Commit and push your branch
4. Open a Pull Request for review

## Notes
Your personal `budget-backup.json` is git-ignored — financial data stays on your device.
