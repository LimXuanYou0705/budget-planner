import AsyncStorage from '@react-native-async-storage/async-storage';

// The account you tagged last, so the Add screen can preselect it. Kept in its
// own key rather than inside the budget blob: it is a UI convenience, not data
// worth backing up or restoring onto another device.
const KEY = 'budgetPlanner.lastAccount.v1';

export async function loadLastAccount(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberLastAccount(id: string | null) {
  if (id) AsyncStorage.setItem(KEY, id).catch(() => {});
  else AsyncStorage.removeItem(KEY).catch(() => {});
}
