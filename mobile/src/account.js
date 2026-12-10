// The signed-in account, shared by every screen. The session token lives in the phone's
// secure store; everything else comes from the server (server/social.js) through api().
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const TOKEN = 'storedup.session';

let state = { ready: false, token: null, user: null };
const listeners = new Set();
const setState = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const getAccount = () => state;
export const useAccount = () => useSyncExternalStore(subscribe, getAccount);

// Secure store isn't available on web, where the token only lasts for the visit.
const store = {
  get: () => (Platform.OS === 'web' ? Promise.resolve(null) : SecureStore.getItemAsync(TOKEN)),
  set: (v) => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.setItemAsync(TOKEN, v)),
  del: () => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.deleteItemAsync(TOKEN)),
};

// Calls /api/social/<path>. Throws an Error whose message is the server's error code
// ('auth', 'code', 'taken', ...) or 'offline' when the server can't be reached.
export async function api(path, { method = 'GET', body, token = state.token } = {}) {
  let r;
  try {
    r = await fetch('/api/social/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('offline');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'auth' && token) { await store.del(); setState({ token: null, user: null }); }
    throw new Error(j.error || 'server');
  }
  return j;
}

export async function loadAccount() {
  const token = await store.get().catch(() => null);
  if (!token) { setState({ ready: true }); return; }
  setState({ token });
  try {
    const { user } = await api('me', { token });
    setState({ ready: true, user });
  } catch (e) {
    // Offline: stay signed in and try again next time.
    setState({ ready: true, token: e.message === 'auth' ? null : token });
  }
}

export const sendCode = (email) => api('auth/code', { method: 'POST', body: { email } });
export async function verifyCode(email, code) {
  const { token, user } = await api('auth/verify', { method: 'POST', body: { email, code } });
  await store.set(token);
  setState({ token, user });
  return user;
}
export async function saveProfile(name, username) {
  const { user } = await api('me', { method: 'PATCH', body: { name, username } });
  setState({ user });
  return user;
}
export async function signOut() {
  try { await api('auth/signout', { method: 'POST' }); } catch { /* signed out here either way */ }
  await store.del();
  setState({ token: null, user: null });
}
export async function deleteAccount() {
  await api('me', { method: 'DELETE' });
  await store.del();
  setState({ token: null, user: null });
}

// The words shown for each server error code.
export function errorText(code) {
  return {
    email: 'Enter a valid email address.',
    wait: 'A code was just sent. Wait a few seconds before asking again.',
    code: 'That code is not right.',
    expired: 'That code has expired. Ask for a new one.',
    name: 'Enter a name.',
    username: 'Usernames are 3 to 20 letters, numbers or underscores.',
    taken: 'That username is taken.',
    offline: 'Could not reach Stored Up. Check your connection.',
    nodb: 'Accounts are not set up on this server yet.',
    nomail: 'Sign-in emails are not set up on this server yet.',
    mail: 'The code could not be sent. Try again.',
  }[code] || 'Something went wrong. Try again.';
}

// A collection as shown on the Collections tab, from a shared one.
export const sharedItem = (x) => ({
  id: 'u:' + x.id, title: x.title, sections: x.sections, by: x.owner,
});
