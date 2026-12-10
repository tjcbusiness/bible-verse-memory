// Accounts, profiles, friends and shared collections. The app calls /api/social/<path>;
// app/api/social/[...path]+api.js hands each request to handle() below with a query function.
//
// Data lives in Postgres (Neon in production; tests use an in-memory copy). Sign-in is by
// email code: POST auth/code sends a 6-digit code, POST auth/verify swaps it for a session
// token, which the app keeps in the phone's secure store and sends as "Authorization: Bearer".
// Only hashes of codes and tokens are stored.
//
// Shared collections hold references only (book, chapter, verses), never Bible text: whoever
// adds one fetches the text through the app's own ESV key, like the built-in collections.
//
// Environment:
//   DATABASE_URL     the Neon connection string (required)
//   RESEND_API_KEY   sends the sign-in emails through Resend; without it, codes are printed
//   EMAIL_FROM       the sender, e.g. "Stored Up <codes@example.com>"   in the server log
//                    while developing, and sign-in is refused in production.

import { BOOKS } from '../src/books';

export const SCHEMA = [
  `create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    name text not null default '',
    username text unique,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists login_codes (
    email text primary key,
    code_hash text not null,
    expires_at timestamptz not null,
    attempts int not null default 0,
    sent_at timestamptz not null default now()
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
  // Trusted members: their public collections are Featured for everyone. Set with npm run trust.
  'alter table users add column if not exists trusted boolean not null default false',
  // What others see of your progress: { points, memorized, heard, week, weekMem, weekHeard, badges: [achievement ids] }.
  // week is when the week the weekly counts belong to began (ms).
  'alter table users add column if not exists stats jsonb',
];

const CODE_MINUTES = 10;      // a code works this long
const CODE_TRIES = 5;         // wrong guesses before the code is thrown away
const RESEND_SECONDS = 30;    // wait between codes to the same address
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
function randomCode() {
  // Rejection sampling keeps every 6-digit code equally likely.
  const max = 4294000000;   // a multiple of 1,000,000 just under 2^32
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    if (n < max) return String(n % 1000000).padStart(6, '0');
  }
}

// avatar is when the photo last changed (or null), so the app knows when to fetch it again.
const publicUser = (u) => ({
  id: u.id, name: u.name, username: u.username, joined: u.created_at, banner: u.banner || 'dawn',
  avatar: u.avatar_at ? new Date(u.avatar_at).getTime() : null,
});
const USER_COLUMNS = 'id, name, username, created_at, banner, avatar_at';
const U_COLUMNS = 'u.id, u.name, u.username, u.created_at, u.banner, u.avatar_at';
async function friendCount(q, id) {
  const [r] = await q(`select count(*)::int as n from friendships where status = 'accepted' and (requester = $1 or addressee = $1)`, [id]);
  return r.n;
}
const meUser = (u) => ({ ...publicUser(u), email: u.email });

// A collection's sections, checked against the Bible's real chapters and verses.
function cleanSections(list) {
  if (!Array.isArray(list) || !list.length || list.length > 100) throw new Fail('bad');
  return list.map((x) => {
    const verses = x && CHAPTERS.get(x.book);
    const chap = Number(x && x.chap), from = Number(x && x.from), to = Number(x && x.to);
    if (!verses || !Number.isInteger(chap) || chap < 1 || chap > verses.length) throw new Fail('bad');
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > verses[chap - 1]) throw new Fail('bad');
    return { book: x.book, chap, from, to };
  });
}

async function sendCode(email, code) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Fail('nomail', 503);
    console.log(`[stored-up] sign-in code for ${email}: ${code}`);   // development only
    return;
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM, to: [email],
      subject: `${code} is your Stored Up code`,
      text: `Your Stored Up sign-in code is ${code}. It works for ${CODE_MINUTES} minutes.`,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Fail('mail', 502);
}

// ---------- the database ----------
// q(text, params) runs one statement and returns its rows.
const ready = new WeakMap();
async function ensureSchema(q) {
  if (!ready.has(q)) ready.set(q, (async () => { for (const s of SCHEMA) await q(s, []); })());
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
async function relation(q, me, other) {
  if (me === other) return 'self';
  const rows = await q(
    `select requester, status from friendships
     where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)`, [me, other]);
  if (!rows.length) return 'none';
  if (rows[0].status === 'accepted') return 'friends';
  return rows[0].requester === me ? 'sent' : 'received';
}

const COLLECTION_COLUMNS = `c.id, c.title, c.sections, c.updated_at, u.id as owner_id, u.name as owner_name, u.username as owner_username, u.avatar_at as owner_avatar_at`;
const shapeCollection = (r) => ({
  id: r.id, title: r.title, sections: r.sections, updatedAt: r.updated_at,
  owner: { id: r.owner_id, name: r.owner_name, username: r.owner_username, avatar: r.owner_avatar_at ? new Date(r.owner_avatar_at).getTime() : null },
});

// ---------- routes ----------
async function route(method, parts, request, q) {
  const body = method === 'GET' || method === 'DELETE' ? {} : await request.json().catch(() => ({}));
  const [a, b] = parts;

  // Sign in: ask for a code, then swap it for a session.
  if (method === 'POST' && a === 'auth' && b === 'code') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 200) throw new Fail('email');
    const recent = await q(`select 1 from login_codes where email = $1 and sent_at > now() - interval '${RESEND_SECONDS} seconds'`, [email]);
    if (recent.length) throw new Fail('wait', 429);
    const code = randomCode();
    await q(
      `insert into login_codes (email, code_hash, expires_at, attempts, sent_at)
       values ($1, $2, now() + interval '${CODE_MINUTES} minutes', 0, now())
       on conflict (email) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now()`,
      [email, await sha256(email + ':' + code)]);
    await sendCode(email, code);
    return json({ ok: true });
  }
  if (method === 'POST' && a === 'auth' && b === 'verify') {
    const email = String(body.email || '').trim().toLowerCase();
    const code = String(body.code || '').replace(/\D/g, '');
    const rows = await q('select * from login_codes where email = $1 and expires_at > now()', [email]);
    if (!rows.length || rows[0].attempts >= CODE_TRIES) throw new Fail('expired');
    if (code.length !== 6 || rows[0].code_hash !== await sha256(email + ':' + code)) {
      await q('update login_codes set attempts = attempts + 1 where email = $1', [email]);
      throw new Fail(rows[0].attempts + 1 >= CODE_TRIES ? 'expired' : 'code');
    }
    await q('delete from login_codes where email = $1', [email]);
    const [user] = await q(
      `insert into users (email) values ($1) on conflict (email) do update set email = excluded.email returning *`, [email]);
    const token = randomToken();
    await q('insert into sessions (token_hash, user_id) values ($1, $2)', [await sha256(token), user.id]);
    return json({ token, user: meUser(user) });
  }

  // Featured: public collections by trusted members, open to everyone, signed in or not.
  if (method === 'GET' && a === 'collections' && b === undefined && new URL(request.url).searchParams.get('scope') === 'featured') {
    const rows = await q(
      `select ${COLLECTION_COLUMNS} from collections c join users u on u.id = c.owner
       where c.is_public and u.trusted and u.username is not null order by c.updated_at desc limit 100`);
    return json({ collections: rows.map(shapeCollection) });
  }

  const me = await signedIn(request, q);

  if (method === 'POST' && a === 'auth' && b === 'signout') {
    const token = request.headers.get('authorization').slice(7);
    await q('delete from sessions where token_hash = $1', [await sha256(token)]);
    return json({ ok: true });
  }

  // Your own profile.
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
      const name = String(body.name ?? me.name).trim().replace(/\s+/g, ' ');
      const username = String(body.username ?? me.username ?? '').trim().toLowerCase().replace(/^@/, '');
      if (!name || name.length > 40) throw new Fail('name');
      if (!USERNAME.test(username)) throw new Fail('username');
      const taken = await q('select 1 from users where username = $1 and id <> $2', [username, me.id]);
      if (taken.length) throw new Fail('taken', 409);
      const banner = body.banner === undefined ? me.banner : String(body.banner);
      if (!BANNERS.includes(banner)) throw new Fail('banner');
      let [user] = await q('update users set name = $1, username = $2, banner = $3 where id = $4 returning *', [name, username, banner, me.id]);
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
       order by (username = $4) desc, username limit 20`,
      [me.id, like + '%', '%' + like + '%', text]);
    const people = [];
    for (const r of rows) people.push({ ...publicUser(r), relation: await relation(q, me.id, r.id) });
    return json({ people });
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
    const collections = await q(
      `select ${COLLECTION_COLUMNS} from collections c join users u on u.id = c.owner
       where c.owner = $1 and c.is_public order by c.updated_at desc`, [id]);
    return json({
      user: publicUser(rows[0]), friends: await friendCount(q, id),
      relation: id === me.id ? 'self' : await relation(q, me.id, id),
      stats: rows[0].stats || null,   // null until their app has sent it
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
        `insert into collections (owner, local_id, title, sections, is_public) values ($1, $2, $3, $4, $5)
         on conflict (owner, local_id) do update
           set title = excluded.title, sections = excluded.sections, is_public = excluded.is_public, updated_at = now()`,
        [me.id, b, title, JSON.stringify(sections), body.public === true]);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      await q('delete from collections where owner = $1 and local_id = $2', [me.id, b]);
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
