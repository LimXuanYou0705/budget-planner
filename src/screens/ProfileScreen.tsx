import React, { useState, useContext } from 'react';
import { View, ScrollView, Pressable, Switch, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework, writeAsStringAsync } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { colors as C, money, tint } from '../../theme';
import { styles, ThemeCtx } from '../theme/styles';
import { useStore, archivedCategories, archivedAccounts, archivedGoals, liveGoals } from '../../store';
import { useDialog } from '../components/Dialog';
import { PressableScale, Card, Text } from '../components/primitives';
import { AccountPill } from '../components/AccountPicker';
import { GoalPill } from '../components/GoalPicker';
import { IncomeHistorySheet } from '../sheets/IncomeHistorySheet';
import { ArchiveSheet } from '../sheets/ArchiveSheet';
import { WhatsNewSheet } from '../sheets/WhatsNewSheet';
import { APP_VERSION } from '../lib/release';

function ProfileScreen({ openIncome, go, openAssets, openRisk, openVehicle, openPetrol }: any) {
  const { state, dispatch } = useStore();
  const dialog = useDialog();
  const [histOpen, setHistOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const archivedCount = archivedCategories(state).length + archivedAccounts(state).length + archivedGoals(state).length;
  const { mode, setMode } = useContext(ThemeCtx);
  const confirmReset = () =>
    dialog('Reset all data?', 'This permanently clears your income, categories and transactions.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => dispatch({ type: 'reset' }) },
    ]);

  // Save the backup as a real .json file. On Android we use the Storage Access
  // Framework so the user can drop it straight into a real folder (Downloads, etc.);
  // on iOS we hand it to the share sheet (Save to Files / iCloud).
  const saveBackupFile = async (json: string) => {
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const fileName = `budget-planner-backup-${stamp}`;
    try {
      if (Platform.OS === 'android') {
        // Ask the user to pick a folder (Downloads, etc.), then write the file into it.
        const perm = await StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted) return; // folder picker cancelled
        const uri = await StorageAccessFramework.createFileAsync(perm.directoryUri, fileName, 'application/json');
        await writeAsStringAsync(uri, json);
        dialog('Backup saved', `${fileName}.json was saved to the folder you picked.`);
      } else {
        const file = new File(Paths.document, `${fileName}.json`);
        if (file.exists) file.delete();
        file.create();
        file.write(json);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your budget backup' });
        } else {
          dialog('Backup saved', 'Saved to:\n' + file.uri);
        }
      }
    } catch (e: any) {
      dialog('Backup failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Backup copies the data to the clipboard — this works in Expo Go and in real builds
  // alike, unlike picking a file (which Expo Go can't read back). "Save as file" is
  // offered too, for durable storage.
  const exportData = async () => {
    try {
      const json = JSON.stringify({ ...state, version: 2 }, null, 2);
      await Clipboard.setStringAsync(json);
      dialog(
        'Backup copied',
        'Your backup is on the clipboard. Paste it somewhere safe — Notes, an email to yourself, or Google Drive — so you can restore it later.',
        [
          { text: 'Done' },
          { text: 'Save as file', onPress: () => saveBackupFile(json) },
        ],
      );
    } catch (e: any) {
      dialog('Backup failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Shared: validate the restored JSON text, then confirm + apply.
  const applyRestore = (raw: string) => {
    let parsed: any;
    try {
      parsed = JSON.parse(raw.trim());
    } catch {
      dialog('Restore failed', "That backup couldn't be read. Make sure it's the complete backup you saved.");
      return;
    }
    const looksLikeBackup =
      parsed && typeof parsed === 'object' &&
      (parsed.version === 2 ||
        Array.isArray(parsed.transactions) ||
        Array.isArray(parsed.categories) ||
        Array.isArray(parsed.goals) ||
        Array.isArray(parsed.assetRecords));
    if (!looksLikeBackup) {
      dialog('Not a backup', 'That does not look like a Budget Planner backup.');
      return;
    }
    dialog('Restore backup?', 'This replaces all of your current data with the backup. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', style: 'destructive', onPress: () => dispatch({ type: 'importState', raw: parsed }) },
    ]);
  };

  // Restore from the clipboard (works on every build).
  const restoreFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text || !text.trim()) {
        dialog('Nothing to restore', 'First copy your backup text: open the backup you saved, copy all of it, then try again.');
        return;
      }
      applyRestore(text);
    } catch (e: any) {
      dialog('Restore failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // Restore from a picked .json file. Works in a real build; Expo Go can't read picked
  // files, so on failure we steer the user to the clipboard option instead.
  const restoreFromFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const picked = new File(res.assets[0].uri);
      const local = new File(Paths.document, 'budget-restore-temp.json');
      let content = '';
      try { if (local.exists) local.delete(); picked.copy(local); content = local.textSync(); }
      catch { try { content = picked.textSync(); } catch {} }
      try { if (local.exists) local.delete(); } catch {}
      if (!content) {
        dialog('Could not read that file', 'Reading a picked file is blocked in Expo Go — it works in the installed app. For now, copy your backup and use "Paste from clipboard".', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Paste from clipboard', onPress: restoreFromClipboard },
        ]);
        return;
      }
      applyRestore(content);
    } catch (e: any) {
      dialog('Restore failed', 'Error: ' + String(e?.message ?? e));
    }
  };

  // "Restore data" lets the user choose where their backup lives.
  const importData = () => {
    dialog('Restore backup', 'Where is your backup?', [
      { text: 'Pick a file', onPress: restoreFromFile },
      { text: 'Paste from clipboard', onPress: restoreFromClipboard },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const Row = ({ icon, label, value, onPress, danger }: any) => (
    <PressableScale onPress={onPress ?? (() => {})} style={styles.setRow}>
      <View style={[styles.setIc, { backgroundColor: tint(danger ? C.danger : C.primary, '18') }]}>
        <Ionicons name={icon} size={18} color={danger ? C.danger : C.primary} />
      </View>
      <Text style={[styles.setLabel, danger && { color: C.danger }]}>{label}</Text>
      {value ? <Text style={styles.setValue}>{value}</Text> : null}
      {onPress && !value ? <Ionicons name="chevron-forward" size={18} color={C.faint} /> : null}
    </PressableScale>
  );

  return (
    <>
    <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>Profile</Text>
      <Card style={{ paddingVertical: 6 }}>
        <Row icon="cash-outline" label="Monthly income" value={state.income > 0 ? `RM${money(state.income)}` : 'Not set'} onPress={openIncome} />
        <View style={styles.setDivider} />
        <Row icon="time-outline" label="Income history" value={state.incomeHistory.length ? `${state.incomeHistory.length} change${state.incomeHistory.length === 1 ? '' : 's'}` : 'None yet'} onPress={() => setHistOpen(true)} />
        <View style={styles.setDivider} />
        <Row icon="briefcase-outline" label="Assets" value={state.assetRecords.length ? `${state.assetRecords.length} record${state.assetRecords.length === 1 ? '' : 's'}` : 'None yet'} onPress={openAssets} />
        <View style={styles.setDivider} />
        <Row icon="archive-outline" label="Archived" value={archivedCount > 0 ? String(archivedCount) : 'None'} onPress={() => setArchiveOpen(true)} />
        <View style={styles.setDivider} />
        <Row icon="globe-outline" label="Currency" value="Ringgit (RM)" />
        <View style={styles.setDivider} />
        <Row icon="sparkles-outline" label="What's new" onPress={() => setWhatsNewOpen(true)} />
        <View style={styles.setDivider} />
        <Row icon="information-circle-outline" label="Budget Planner" value={`v${APP_VERSION}`} />
      </Card>

      {/* Vehicles are setup for the fuel tracking, so they sit with the thing
          they configure rather than in the general settings list. */}
      <Card style={{ paddingVertical: 14, marginTop: 16 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted, marginBottom: 6, marginLeft: 2, letterSpacing: 0.5 }}>FUEL</Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18, marginLeft: 2, marginBottom: 4 }}>
          Add what you fill up, then switch on fuel tracking for your petrol category. The odometer and litres you log are what make km/L knowable.
        </Text>
        <Row
          icon="car-outline"
          label="Vehicles"
          value={state.vehicles.length ? `${state.vehicles.length}` : 'None yet'}
          onPress={() => openVehicle()}
        />
        <View style={styles.setDivider} />
        <Row icon="speedometer-outline" label="Fuel economy" onPress={openPetrol} />
      </Card>

      {/* A sub-app, in its own card rather than in the list above, because it
          shares nothing with the budget: its accounts are broker equity and its
          figures never reach what you have left to spend. */}
      <Card style={{ paddingVertical: 14, marginTop: 16 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted, marginBottom: 6, marginLeft: 2, letterSpacing: 0.5 }}>TRADING</Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18, marginLeft: 2, marginBottom: 4 }}>
          Work out how much margin your open lots tie up, and whether it still fits the account behind them.
        </Text>
        <Row
          icon="speedometer-outline"
          label="Risk calculator"
          value={state.riskAccounts.length ? `${state.riskAccounts.length} account${state.riskAccounts.length === 1 ? '' : 's'}` : 'Not set up'}
          onPress={openRisk}
        />
      </Card>

      {/* Income is posted as a real record on the 1st, so it can be seen, edited
          and reconciled like anything else. All this setting decides is which
          account it lands in. */}
      <Card style={{ paddingVertical: 14, marginTop: 16 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted, marginBottom: 6, marginLeft: 2, letterSpacing: 0.5 }}>WHERE YOUR INCOME LANDS</Text>
        <Text style={{ color: C.muted, fontWeight: '600', fontSize: 12.5, lineHeight: 18, marginLeft: 2 }}>
          On the 1st of each month your income is added as a record. Pick the account it goes into and your balances will tally.
        </Text>
        <View style={{ marginTop: 10, flexDirection: 'row' }}>
          <AccountPill value={state.salaryAccountId} onChange={(id) => dispatch({ type: 'setSalaryAccount', accountId: id })} label="Pick an account" />
        </View>
      </Card>

      <Card style={{ paddingVertical: 14, marginTop: 16 }}>
        <Text style={{ fontSize: 12.5, fontWeight: '700', color: C.muted, marginBottom: 10, marginLeft: 2, letterSpacing: 0.5 }}>APPEARANCE</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['system', 'light', 'dark'] as const).map((m) => {
            const on = mode === m;
            const lbl = m === 'system' ? 'System' : m === 'light' ? 'Light' : 'Dark';
            const ic = m === 'system' ? 'phone-portrait-outline' : m === 'light' ? 'sunny-outline' : 'moon-outline';
            return (
              <PressableScale key={m} onPress={() => setMode(m)} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: on ? C.primary : C.primarySoft }}>
                <Ionicons name={ic as any} size={18} color={on ? C.onPrimary : C.primary} />
                <Text style={{ marginTop: 5, fontSize: 12.5, fontWeight: '700', color: on ? C.onPrimary : C.inkSoft }}>{lbl}</Text>
              </PressableScale>
            );
          })}
        </View>
      </Card>
      <Card style={{ paddingVertical: 10, marginTop: 16 }}>
        <View style={styles.setRow}>
          <View style={[styles.setIc, { backgroundColor: tint(C.positive, '18') }]}>
            <Ionicons name="sparkles-outline" size={18} color={C.positive} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.setLabel}>Auto-save leftover</Text>
            <Text style={{ color: C.muted, fontSize: 11.5, fontWeight: '600', marginTop: 1 }}>At month-end, sweep what's left into Savings</Text>
          </View>
          <Switch
            value={state.sweepEnabled}
            onValueChange={(v) => dispatch({ type: 'setSweepEnabled', value: v })}
            trackColor={{ true: C.primary, false: C.line }}
            thumbColor="#fff"
          />
        </View>

        {/* Which goal receives the sweep. "New Savings goal" leaves it unset, so
            the next sweep creates one — the original behaviour. */}
        {state.sweepEnabled ? (
          <View style={{ marginTop: 4 }}>
            <Text style={[styles.fieldLabel, { marginTop: 6 }]}>Sweep into</Text>
            <View style={{ flexDirection: 'row' }}>
              <GoalPill
                value={state.sweepGoalId}
                onChange={(id) => dispatch({ type: 'setSweepGoal', goalId: id })}
                label="Sweep into"
                noneLabel="New Savings goal"
                noneSub="One is created the first time a month is swept"
              />
            </View>
          </View>
        ) : null}
      </Card>
      <Card style={{ paddingVertical: 6, marginTop: 16 }}>
        <Row icon="cloud-upload-outline" label="Back up data" onPress={exportData} />
        <View style={styles.setDivider} />
        <Row icon="cloud-download-outline" label="Restore data" onPress={importData} />
      </Card>
      <Card style={{ paddingVertical: 6, marginTop: 16 }}>
        <Row icon="trash-outline" label="Reset all data" onPress={confirmReset} danger />
      </Card>
      <Text style={styles.footNote}>Your data lives only on this phone.</Text>
    </ScrollView>
    <IncomeHistorySheet visible={histOpen} onClose={() => setHistOpen(false)} />
    <ArchiveSheet visible={archiveOpen} onClose={() => setArchiveOpen(false)} />
    <WhatsNewSheet visible={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} all />
    </>
  );
}

export { ProfileScreen };
