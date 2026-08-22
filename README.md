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
  screens/            # Home, Budget, Add, Insights, Profile, Transactions,
                      #   Assets, AssetRecord, Risk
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

## Backups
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

## Notes
Your personal `budget-backup.json` is git-ignored — financial data stays on your device.
