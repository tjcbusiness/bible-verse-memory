// The signed-in account, shared by every screen. The session token lives in the phone's
// secure store; everything else comes from the server (server/social.js) through api().
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const TOKEN = 'storedup.session';

// friends: how many you have; requests: friend requests waiting for your answer.
let state = { ready: false, token: null, user: null, friends: 0, requests: 0 };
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
    const { user, friends, requests } = await api('me', { token });
    setState({ ready: true, user, friends, requests });
  } catch (e) {
    // Offline: stay signed in and try again next time.
    setState({ ready: true, token: e.message === 'auth' ? null : token });
  }
}

export const sendCode = (email) => api('auth/code', { method: 'POST', body: { email } });
export async function verifyCode(email, code) {
  const { token, user } = await api('auth/verify', { method: 'POST', body: { email, code } });
  await store.set(token);
  setState({ token, user, friends: 0, requests: 0 });
  refreshMe();
  return user;
}
// Fetches your profile and friend count again (after a friend is added or removed).
export async function refreshMe() {
  if (!state.token) return;
  try { const { user, friends, requests } = await api('me'); setState({ user, friends, requests }); } catch { /* keep what we have */ }
}
// { first, middle, last, username }: your name in parts (shown to others as "First Last").
export async function saveProfile(profile) {
  const { user, friends } = await api('me', { method: 'PATCH', body: profile });
  setState({ user, friends });
  return user;
}
// Changes the banner style or the photo: { banner } or { avatar } (a JPEG data URL, or null to remove it).
export async function saveLooks(looks) {
  const { user, friends } = await api('me', { method: 'PATCH', body: looks });
  if (looks.avatar) photos.set(user.id + ':' + user.avatar, looks.avatar);
  setState({ user, friends });
  return user;
}

// Profile photos, fetched once per change and kept for the visit. `user.avatar` says when the
// photo last changed, or is null when there is none.
const photos = new Map();
export function usePhoto(user) {
  const key = user && user.avatar ? user.id + ':' + user.avatar : null;
  const [got, setGot] = useState({ key: null, data: null });
  useEffect(() => {
    if (!key || photos.has(key)) return undefined;
    let live = true;
    api('avatar/' + user.id).then(({ data }) => { photos.set(key, data); if (live) setGot({ key, data }); }).catch(() => {});
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!key) return null;
  return photos.get(key) || (got.key === key ? got.data : null);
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
    name: 'Enter your first and last name.',
    username: 'Usernames are 3 to 20 letters, numbers or underscores.',
    taken: 'That username is taken.',
    offline: 'Could not reach Stored Up. Check your connection.',
    nodb: 'Accounts are not set up on this server yet.',
    nomail: 'Sign-in emails are not set up on this server yet.',
    mail: 'The code could not be sent. Try again.',
    avatar: 'That photo could not be used. Try another.',
  }[code] || 'Something went wrong. Try again.';
}

// A collection as shown on the Collections tab, from a shared one.
export const sharedItem = (x) => ({
  id: 'u:' + x.id, title: x.title, sections: x.sections, by: x.owner,
});
