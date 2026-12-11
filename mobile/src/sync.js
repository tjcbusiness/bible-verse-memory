// Keeps the phone and your account in step (server/social.js, POST sync).
//
// The phone always works on its own copy, so everything is instant and works offline. While
// you're signed in, changes go to your account a moment later, and changes made on your other
// phones come back. If a sync fails it simply tries again with the next change.
//
// What's sent:
//   progress  only what changed (+1 heard, memorized at, last heard at), so two phones'
//             listens both count instead of one overwriting the other
//   days      practice days not sent yet
//   folders   collections whose name, verses, order, mode or sharing changed (references only;
//             each phone fetches the Bible text itself)
//   settings  translation, reader and speed, when they change
//
// The first sync of an account on this phone:
//   - a phone whose data never belonged to an account brings it all into the account
//     (listens are added, collections are kept, duplicates of ones already there dropped)
//   - a phone holding another account's data (kept when that account signed out) swaps it
//     for this account's; the other account's data is safe on the server
import { api } from './account';
import { refText } from './esv';
import * as storage from './storage';
import { TRANSLATIONS } from './translations';

// uid: the account this phone's data belongs to (null: none yet).
// now: the server time of the last sync. sigs: what the server holds for each collection.
// setSig: the settings the server holds. pending: changes not sent yet.
const blank = () => ({ uid: null, now: 0, sigs: {}, setSig: '', pending: { p: {}, days: [] } });
let st = blank();
export function loadSync(saved) { if (saved && saved.pending) st = { ...blank(), ...saved }; }
const save = () => storage.set('sync', st);
export const syncedAccount = () => st.uid;

// ---------- recording changes ----------
// Called with the progress before and after every change.
export function recordProgress(prev, next) {
  if (!st.uid) return;
  const p = st.pending.p;
  let changed = false;
  for (const id in next) {
    const a = prev[id] || [0, 0, 0], b = next[id];
    if (a === b) continue;
    const d = Math.max(0, (b[0] || 0) - (a[0] || 0));
    const memChanged = (b[1] || 0) !== (a[1] || 0);
    const lastChanged = (b[2] || 0) > (a[2] || 0);
    if (!d && !memChanged && !lastChanged) continue;
    const e = p[id] || [0, 0, 0];
    p[id] = [e[0] + d, memChanged ? (b[1] || -1) : e[1], Math.max(e[2], lastChanged ? b[2] : 0)];
    changed = true;
  }
  if (changed) save();
}
export function recordDays(prev, next) {
  if (!st.uid || prev === next) return;
  const had = new Set(prev);
  const add = next.filter((d) => !had.has(d) && !st.pending.days.includes(d));
  if (add.length) { st.pending.days.push(...add); save(); }
}

// ---------- what's sent for each collection ----------
const syncable = (v) => v.book && v.chap && v.from && v.to;
function folderBody(f, pos) {
  return {
    id: f.id, name: (f.name || '').trim().slice(0, 60) || 'Untitled', pos, mode: f.mode === 'all' ? 'all' : 'one',
    lib: f.lib || null, pub: !f.lib && !!f.public, by: f.lib && f.by ? f.by : null,
    sections: f.verses.filter(syncable).map(({ book, chap, from, to, tr }) => ({ book, chap, from, to, tr: tr || 'ESV' })),
  };
}
const sigOf = (f, pos) => JSON.stringify(folderBody(f, pos));
const settingsSig = (s) => (s ? JSON.stringify([s.translation || '', s.reader || '', s.rate || '']) : '');

// A collection from the server as the phone keeps it, reusing Bible text the phone already has.
function folderFrom(remote, old, textOf) {
  return {
    selected: 0, ...(old || {}),
    id: remote.id, name: remote.name, mode: remote.mode, public: remote.pub, lib: remote.lib || undefined,
    by: remote.by || (old && old.by) || undefined,
    verses: remote.sections.map((x) => {
      const v = { book: x.book, chap: x.chap, from: x.from, to: x.to, tr: x.tr || 'ESV' };
      v.ref = refText(v);
      v.text = textOf(v.ref, v.tr) || '';
      return v;
    }),
  };
}

// ---------- syncing ----------
// ctx: { uid, local(): { folders, progress, days, settings }, apply(change) }
// apply({ folders?, progress?, days?, settings?, fromServer: true }) updates the app; values are
// complete replacements, and only what changed is passed.
let running = null, again = false;
export function syncNow(ctx) {
  if (!ctx.uid) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    try { do { again = false; await once(ctx); } while (again); } catch { /* the next change tries again */ } finally { running = null; }
  })();
  return running;
}

async function join(ctx) {
  const server = await api('sync', { method: 'POST', body: { since: 0 } });
  const local = ctx.local();
  if (st.uid && st.uid !== ctx.uid) {
    // Another account's data: swap it for this one's.
    ctx.apply({ folders: [], progress: {}, days: [] });
    st = { ...blank(), uid: ctx.uid };
  } else {
    // Bring this phone's data into the account. Drop an empty collection when the account
    // already has some, and ready-made collections the account already has.
    const libs = new Set(server.folders.filter((f) => !f.deleted && f.lib).map((f) => f.lib));
    const hasAny = server.folders.some((f) => !f.deleted);
    const keep = local.folders.filter((f) => !(hasAny && !f.verses.length) && !(f.lib && libs.has(f.lib)));
    if (keep.length !== local.folders.length) ctx.apply({ folders: keep });
    const p = {};
    for (const id in local.progress) {
      const [h, m, l] = local.progress[id];
      if (h || m || l) p[id] = [h || 0, m || 0, l || 0];
    }
    st = { ...blank(), uid: ctx.uid, pending: { p, days: [...local.days] } };
    // Settings already on the account win over this phone's.
    if (server.settings) {
      ctx.apply({ settings: { ...local.settings, ...server.settings } });
      st.setSig = settingsSig({ ...local.settings, ...server.settings });
    }
  }
  save();
}

async function once(ctx) {
  if (st.uid !== ctx.uid) await join(ctx);
  const local = ctx.local();

  // What to send.
  const sentP = st.pending.p, sentDays = st.pending.days;
  st.pending = { p: {}, days: [] };
  const folders = [], sigs = {};
  local.folders.forEach((f, i) => { const sig = sigOf(f, i); sigs[f.id] = sig; if (st.sigs[f.id] !== sig) folders.push(folderBody(f, i)); });
  for (const id of Object.keys(st.sigs)) if (!sigs[id]) folders.push({ id, deleted: true });
  const setSig = settingsSig(local.settings);
  const sendSettings = setSig !== st.setSig;

  let r;
  try {
    r = await api('sync', {
      method: 'POST',
      body: { since: st.now, progress: sentP, days: sentDays, folders, settings: sendSettings ? local.settings : undefined },
    });
  } catch (e) {
    // Put the changes back to send next time.
    for (const id in sentP) {
      const a = sentP[id], b = st.pending.p[id];
      st.pending.p[id] = b ? [a[0] + b[0], b[1] || a[1], Math.max(a[2], b[2])] : a;
    }
    st.pending.days = [...new Set([...sentDays, ...st.pending.days])];
    save();
    throw e;
  }
  // The server now holds what was sent.
  st.sigs = sigs;
  if (sendSettings) st.setSig = setSig;
  st.now = r.now;

  // Apply what came back, on top of anything changed while the request was out.
  const now = ctx.local();
  const change = {};

  const pend = st.pending.p;
  let progress = null;
  for (const id in r.progress) {
    const [h, m, l] = r.progress[id];
    const e = pend[id];
    const want = e ? [h + e[0], e[1] ? (e[1] > 0 ? e[1] : 0) : m, Math.max(l, e[2])] : [h, m, l];
    const have = now.progress[id] || [0, 0, 0];
    if (have[0] !== want[0] || (have[1] || 0) !== want[1] || (have[2] || 0) !== want[2]) {
      if (!progress) progress = { ...now.progress };
      progress[id] = want;
    }
  }
  if (progress) change.progress = progress;

  const haveDays = new Set(now.days);
  const newDays = r.days.filter((d) => !haveDays.has(d));
  if (newDays.length) change.days = [...now.days, ...newDays].sort();

  if (r.folders.length) {
    // Bible text this phone already has, by reference and translation.
    const texts = new Map();
    for (const f of now.folders) for (const v of f.verses) if (v.text) texts.set(v.ref + '|' + (v.tr || 'ESV'), v.text);
    const textOf = (ref, tr) => texts.get(ref + '|' + tr);
    let list = now.folders.slice();
    let touched = false;
    const order = new Map();
    for (const rf of r.folders) {
      const i = list.findIndex((f) => f.id === rf.id);
      // Changed on this phone while the request was out: this phone's version goes next time.
      if (i >= 0 && sigOf(list[i], i) !== st.sigs[rf.id]) continue;
      if (rf.deleted) {
        if (i >= 0) { list.splice(i, 1); touched = true; }
        delete st.sigs[rf.id];
        continue;
      }
      const f = folderFrom(rf, i >= 0 ? list[i] : null, textOf);
      if (i >= 0) {
        if (sigOf(f, rf.pos) === sigOf(list[i], rf.pos)) { st.sigs[rf.id] = sigOf(f, rf.pos); continue; }
        list[i] = f;
      } else list.push(f);
      order.set(rf.id, rf.pos);
      st.sigs[rf.id] = sigOf(f, rf.pos);
      touched = true;
    }
    if (touched) {
      // Collections from the server go where they are on your other phones.
      const key = (f, i) => (order.has(f.id) ? order.get(f.id) : i);
      list = list.map((f, i) => [key(f, i), i, f]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
      change.folders = list;
    }
  }

  if (r.settings && settingsSig(now.settings) === setSig) {
    const merged = { ...now.settings, ...r.settings };
    if (settingsSig(merged) !== settingsSig(now.settings)) change.settings = merged;
    st.setSig = settingsSig(merged);
  }

  save();
  if (Object.keys(change).length) ctx.apply({ ...change, fromServer: true });
  if (change.folders) fillText(ctx);
}

// Fetches Bible text for verses that came from your account without it, one at a time.
let filling = false;
async function fillText(ctx) {
  if (filling) return;
  filling = true;
  try {
    for (;;) {
      const { folders } = ctx.local();
      let found = null;
      for (const f of folders) { const v = f.verses.find((x) => !x.text); if (v) { found = v; break; } }
      if (!found) break;
      const tr = TRANSLATIONS[found.tr] ? found.tr : 'ESV';
      let text;
      try { text = await TRANSLATIONS[tr].fetchText(found); } catch { break; }   // offline or busy: next sync tries again
      const cur = ctx.local().folders;
      ctx.apply({
        folders: cur.map((f) => ({
          ...f, verses: f.verses.map((v) => (!v.text && v.ref === found.ref && (v.tr || 'ESV') === found.tr ? { ...v, text } : v)),
        })),
      });
    }
  } finally { filling = false; }
}

// Before signing out: send anything left. Then either keep this phone's copy (it stays this
// account's, so signing back in carries on) or remove it.
export async function beforeSignOut(ctx) {
  try { await syncNow(ctx); } catch { /* best effort */ }
}
// Is everything on this phone in the account?
export function allSent(local) {
  if (Object.keys(st.pending.p).length || st.pending.days.length) return false;
  if (local.folders.some((f, i) => st.sigs[f.id] !== sigOf(f, i))) return false;
  if (Object.keys(st.sigs).some((id) => !local.folders.some((f) => f.id === id))) return false;
  return settingsSig(local.settings) === st.setSig;
}
export function forgetLocal() { st = blank(); save(); }
// The account was deleted: what's on the phone is just the phone's again.
export function accountGone() { st = blank(); save(); }
