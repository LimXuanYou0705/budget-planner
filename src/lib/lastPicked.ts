import AsyncStorage from '@react-native-async-storage/async-storage';

// What you last CHOSE in the Add form — not what you last saved.
//
// Picking an account and then backing out still counts. The choice was
// deliberate either way, and having to make it again is exactly the annoyance
// this exists to remove. Writing only on save meant an abandoned form silently
// left the old default in place, which is the confusing half of both behaviours.
//
// Stored as one blob so the pair can never be half-written, and `null` is a real
// remembered value: deliberately choosing Unassigned is a choice like any other.
const KEY = 'budgetPlanner.lastPicked.v1';

export type LastPicked = { accountId: string | null; goalId: string | null };

// Kept in memory as well as on disk. The Add screen is mounted fresh every time
// it opens, and reading storage is async — without this the pills would render
// empty for a frame and then fill in, which looks like a glitch.
let cache: LastPicked = { accountId: null, goalId: null };
let loaded = false;

// Synchronous, for the very first render. null means "not read from disk yet",
// which only happens once per app launch.
export const peekLastPicked = (): LastPicked | null => (loaded ? cache : null);

export const loadLastPicked = async (): Promise<LastPicked> => {
  if (loaded) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      cache = {
        accountId: typeof p?.accountId === 'string' ? p.accountId : null,
        goalId: typeof p?.goalId === 'string' ? p.goalId : null,
      };
    }
  } catch {
    // unreadable or corrupt — start with nothing remembered
  }
  loaded = true;
  return cache;
};

const persist = () => {
  loaded = true; // a choice is itself the freshest state; never overwrite it with disk
  AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
};

export const rememberAccount = (accountId: string | null) => { cache = { ...cache, accountId }; persist(); };
export const rememberGoal = (goalId: string | null) => { cache = { ...cache, goalId }; persist(); };
