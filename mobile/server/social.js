// Accounts, profiles, friends and shared collections. The app calls /api/social/<path>;
// app/api/social/[...path]+api.js hands each request to handle() below with a query function.
//
// Data lives in Postgres (Neon in production; tests use an in-memory copy). Sign-in is with
// Apple or Google: the app sends the ID token they gave it to POST auth/apple or auth/google,
// the server checks the token's signature against their published keys, and swaps it for a
// session token, which the app keeps in the phone's secure store and sends as
// "Authorization: Bearer". Only hashes of session tokens are stored.
//
// Your account holds your collections, your progress on each verse, your practice days and a
// few settings (POST sync). Collections hold references only (book, chapter, verses), never
// Bible text: each phone fetches the text through the app's own ESV key. The collections you
// make public are shown to others from the same table.
//
// Environment:
//   DATABASE_URL       the Neon connection string (required)
//   GOOGLE_CLIENT_IDS  the Google OAuth client ID(s) of type "Web application" that Google
//                      ID tokens are issued for, comma-separated; without it, Google sign-in
//                      is refused
//   APPLE_BUNDLE_ID    the app's bundle ID, which Apple ID tokens are issued for (default below)
//   DEV_SIGNIN=1       while developing only: POST auth/dev signs in by a name, with no Apple
//                      or Google, for the Simulator. Ignored when NODE_ENV is production.
//   DEMO_USERNAME      the demo sign-in that App Review needs (POST auth/demo). It opens one
//   DEMO_PASSWORD      sample account and no other. Off unless both are set and the password has
//                      at least 12 characters; remove either to turn it off.

import { BOOKS } from '../src/books';
import { summarize } from '../src/progress';

export const SCHEMA = [
  `create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    name text not null default '',
    username text unique,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists sessions (
    token_hash text primary key,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now()
  )`,
  // One row per pair: whoever asked first is the requester.
  `create table if not exists friendships (
    requester uuid not null references users(id) on delete cascade,
    addressee uuid not null references users(id) on delete cascade,
    status text not null check (status in ('pending', 'accepted')),
    created_at timestamptz not null default now(),
    primary key (requester, addressee),
    check (requester <> addressee)
  )`,
  `create table if not exists collections (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null references users(id) on delete cascade,
    local_id text not null,
    title text not null,
    sections jsonb not null,
    is_public boolean not null default false,
    updated_at timestamptz not null default now(),
    unique (owner, local_id)
  )`,
  'create index if not exists collections_public on collections (is_public, updated_at desc)',
  // Profile looks: a small square photo (a JPEG data URL, fetched separately as avatar/<id>) and a banner style.
  'alter table users add column if not exists avatar text',
  'alter table users add column if not exists avatar_at timestamptz',
  `alter table users add column if not exists banner text not null default 'dawn'`,
  // Trusted members can choose which of their public collections are Featured for everyone.
  // Set with npm run trust.
  'alter table users add column if not exists trusted boolean not null default false',
  // What others see of your progress: { points, memorized, heard, week, weekMem, weekHeard, badges: [achievement ids] }.
  // week is when the week the weekly counts belong to began (ms).
  'alter table users add column if not exists stats jsonb',

  // ---- Your data, synced between your phones (POST sync) ----
  // changed_at is server time in ms; a phone asks for everything changed since its last sync.
  // Every collection you have, public or not. A deleted one stays as a marker (deleted) so
  // your other phones remove it too.
  'alter table collections add column if not exists pos int not null default 0',
  `alter table collections add column if not exists mode text not null default 'one'`,
  'alter table collections add column if not exists lib text',
  // A copy of someone else's collection keeps who made it ({ id, name, username, avatar }), and is never public.
  'alter table collections add column if not exists author jsonb',
  'alter table collections add column if not exists deleted boolean not null default false',
  'alter table collections add column if not exists changed_at bigint not null default 0',
  'create index if not exists collections_changed on collections (owner, changed_at)',
  // Shown under Featured for everyone: only a trusted member's public collection can be.
  'alter table collections add column if not exists featured boolean not null default false',
  // One row per verse you've heard or memorized: verse = book * 1,000,000 + chapter * 1,000 + verse.
  // mem_at and last_at are phone times in ms (0 = never).
  `create table if not exists progress (
    user_id uuid not null references users(id) on delete cascade,
    verse int not null,
    heard int not null default 0,
    mem_at bigint not null default 0,
    last_at bigint not null default 0,
    changed_at bigint not null,
    primary key (user_id, verse)
  )`,
  'create index if not exists progress_changed on progress (user_id, changed_at)',
  // Days you practiced, as YYYY-MM-DD in your own time zone.
  `create table if not exists practice_days (
    user_id uuid not null references users(id) on delete cascade,
    day text not null,
    changed_at bigint not null,
    primary key (user_id, day)
  )`,
  // Settings that follow you between phones: { translation, reader, rate }.
  'alter table users add column if not exists settings jsonb',
  'alter table users add column if not exists settings_at bigint not null default 0',
  // Your name in parts, which only you see; everyone else sees name, which is "First Last".
  `alter table users add column if not exists first_name text not null default ''`,
  `alter table users add column if not exists middle_name text not null default ''`,
  `alter table users add column if not exists last_name text not null default ''`,
  // A private account's progress and collections are shown only to friends. It can still be
  // found by name, so people can ask to be friends.
  'alter table users add column if not exists is_private boolean not null default false',
  // Sign-in is with Apple or Google: each of their IDs belongs to one account. Email is only
  // kept to join an Apple and a Google sign-in with the same address into one account, and an
  // Apple account that hides its address has none here.
  `create table if not exists identities (
    provider text not null,
    subject text not null,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (provider, subject)
  )`,
  'alter table users alter column email drop not null',
  'drop table if exists login_codes',   // from the old email codes
];

const SESSION_DAYS = 180;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[a-z0-9_]{3,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Banner styles the app knows how to draw (src/ProfileHeader.js).
export const BANNERS = ['dawn', 'sea', 'olive', 'dusk', 'night'];
const AVATAR = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
const AVATAR_MAX = 150000;   // characters; the app sends a 256-pixel JPEG, about 30,000
const BADGE = /^[a-z0-9-]{1,40}$/;
const BADGES_MAX = 3000;   // more than the app has
const CHAPTERS = new Map(BOOKS.map(([name, verses]) => [name, verses]));
const TR = /^[A-Z0-9]{2,10}$/;          // a translation code, e.g. ESV
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SYNC_MAX = { progress: 40000, days: 20000, folders: 300, sections: 600 };
const OVERLAP = 5000;   // ms: a sync also returns what changed just before "since", in case clocks differ

// A verse id (book * 1,000,000 + chapter * 1,000 + verse) that exists in the Bible.
function realVerse(id) {
  if (!Number.isInteger(id)) return false;
  const b = Math.floor(id / 1000000), c = Math.floor(id / 1000) % 1000, v = id % 1000;
  const book = BOOKS[b - 1];
  return !!book && c >= 1 && c <= book[1].length && v >= 1 && v <= book[1][c - 1];
}
// Profile stats worked out from someone's synced progress, with the same rules as the app.
// week: when the viewer's week began (ms), for "+N this week".
async function statsFromProgress(q, id, week) {
  const rows = await q('select verse, heard, mem_at, last_at from progress where user_id = $1', [id]);
  if (!rows.length) return null;
  const progress = {};
  let weekMem = 0, weekHeard = 0;
  for (const r of rows) {
    const mem = Number(r.mem_at), last = Number(r.last_at);
    progress[r.verse] = [r.heard, mem, last];
    if (week && mem && mem >= week) weekMem++;
    if (week && last && last >= week) weekHeard++;
  }
  const sum = summarize(progress);
  return {
    points: sum.points, memorized: sum.memVerses, heard: sum.heardVerses,
    week: week || 0, weekMem, weekHeard,
    badges: sum.achievements.filter((x) => x.earned).map((x) => x.id),
  };
}

// ---------- small helpers ----------
class Fail extends Error {
  constructor(code, status = 400) { super(code); this.status = status; }
}
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// avatar is when the photo last changed (or null), so the app knows when to fetch it again.
const publicUser = (u) => ({
  id: u.id, name: u.name, username: u.username, joined: u.created_at, banner: u.banner || 'dawn', private: !!u.is_private,
  avatar: u.avatar_at ? new Date(u.avatar_at).getTime() : null,
});
const USER_COLUMNS = 'id, name, username, created_at, banner, avatar_at, is_private';
const U_COLUMNS = 'u.id, u.name, u.username, u.created_at, u.banner, u.avatar_at, u.is_private';
async function friendCount(q, id) {
  const [r] = await q(`select count(*)::int as n from friendships where status = 'accepted' and (requester = $1 or addressee = $1)`, [id]);
  return r.n;
}
const meUser = (u) => ({
  ...publicUser(u), email: u.email, first: u.first_name || '', middle: u.middle_name || '', last: u.last_name || '',
  trusted: !!u.trusted,
});

// A collection's sections, checked against the Bible's real chapters and verses. Synced
// collections may be empty and carry each section's translation (tr).
function cleanSections(list, { empty = false, max = 100 } = {}) {
  if (!Array.isArray(list) || (!list.length && !empty) || list.length > max) throw new Fail('bad');
  return list.map((x) => {
    const verses = x && CHAPTERS.get(x.book);
    const chap = Number(x && x.chap), from = Number(x && x.from), to = Number(x && x.to);
    if (!verses || !Number.isInteger(chap) || chap < 1 || chap > verses.length) throw new Fail('bad');
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > verses[chap - 1]) throw new Fail('bad');
    const out = { book: x.book, chap, from, to };
    if (x.tr !== undefined) { if (!TR.test(String(x.tr))) throw new Fail('bad'); out.tr = String(x.tr); }
    return out;
  });
}

// ---------- sync ----------
// The phone sends what changed since its last sync and gets back what changed on the server
// (from your other phones) since then:
//   since     the `now` this phone got from its last sync (0 the first time)
//   progress  { verseId: [timesHeardToAdd, memorizedAt, lastHeardAt] }: listens are added up,
//             so two phones' listens both count; memorizedAt keeps the earliest date (-1 means
//             no longer memorized); lastHeardAt keeps the latest
//   days      practice days to add
//   folders   collections that changed: { id, name, mode, pub, lib, pos, sections, deleted }
//             (the newest version of each wins)
//   settings  { translation, reader, rate }, when they changed
// The answer: { now, progress: { verseId: [heard, memorizedAt, lastHeardAt] }, days, folders, settings }.
// Who made a copied collection, as the phone remembers it. Anything odd is dropped rather than refused.
function cleanAuthor(by) {
  if (!by || typeof by !== 'object') return null;
  const name = String(by.name || '').trim().slice(0, 60), username = String(by.username || '');
  if (!name || !USERNAME.test(username)) return null;
  const id = typeof by.id === 'string' && UUID.test(by.id) ? by.id : null;
  const avatar = Number.isInteger(by.avatar) && by.avatar > 0 ? by.avatar : null;
  return { id, name, username, avatar };
}

function cleanSync(body) {
  const progress = {};
  const p = body.progress && typeof body.progress === 'object' ? body.progress : {};
  const keys = Object.keys(p);
  if (keys.length > SYNC_MAX.progress) throw new Fail('bad');
  for (const k of keys) {
    const id = Number(k), e = p[k];
    if (!realVerse(id) || !Array.isArray(e) || e.length !== 3) throw new Fail('bad');
    const [d, mem, last] = e;
    if (!Number.isInteger(d) || d < 0 || d > 100000) throw new Fail('bad');
    if (!Number.isInteger(mem) || mem < -1 || mem > 1e14) throw new Fail('bad');
    if (!Number.isInteger(last) || last < 0 || last > 1e14) throw new Fail('bad');
    progress[id] = [d, mem, last];
  }
  const days = Array.isArray(body.days) ? body.days : [];
  if (days.length > SYNC_MAX.days || !days.every((d) => typeof d === 'string' && DAY.test(d))) throw new Fail('bad');
  const folders = Array.isArray(body.folders) ? body.folders : [];
  if (folders.length > SYNC_MAX.folders) throw new Fail('bad');
  const cleanFolders = folders.map((f) => {
    const id = String((f && f.id) || '');
    if (!id || id.length > 40) throw new Fail('bad');
    if (f.deleted === true) return { id, deleted: true };
    const name = String(f.name || '').trim();
    if (!name || name.length > 60) throw new Fail('bad');
    const pos = Number(f.pos);
    if (!Number.isInteger(pos) || pos < 0 || pos > 10000) throw new Fail('bad');
    const lib = f.lib == null ? null : String(f.lib);
    if (lib !== null && lib.length > 60) throw new Fail('bad');
    return {
      id, name, pos, lib, mode: f.mode === 'all' ? 'all' : 'one', pub: lib === null && f.pub === true, by: lib === null ? null : cleanAuthor(f.by),
      // Featured or not; null (an older app that doesn't send it) leaves it as it was.
      feat: typeof f.feat === 'boolean' ? lib === null && f.feat : null,
      sections: cleanSections(f.sections, { empty: true, max: SYNC_MAX.sections }),
    };
  });
  let settings = null;
  if (body.settings && typeof body.settings === 'object') {
    settings = {};
    for (const k of ['translation', 'reader', 'rate']) {
      const v = body.settings[k];
      if (v === undefined) continue;
      if (typeof v !== 'string' || v.length > 20) throw new Fail('bad');
      settings[k] = v;
    }
  }
  const since = Number(body.since) || 0;
  if (since < 0) throw new Fail('bad');
  return { since, progress, days: [...new Set(days)], folders: cleanFolders, settings };
}

async function sync(q, me, body) {
  const { since, progress, days, folders, settings } = cleanSync(body);
  const now = Date.now();
  // Listens add up; the earliest memorized date and the latest listen win.
  if (Object.keys(progress).length) {
    await q(
      `insert into progress (user_id, verse, heard, mem_at, last_at, changed_at)
       select $1, e.key::int, (e.value->>0)::int, (e.value->>1)::bigint, (e.value->>2)::bigint, $3
       from jsonb_each($2::jsonb) e
       on conflict (user_id, verse) do update set
         heard = progress.heard + excluded.heard,
         mem_at = case when excluded.mem_at = -1 then 0
                       when excluded.mem_at > 0 and progress.mem_at > 0 then least(progress.mem_at, excluded.mem_at)
                       when excluded.mem_at > 0 then excluded.mem_at
                       else progress.mem_at end,
         last_at = greatest(progress.last_at, excluded.last_at),
         changed_at = $3`,
      [me.id, JSON.stringify(progress), now]);
    await q('update progress set mem_at = 0 where user_id = $1 and mem_at < 0', [me.id]);   // new rows sent as "no longer memorized"
  }
  if (days.length) {
    await q(
      `insert into practice_days (user_id, day, changed_at) select $1, d, $3 from jsonb_array_elements_text($2::jsonb) d
       on conflict do nothing`, [me.id, JSON.stringify(days), now]);
  }
  // Every collection's change goes in one request (see many()).
  await many(q, folders.map((f) => f.deleted ? [
    `update collections set deleted = true, is_public = false, sections = '[]', changed_at = $3, updated_at = now()
     where owner = $1 and local_id = $2`, [me.id, f.id, now],
  ] : [
    `insert into collections (owner, local_id, title, sections, is_public, pos, mode, lib, deleted, changed_at, author, featured)
     values ($1, $2, $3, $4, $5, $6, $7, $8, false, $9, $10, $5 and coalesce($11, false))
     on conflict (owner, local_id) do update set title = excluded.title, sections = excluded.sections,
       is_public = excluded.is_public, pos = excluded.pos, mode = excluded.mode, lib = excluded.lib,
       featured = excluded.is_public and coalesce($11, collections.featured),
       author = coalesce(excluded.author, collections.author),
       deleted = false, changed_at = excluded.changed_at,
       updated_at = case when collections.sections = excluded.sections and collections.title = excluded.title
                         and collections.is_public = excluded.is_public then collections.updated_at else now() end`,
    [me.id, f.id, f.name, JSON.stringify(f.sections), f.pub && f.sections.length > 0, f.pos, f.mode, f.lib, now,
     f.by ? JSON.stringify(f.by) : null, me.trusted ? f.feat : false],   // only a trusted member can feature
  ]));
  if (settings && Object.keys(settings).length) {
    await q(`update users set settings = coalesce(settings, '{}'::jsonb) || $2::jsonb, settings_at = $3 where id = $1`,
      [me.id, JSON.stringify(settings), now]);
  }

  // What changed since this phone's last sync (including what it just sent, which it can ignore).
  const after = since ? since - OVERLAP : -1;
  const prows = await q('select verse, heard, mem_at, last_at from progress where user_id = $1 and changed_at > $2', [me.id, after]);
  const drows = await q('select day from practice_days where user_id = $1 and changed_at > $2', [me.id, after]);
  const frows = await q(
    // A copy's author comes from the original when it's still there (so a new name or photo shows),
    // otherwise from what the copy remembers.
    `select c.local_id, c.title, c.sections, c.is_public, c.featured, c.pos, c.mode, c.lib, c.deleted, c.author,
            u.id as a_id, u.name as a_name, u.username as a_username, u.avatar_at as a_avatar
     from collections c
     left join collections o on c.lib like 'u:%' and o.id::text = substr(c.lib, 3)
     left join users u on u.id = o.owner
     where c.owner = $1 and c.changed_at > $2 order by c.pos`, [me.id, after]);
  const [u] = await q('select settings, settings_at from users where id = $1', [me.id]);
  const out = {};
  for (const r of prows) out[r.verse] = [r.heard, Number(r.mem_at), Number(r.last_at)];
  return json({
    now,
    progress: out,
    days: drows.map((r) => r.day),
    folders: frows.map((r) => (r.deleted ? { id: r.local_id, deleted: true } : {
      id: r.local_id, name: r.title, sections: r.sections, pub: r.is_public, feat: r.featured, pos: r.pos, mode: r.mode, lib: r.lib,
      by: r.a_id ? { id: r.a_id, name: r.a_name, username: r.a_username, avatar: r.a_avatar ? new Date(r.a_avatar).getTime() : null }
        : r.author || null,
    })),
    settings: u.settings && Number(u.settings_at) > after ? u.settings : null,
  });
}

// ---------- signing in with Apple and Google ----------
const dev = () => process.env.NODE_ENV !== 'production';
const PROVIDERS = {
  apple: {
    keys: 'https://appleid.apple.com/auth/keys',
    iss: ['https://appleid.apple.com'],
    // Expo Go signs in to Apple as itself, so it's allowed while developing.
    aud: () => [process.env.APPLE_BUNDLE_ID || 'com.timcaseria.bible-verse-memory-app', ...(dev() ? ['host.exp.Exponent'] : [])],
  },
  google: {
    keys: 'https://www.googleapis.com/oauth2/v3/certs',
    iss: ['https://accounts.google.com', 'accounts.google.com'],
    aud: () => (process.env.GOOGLE_CLIENT_IDS || '').split(',').map((x) => x.trim()).filter(Boolean),
  },
};
const fromB64url = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), (ch) => ch.charCodeAt(0));
const b64json = (t) => JSON.parse(new TextDecoder().decode(fromB64url(t)));

// Apple's and Google's signing keys, fetched when needed and kept for an hour. A key that isn't
// known yet fetches them again, at most once a minute.
const jwks = new Map();
async function signingKey(url, kid) {
  let got = jwks.get(url);
  const age = got ? Date.now() - got.at : Infinity;
  if (age > 3600000 || (!got.keys.some((k) => k.kid === kid) && age > 60000)) {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Fail('keys', 502);
    got = { at: Date.now(), keys: (await r.json()).keys || [] };
    jwks.set(url, got);
  }
  return got.keys.find((k) => k.kid === kid) || null;
}

// The claims of an Apple or Google ID token, once its signature, issuer, audience and expiry
// all check out. Anything else fails with the provider's name ('apple' or 'google').
async function verifyIdToken(name, token) {
  const p = PROVIDERS[name];
  const parts = typeof token === 'string' && token.length < 8000 ? token.split('.') : [];
  if (parts.length !== 3) throw new Fail(name);
  let head, claims;
  try { head = b64json(parts[0]); claims = b64json(parts[1]); } catch { throw new Fail(name); }
  if (head.alg !== 'RS256' || !p.aud().length) throw new Fail(name);
  const jwk = await signingKey(p.keys, head.kid);
  if (!jwk) throw new Fail(name);
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  } catch { ok = false; }
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!ok || !p.iss.includes(claims.iss) || !auds.some((x) => p.aud().includes(x))
    || !(Number(claims.exp) > Date.now() / 1000 - 60) || typeof claims.sub !== 'string' || !claims.sub) throw new Fail(name);
  return claims;
}

// The account a sign-in belongs to: the one its Apple or Google ID already has, else one with
// the same confirmed email (an Apple and a Google sign-in), else a new one. A new account starts
// with the first and last name Apple gives on the first sign-in; it chooses a username next.
async function accountFor(q, provider, subject, email, names) {
  const find = () => q('select u.* from identities i join users u on u.id = i.user_id where i.provider = $1 and i.subject = $2', [provider, subject]);
  let [user] = await find();
  if (user) return user;
  if (email) [user] = await q('select * from users where email = $1', [email]);
  if (!user) {
    const part = (x) => String(x || '').trim().slice(0, 30);
    [user] = await q(
      `insert into users (email, first_name, last_name) values ($1, $2, $3)
       on conflict (email) do update set email = excluded.email returning *`, [email, part(names.first), part(names.last)]);
  }
  await q('insert into identities (provider, subject, user_id) values ($1, $2, $3) on conflict do nothing', [provider, subject, user.id]);
  [user] = await find();   // the same, unless another phone linked this ID a moment ago
  return user;
}

// ---------- the demo account ----------
// App Review asks for a username and password, which Apple's own sign-in can't give them.
const DEMO_PASSWORD_MIN = 12;
async function demoRight(username, password) {
  const u = (process.env.DEMO_USERNAME || '').trim().toLowerCase(), p = process.env.DEMO_PASSWORD || '';
  if (!u || p.length < DEMO_PASSWORD_MIN) throw new Fail('missing', 404);
  if (typeof username !== 'string' || typeof password !== 'string' || username.length > 200 || password.length > 200) return false;
  // Hashes are compared, so how long a wrong guess takes says nothing about the right one.
  return (await sha256(username.trim().toLowerCase() + '\n' + password)) === (await sha256(u + '\n' + p));
}
// Its name, and sample collections and progress whenever it has no collections (new, or deleted by the last reviewer).
async function fillDemo(q, user) {
  for (let n = 0; !user.username && n < 5; n++) {
    const username = 'demo_account' + (n ? '_' + randomToken().replace(/[^a-z0-9]/g, '').slice(0, 5) : '');
    const [named] = await q(
      `update users set name = 'Demo Account', first_name = 'Demo', last_name = 'Account', username = $2
       where id = $1 and not exists (select 1 from users where username = $2) returning *`, [user.id, username]);
    if (named) user = named;
  }
  const [has] = await q('select 1 from collections where owner = $1 and not deleted limit 1', [user.id]);
  if (has) return user;
  const now = Date.now(), DAY_MS = 86400000;
  const verse = (book, chap, from, to = from) => ({ book, chap, from, to, tr: 'ESV' });
  const progress = {};
  // Heard that many times, last practiced that many days ago, and memorized or not.
  const did = (s, heard, daysAgo, memorized) => {
    const b = BOOKS.findIndex(([name]) => name === s.book) + 1, at = now - daysAgo * DAY_MS;
    for (let v = s.from; v <= s.to; v++) progress[b * 1000000 + s.chap * 1000 + v] = [heard, memorized ? at : 0, at];
  };
  const hope = [verse('John', 3, 16), verse('Romans', 8, 28), verse('Philippians', 4, 6, 7), verse('Isaiah', 40, 31)];
  const trust = [verse('Proverbs', 3, 5, 6), verse('Joshua', 1, 9), verse('Galatians', 5, 22, 23)];
  did(hope[0], 5, 2, true); did(hope[1], 4, 1, true); did(hope[2], 3, 0, false);
  did(trust[0], 4, 0, true); did(trust[1], 2, 1, false);
  await sync(q, user, { since: 0, progress, folders: [
    { id: 'demo-hope', name: 'Hope and comfort', pos: 0, mode: 'one', pub: true, sections: hope },
    { id: 'demo-trust', name: 'Trusting God', pos: 1, mode: 'one', pub: false, sections: trust },
  ] });
  return user;
}

// ---------- the database ----------
// q(text, params) runs one statement and returns its rows. q.batch(list), where the database
// offers it, runs several [text, params] in one request and returns each one's rows: EAS Hosting
// lets each visit make only so many requests, so anything that would loop goes through many().
async function many(q, list) {
  if (!list.length) return [];
  if (q.batch) return q.batch(list);
  const out = [];
  for (const [text, params] of list) out.push(await q(text, params));
  return out;
}
const ready = new WeakMap();
async function ensureSchema(q) {
  if (!ready.has(q)) ready.set(q, many(q, SCHEMA.map((s) => [s, []])));
  try { await ready.get(q); } catch (e) { ready.delete(q); throw e; }
}

async function signedIn(request, q) {
  const m = /^Bearer (\S+)$/.exec(request.headers.get('authorization') || '');
  if (!m) throw new Fail('auth', 401);
  const rows = await q(
    `select u.* from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.created_at > now() - interval '${SESSION_DAYS} days'`, [await sha256(m[1])]);
  if (!rows.length) throw new Fail('auth', 401);
  return rows[0];
}

// How `me` and `other` are connected: self, friends, sent (me -> them), received, or none.
// The same for several people at once, in one query: { id: relation }.
async function relations(q, me, others) {
  const out = {};
  for (const id of others) out[id] = id === me ? 'self' : 'none';
  if (!others.length) return out;
  const rows = await q(
    `select requester, addressee, status from friendships
     where (requester = $1 and addressee = any($2::uuid[])) or (addressee = $1 and requester = any($2::uuid[]))`, [me, others]);
  for (const r of rows) {
    const id = r.requester === me ? r.addressee : r.requester;
    out[id] = r.status === 'accepted' ? 'friends' : r.requester === me ? 'sent' : 'received';
  }
  return out;
}
async function relation(q, me, other) {
  if (me === other) return 'self';
  const rows = await q(
    `select requester, status from friendships
     where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)`, [me, other]);
  if (!rows.length) return 'none';
  if (rows[0].status === 'accepted') return 'friends';
  return rows[0].requester === me ? 'sent' : 'received';
}

const COLLECTION_COLUMNS = `c.id, c.local_id, c.title, c.sections, c.updated_at, u.id as owner_id, u.name as owner_name, u.username as owner_username, u.avatar_at as owner_avatar_at`;
const shapeCollection = (r) => ({
  id: r.id, localId: r.local_id, title: r.title, sections: r.sections, updatedAt: r.updated_at,
  owner: { id: r.owner_id, name: r.owner_name, username: r.owner_username, avatar: r.owner_avatar_at ? new Date(r.owner_avatar_at).getTime() : null },
});

// ---------- routes ----------
async function route(method, parts, request, q) {
  const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
  const [a, b] = parts;

  // Sign in with an Apple or Google ID token (or, while developing, a name) for a session.
  if (method === 'POST' && a === 'auth' && (b === 'apple' || b === 'google' || b === 'dev')) {
    let subject, email = null;
    if (b === 'dev') {
      if (!dev() || process.env.DEV_SIGNIN !== '1') throw new Fail('missing', 404);
      subject = String(body.key || '').trim().toLowerCase();
      if (!subject || subject.length > 200) throw new Fail('bad');
      if (EMAIL.test(subject)) email = subject;
    } else {
      const t = await verifyIdToken(b, body.token);
      subject = t.sub;
      const confirmed = t.email_verified === true || t.email_verified === 'true';
      if (confirmed && typeof t.email === 'string' && EMAIL.test(t.email) && t.email.length <= 200) email = t.email.trim().toLowerCase();
    }
    const user = await accountFor(q, b, subject, email, { first: body.first, last: body.last });
    const token = randomToken();
    await q('insert into sessions (token_hash, user_id) values ($1, $2)', [await sha256(token), user.id]);
    return json({ token, user: meUser(user) });
  }

  // The demo account, by username and password (see demoRight).
  if (method === 'POST' && a === 'auth' && b === 'demo') {
    if (!(await demoRight(body.username, body.password))) throw new Fail('demo', 401);
    const user = await fillDemo(q, await accountFor(q, 'demo', 'review', null, {}));
    const token = randomToken();
    await q('insert into sessions (token_hash, user_id) values ($1, $2)', [await sha256(token), user.id]);
    return json({ token, user: meUser(user) });
  }

  // Featured: the public collections trusted members chose to feature, open to everyone, signed in or not.
  if (method === 'GET' && a === 'collections' && b === undefined && new URL(request.url).searchParams.get('scope') === 'featured') {
    const rows = await q(
      `select ${COLLECTION_COLUMNS} from collections c join users u on u.id = c.owner
       where c.is_public and c.featured and u.trusted and not u.is_private and u.username is not null order by c.updated_at desc limit 100`);
    return json({ collections: rows.map(shapeCollection) });
  }

  const me = await signedIn(request, q);

  if (method === 'POST' && a === 'auth' && b === 'signout') {
    const token = request.headers.get('authorization').slice(7);
    await q('delete from sessions where token_hash = $1', [await sha256(token)]);
    return json({ ok: true });
  }

  if (method === 'POST' && a === 'sync' && !b) return sync(q, me, body);

  // Your own profile.
  // Older versions of the app send their totals here; newer ones sync their progress instead.
  if (method === 'PUT' && a === 'me' && b === 'stats') {   // the app sends this when your progress changes
    const n = (v, max) => {
      if (!Number.isInteger(v) || v < 0 || v > max) throw new Fail('bad');
      return v;
    };
    const badges = Array.isArray(body.badges) ? body.badges : [];
    if (badges.length > BADGES_MAX || !badges.every((x) => typeof x === 'string' && BADGE.test(x))) throw new Fail('bad');
    const stats = {
      points: n(body.points, 1e8), memorized: n(body.memorized, 1e5), heard: n(body.heard, 1e5),
      week: n(body.week, 1e14), weekMem: n(body.weekMem, 1e5), weekHeard: n(body.weekHeard, 1e5),
      badges: [...new Set(badges)],
    };
    await q('update users set stats = $1 where id = $2', [JSON.stringify(stats), me.id]);
    return json({ ok: true });
  }
  if (a === 'me' && !b) {
    if (method === 'GET') {
      const [r] = await q(`select count(*)::int as n from friendships where addressee = $1 and status = 'pending'`, [me.id]);
      return json({ user: meUser(me), friends: await friendCount(q, me.id), requests: r.n });
    }
    if (method === 'PATCH') {
      // First and last name are required, the middle name isn't; older apps send one name instead.
      const part = (v, d) => String(v ?? d ?? '').trim().replace(/\s+/g, ' ');
      const parts = body.first !== undefined || body.last !== undefined;
      const first = part(body.first, me.first_name), middle = part(body.middle, me.middle_name), last = part(body.last, me.last_name);
      if (parts && (!first || !last || first.length > 30 || middle.length > 30 || last.length > 30)) throw new Fail('name');
      const name = parts ? first + ' ' + last : part(body.name, me.name);
      const username = String(body.username ?? me.username ?? '').trim().toLowerCase().replace(/^@/, '');
      if (!name || name.length > 61) throw new Fail('name');
      if (!USERNAME.test(username)) throw new Fail('username');
      const taken = await q('select 1 from users where username = $1 and id <> $2', [username, me.id]);
      if (taken.length) throw new Fail('taken', 409);
      const banner = body.banner === undefined ? me.banner : String(body.banner);
      if (!BANNERS.includes(banner)) throw new Fail('banner');
      if (body.private !== undefined && typeof body.private !== 'boolean') throw new Fail('bad');
      // The unique index has the last word on usernames, for two people choosing one at once.
      let user;
      try {
        [user] = await q('update users set name = $1, username = $2, banner = $3, first_name = $4, middle_name = $5, last_name = $6, is_private = $7 where id = $8 returning *',
          [name, username, banner, parts ? first : me.first_name, parts ? middle : me.middle_name, parts ? last : me.last_name,
            body.private ?? me.is_private, me.id]);
      } catch (e) {
        if (e && (e.code === '23505' || /unique|duplicate/i.test(String(e.message)))) throw new Fail('taken', 409);
        throw e;
      }
      if (body.avatar !== undefined) {   // a new photo, or null to remove it
        const avatar = body.avatar === null ? null : String(body.avatar);
        if (avatar !== null && (avatar.length > AVATAR_MAX || !AVATAR.test(avatar))) throw new Fail('avatar');
        [user] = await q('update users set avatar = $1, avatar_at = $2 where id = $3 returning *', [avatar, avatar ? new Date() : null, me.id]);
      }
      return json({ user: meUser(user), friends: await friendCount(q, me.id) });
    }
    if (method === 'DELETE') {   // deletes sessions, friendships and collections with it
      await q('delete from users where id = $1', [me.id]);
      return json({ ok: true });
    }
  }

  // Find people by username or name.
  if (method === 'GET' && a === 'people' && !b) {
    const text = (new URL(request.url).searchParams.get('q') || '').trim().toLowerCase().replace(/^@/, '');
    if (text.length < 2) return json({ people: [] });
    const like = text.replace(/[\\%_]/g, (ch) => '\\' + ch);
    const rows = await q(
      `select ${USER_COLUMNS} from users
       where id <> $1 and username is not null and (username like $2 or lower(name) like $3)
         and not exists (select 1 from identities i where i.user_id = users.id and i.provider = 'demo')
       order by (username = $4) desc, username limit 20`,
      [me.id, like + '%', '%' + like + '%', text]);
    const rel = await relations(q, me.id, rows.map((r) => r.id));
    return json({ people: rows.map((r) => ({ ...publicUser(r), relation: rel[r.id] })) });
  }
  // Someone's profile and their public collections.
  if (method === 'GET' && a === 'people' && b) {
    // By id, or by username as @name (the ready-made collections link to an account this way).
    const byName = b.startsWith('@');
    if (!byName && !UUID.test(b)) throw new Fail('missing', 404);
    const rows = byName
      ? await q(`select ${USER_COLUMNS}, stats from users where username = $1`, [b.slice(1).toLowerCase()])
      : await q(`select ${USER_COLUMNS}, stats from users where id = $1 and username is not null`, [b]);
    if (!rows.length) throw new Fail('missing', 404);
    const id = rows[0].id;
    const rel = id === me.id ? 'self' : await relation(q, me.id, id);
    // Someone else's private account: only who they are, until you're friends.
    if (rows[0].is_private && rel !== 'self' && rel !== 'friends') {
      return json({ user: publicUser(rows[0]), friends: await friendCount(q, id), relation: rel, locked: true, stats: null, collections: [] });
    }
    const week = Number(new URL(request.url).searchParams.get('week')) || 0;   // when the viewer's week began
    const stats = (await statsFromProgress(q, id, week)) || rows[0].stats || null;
    const collections = await q(
      `select ${COLLECTION_COLUMNS} from collections c join users u on u.id = c.owner
       where c.owner = $1 and c.is_public order by c.updated_at desc`, [id]);
    return json({
      user: publicUser(rows[0]), friends: await friendCount(q, id),
      relation: rel,
      stats,   // from their synced progress (or what an older app sent); null if neither
      collections: collections.map(shapeCollection),
    });
  }
  // A profile photo, as a data URL.
  if (method === 'GET' && a === 'avatar' && b) {
    if (!UUID.test(b)) throw new Fail('missing', 404);
    const rows = await q('select avatar from users where id = $1 and avatar is not null', [b]);
    if (!rows.length) throw new Fail('missing', 404);
    return json({ data: rows[0].avatar });
  }

  // Friends: the list, requests both ways, and adding or removing one.
  if (a === 'friends' && !b && method === 'GET') {
    const rows = await q(
      `select f.requester, f.status, ${U_COLUMNS} from friendships f
       join users u on u.id = case when f.requester = $1 then f.addressee else f.requester end
       where f.requester = $1 or f.addressee = $1 order by u.name`, [me.id]);
    const pick = (fn) => rows.filter(fn).map(publicUser);
    return json({
      friends: pick((r) => r.status === 'accepted'),
      incoming: pick((r) => r.status === 'pending' && r.requester !== me.id),
      outgoing: pick((r) => r.status === 'pending' && r.requester === me.id),
    });
  }
  if (a === 'friends' && b) {
    if (!UUID.test(b) || b === me.id) throw new Fail('bad');
    const exists = await q('select 1 from users where id = $1 and username is not null', [b]);
    if (!exists.length) throw new Fail('missing', 404);
    const now = await relation(q, me.id, b);
    if (method === 'POST') {   // send a request, or accept theirs
      if (now === 'none') await q(`insert into friendships (requester, addressee, status) values ($1, $2, 'pending')`, [me.id, b]);
      if (now === 'received') await q(`update friendships set status = 'accepted' where requester = $1 and addressee = $2`, [b, me.id]);
      return json({ relation: await relation(q, me.id, b) });
    }
    if (method === 'DELETE') {   // unfriend, decline, or cancel
      await q('delete from friendships where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)', [me.id, b]);
      return json({ relation: 'none' });
    }
  }

  // Shared collections.
  if (a === 'collections' && !b && method === 'GET') {
    // Your friends' public collections (the app calls these Community).
    if (new URL(request.url).searchParams.get('scope') !== 'friends') throw new Fail('bad');
    const rows = await q(
      `select ${COLLECTION_COLUMNS} from collections c join users u on u.id = c.owner
       join friendships f on f.status = 'accepted' and
         ((f.requester = $1 and f.addressee = c.owner) or (f.addressee = $1 and f.requester = c.owner))
       where c.is_public order by c.updated_at desc limit 100`, [me.id]);
    return json({ collections: rows.map(shapeCollection) });
  }
  if (a === 'collections' && b) {
    if (b.length > 40) throw new Fail('bad');
    if (method === 'PUT') {
      const title = String(body.title || '').trim();
      if (!title || title.length > 60) throw new Fail('bad');
      const sections = cleanSections(body.sections);
      await q(
        `insert into collections (owner, local_id, title, sections, is_public, changed_at) values ($1, $2, $3, $4, $5, $6)
         on conflict (owner, local_id) do update
           set title = excluded.title, sections = excluded.sections, is_public = excluded.is_public and collections.lib is null, deleted = false,
             updated_at = now(), changed_at = $6`,
        [me.id, b, title, JSON.stringify(sections), body.public === true, Date.now()]);
      return json({ ok: true });
    }
    if (method === 'DELETE') {   // older apps unsharing: keep the collection, just make it private
      await q('update collections set is_public = false, changed_at = $3 where owner = $1 and local_id = $2', [me.id, b, Date.now()]);
      return json({ ok: true });
    }
  }

  throw new Fail('missing', 404);
}

export async function handle(request, q) {
  try {
    if (!q) throw new Fail('nodb', 503);
    await ensureSchema(q);
    const path = new URL(request.url).pathname.replace(/^.*\/api\/social\/?/, '');
    return await route(request.method, path.split('/').filter(Boolean).map(decodeURIComponent), request, q);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    console.error('[stored-up] social api', e);
    return json({ error: 'server' }, 500);
  }
}
