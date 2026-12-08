import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Everything is saved on the phone only. The ESV key goes in the phone's
// secure storage (Keychain); it is never written to the project or sent
// anywhere except api.esv.org.
const KEY_NAME = 'vm_key';

async function get(k, d) {
  try {
    const v = await AsyncStorage.getItem('vm_' + k);
    return v === null ? d : JSON.parse(v);
  } catch (e) { return d; }
}
export function set(k, v) {
  AsyncStorage.setItem('vm_' + k, JSON.stringify(v)).catch(() => {});
}

async function getKey() {
  try {
    if (Platform.OS === 'web') return (await AsyncStorage.getItem(KEY_NAME)) || '';
    return (await SecureStore.getItemAsync(KEY_NAME)) || '';
  } catch (e) { return ''; }
}
export async function setKey(key) {
  try {
    if (Platform.OS === 'web') {
      if (key) await AsyncStorage.setItem(KEY_NAME, key); else await AsyncStorage.removeItem(KEY_NAME);
    } else if (key) await SecureStore.setItemAsync(KEY_NAME, key);
    else await SecureStore.deleteItemAsync(KEY_NAME);
  } catch (e) {}
}

// Folders: [{id, name, verses:[{ref, tr, book, chap, from, to, text}], mode:'one'|'all', selected}]
// `tr` is the translation the saved text is in. Verses saved before tags existed are ESV.
export async function loadAll() {
  const [saved, apiKey, reader, rate, voice, progress, onboarded, translation] = await Promise.all([
    get('folders', null), getKey(), get('reader', 'esv'), get('rate', '0.9'), get('voice', ''), get('progress', {}),
    get('onboarded', false), get('translation', 'ESV'),
  ]);
  const folders = saved && saved.map((f) => ({ ...f, verses: f.verses.map((v) => (v.tr ? v : { ...v, tr: 'ESV' })) }));
  return {
    folders: folders || [{ id: 'f' + Date.now(), name: 'First verses', verses: [], mode: 'one', selected: 0 }],
    apiKey, reader, rate, voice, progress, onboarded, translation,
  };
}
