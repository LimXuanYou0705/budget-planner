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
- 🎯 **Savings goals** — emergency fund, investments, and sinking funds (with monthly targets)
- ✨ **Auto-save leftover** — sweeps each finished month's leftover into savings automatically
- 🔁 **Recurring bills** — auto-posted each month on their due day
- 💰 **Malaysian salary calculator** — EPF / SOCSO / EIS / PCB deductions
- 🏦 **Assets register** — where your money sits, with account tagging and transfers
- 📉 **Risk calculator** — position sizing relative to one account's balance
- ⛽ **Petrol tracker** — fuel fill-ups per vehicle, with odometer grouping
- 📈 **Insights** — spending & savings trends, category donut, per-month breakdowns
- 🗓️ **Any-day logging** — record transactions on past days, not just today
- 🙈 **Hide amounts** — an eye toggle masks figures on Home and Budget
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

## 🗂️ Project structure

The UI lives under `src/`, grouped by responsibility:

```
App.tsx               # entry point (theme + providers + <Root/>)
index.ts              # registers the root component
theme.ts              # design system (light/dark palette, gradients, money helpers)
store.tsx             # app state + persistence (AsyncStorage), reducer + selectors
salary.ts             # EPF / SOCSO / EIS / PCB salary calculator
DonutChart.tsx        # standalone donut chart
FlipCard.tsx          # animated flip card (home balance ⇄ total saved)
src/
  lib/                # money/date/calculator helpers, periods, fuel & risk math, privacy
  theme/styles.ts     # StyleSheet + theme context (rebuilt on theme change)
  components/         # shared UI: primitives, inputs, charts, pickers, dialog
  screens/            # Home, Budget, Add, Insights, Profile, Transactions,
                      #   Assets, AssetRecord, Petrol, Risk
  sheets/             # bottom-sheet modals (income, category, goal, fuel, vehicle, …)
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

### Building locally, without EAS

The free plan caps how many Android builds you get each month. When you run out —
`This account has used its Android builds from the Free plan this month` — the
same build runs on your own machine. EAS is only doing this in the cloud.

> `eas build --local` is **macOS/Linux only**. On Windows it needs WSL, so use
> Gradle directly as below.

**One-time setup.** You need **JDK 17** and the **Android SDK** (both come with
Android Studio), and two environment variables pointing at them:

```bash
setx JAVA_HOME "C:\Program Files\Java\jdk-17"
```

```bash
setx ANDROID_HOME "%LOCALAPPDATA%\Android\Sdk"
```

`setx` only affects *new* terminals — open a fresh one before building. If Gradle
says `JAVA_HOME is set to an invalid directory`, that variable is pointing
somewhere that no longer exists; `(Get-Command java).Source` shows where the JDK
really is.

**Build.** `android/` is generated and git-ignored, so this never dirties the repo:

```bash
npx expo prebuild --platform android --clean
```

| Want | Command | Output |
|---|---|---|
| Installable APK | `cd android && .\gradlew.bat assembleRelease` | `android/app/build/outputs/apk/release/app-release.apk` |
| Play Store bundle | `cd android && .\gradlew.bat bundleRelease` | `android/app/build/outputs/bundle/release/app-release.aab` |
| Build **and** install to a plugged-in phone | `npx expo run:android --variant release` | installed directly |

The first run takes several minutes while Gradle downloads its dependencies;
later builds are far quicker.

> ⚠️ **A local build is signed with a different key than your EAS builds.**
> Android refuses to install an app over one signed by another key, so you'll get
> *"App not installed"* and the only fix is uninstalling — which **wipes all your
> data**, since it lives on the device. Either **Profile → Back up data** first
> and restore afterwards, or download the EAS keystore (`eas credentials` →
> Android → production) and point `android/app/build.gradle` at it so the builds
> stay upgrade-compatible.

> 🔢 **`eas.json` uses `appVersionSource: "remote"`**, so EAS has been assigning
> `versionCode` server-side. A local build doesn't know those numbers and starts
> at `1`. Fine for sideloading; before submitting to Play, set
> `android.versionCode` in `app.json` above whatever EAS last used.

## 💾 Backups

**Profile → Back up data** writes the entire app state as JSON, so a restore
brings back everything the app knows: income history, categories, transactions,
goals and their savings records, recurring rules, the assets register, and the
risk calculator's accounts and positions.

Restore rebuilds that JSON through a **whitelist** in `loadState` — a field it
doesn't name is dropped. So when you add anything to `State`, add it there too,
or it will silently vanish on the next launch.

What a backup deliberately leaves behind is the handful of *device* preferences
that live under their own storage keys: theme, hide-amounts, whether locked
savings count, and the onboarding/what's-new flags. Those describe this phone,
not your money, and a restore shouldn't quietly re-hide your figures.

## 🤝 Contributing

1. Pull the latest `main`
2. Create a branch: `git checkout -b your-feature`
3. Commit and push your branch
4. Open a Pull Request for review

## 🔒 Privacy & data

All data is stored **locally** on your device via AsyncStorage — nothing is transmitted. Your personal `*-backup.json` exports are git-ignored so financial data never lands in the repo. Full policy: [PRIVACY.md](PRIVACY.md).

## 📄 License

Released under the [MIT License](LICENSE).
