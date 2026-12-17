import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

// Demande de note via la fenêtre officielle d'Apple et de Google, à un moment
// où le lecteur est content : après quelques jours d'usage, pendant la lecture
// d'un article. Apple et Google limitent eux-mêmes l'affichage (3 fois par an
// sur iOS) ; on espace en plus nos demandes.
const KEY = 'reviewPrompt';
const MIN_LAUNCHES = 5;
const MIN_DAYS_SINCE_FIRST_LAUNCH = 3;
const DAYS_BETWEEN_ASKS = 120;
const DAY_MS = 24 * 60 * 60 * 1000;

type State = { launches: number; firstLaunch: number; lastAsked?: number };

async function read(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch {}
  return { launches: 0, firstLaunch: Date.now() };
}

async function write(state: State) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
}

export async function recordLaunch() {
  const state = await read();
  await write({ ...state, launches: state.launches + 1 });
}

export function isEligible(state: State, now: number) {
  if (state.launches < MIN_LAUNCHES) return false;
  if (now - state.firstLaunch < MIN_DAYS_SINCE_FIRST_LAUNCH * DAY_MS) return false;
  if (state.lastAsked && now - state.lastAsked < DAYS_BETWEEN_ASKS * DAY_MS) return false;
  return true;
}

export async function maybeAskForReview() {
  const state = await read();
  const now = Date.now();
  if (!isEligible(state, now)) return;
  try {
    if (!(await StoreReview.hasAction())) return;
    await write({ ...state, lastAsked: now });
    await StoreReview.requestReview();
  } catch {}
}
