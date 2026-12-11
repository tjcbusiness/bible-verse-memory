import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Everything is saved on the phone. Signed in, your collections (as references), progress,
// practice days and some settings are kept in your account too (sync.js); `sync` is that
// module's own bookkeeping. Bible text only ever lives on the phone. The ESV key is built into the app (see esv.js);
// older versions kept a key typed in Settings under vm_key, which is removed on load.
const OLD_KEY_NAME = 'vm_key';

async function get(k, d) {
  try {
    const v = await AsyncStorage.getItem('vm_' + k);
    return v === null ? d : JSON.parse(v);
  } catch (e) { return d; }
}
export function set(k, v) {
  if (DEMO) return;   // demo data is never saved
  AsyncStorage.setItem('vm_' + k, JSON.stringify(v)).catch(() => {});
}

async function forgetOldKey() {
  try {
    if (Platform.OS === 'web') await AsyncStorage.removeItem(OLD_KEY_NAME);
    else await SecureStore.deleteItemAsync(OLD_KEY_NAME);
  } catch (e) {}
}

// Folders: [{id, name, verses:[{ref, tr, book, chap, from, to, text}], mode:'one'|'all', selected}]
// `tr` is the translation the saved text is in. Verses saved before tags existed are ESV.
export async function loadAll() {
  const [saved, , reader, rate, voice, progress, onboarded, translation, days, seenBadges, levelSeen, syncState] = await Promise.all([
    get('folders', null), forgetOldKey(), get('reader', 'esv'), get('rate', '0.9'), get('voice', ''), get('progress', {}),
    get('onboarded', false), get('translation', 'ESV'), get('days', []), get('achievements', null), get('level', null),
    get('sync', null),
  ]);
  const folders = saved && saved.map((f) => ({ ...f, verses: f.verses.map((v) => (v.tr ? v : { ...v, tr: 'ESV' })) }));
  return {
    folders: folders || [{ id: 'f' + Date.now(), name: 'First verses', verses: [], mode: 'one', selected: 0 }],
    reader, rate, voice, progress, onboarded, translation, days, seenBadges, levelSeen, sync: syncState,
    ...(DEMO ? demoData(DEMO) : {}),
  };
}

// ---------- Demo states (web, development only) ----------
// Open the web preview with #demo=populated, #demo=empty, #demo=celebrate or #demo=shades (add &theme=dark)
// to see a state with sample data. Nothing is saved while a demo is showing.
const hash = Platform.OS === 'web' && typeof __DEV__ !== 'undefined' && __DEV__ && typeof location !== 'undefined' ? location.hash : '';
export const DEMO = (hash.match(/demo=(\w+)/) || [])[1] || null;
export const DEMO_THEME = (hash.match(/theme=(\w+)/) || [])[1] || null;

function demoData(kind) {
  const now = new Date();
  const day = (n, h = 9) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, h).getTime();
  if (kind === 'empty') return { progress: {}, days: [], seenBadges: [], levelSeen: 1, onboarded: true };
  // seenBadges null: everything already earned counts as seen. #demo=celebrate shows them all as new,
  // one at a time, then the level-up (levelSeen 1).
  // Psalms: 7 verses memorized (3 this week), Psalm 119:11 heard today.
  const ps = (c, v) => 19000000 + c * 1000 + v;
  const progress = {
    [ps(1, 1)]: [0, day(30), 0], [ps(1, 2)]: [0, day(30), 0], [ps(1, 3)]: [0, day(23), 0], [ps(23, 1)]: [0, day(16), 0],
    [ps(23, 2)]: [0, day(2), 0], [ps(23, 3)]: [0, day(1), 0], [ps(119, 11)]: [3, day(1), day(0)],
  };
  // #demo=shades: Psalm 2 heard 1 to 40 times, to see the heard shading.
  if (kind === 'shades') [1, 2, 3, 4, 6, 8, 10, 13, 16, 20, 25, 40].forEach((n, i) => { progress[ps(2, i + 1)] = [n, 0, day(0)]; });
  const key = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const days = [0, 1, 2, 3, 16, 17, 18, 19, 20, 21, 23, 30].map((n) => key(day(n)));
  return { progress, days, seenBadges: kind === 'celebrate' ? [] : null, levelSeen: kind === 'celebrate' ? 1 : null, onboarded: true };
}
