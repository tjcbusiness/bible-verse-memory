// Runs the social API against an in-memory Postgres (PGlite): npm run test:server
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const { handle } = await import('./.social.bundle.mjs');
const db = new PGlite();
// Like the hosted server: q.batch runs several statements as one request. requests counts them,
// since EAS Hosting allows each visit only so many.
let requests = 0;
const q = async (text, params) => { requests++; return (await db.query(text, params)).rows; };
q.batch = async (list) => { requests++; return db.transaction(async (tx) => {
  const out = [];
  for (const [text, params] of list) out.push((await tx.query(text, params)).rows);
  return out;
}); };

// Apple and Google, played by a key made here: their key addresses return its public half.
process.env.GOOGLE_CLIENT_IDS = 'web-client';
const pair = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (url === 'https://appleid.apple.com/auth/keys' || url === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [jwk] });
  return realFetch(url, init);
};
const b64url = (x) => Buffer.from(x).toString('base64url');
async function idToken(provider, claims, key = pair.privateKey) {
  const base = provider === 'apple'
    ? { iss: 'https://appleid.apple.com', aud: 'com.timcaseria.bible-verse-memory-app' }
    : { iss: 'https://accounts.google.com', aud: 'web-client' };
  const body = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64url(JSON.stringify({ ...base, exp: Math.floor(Date.now() / 1000) + 600, ...claims }));
  return body + '.' + b64url(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(body))));
}

async function call(method, path, body, token) {
  const r = await handle(new Request('http://x/api/social/' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }), q);
  return { status: r.status, ...(await r.json()) };
}
const appleIn = async (sub, extra = {}, names) => call('POST', 'auth/apple', { token: await idToken('apple', { sub, ...extra }), ...names });
async function signIn(sub, username, name) {
  const r = await appleIn(sub);
  assert.ok(r.token);
  const p = await call('PATCH', 'me', { name, username }, r.token);
  assert.equal(p.user.username, username);
  return { token: r.token, id: p.user.id };
}

// sign-in (the very first visit also sets up the tables, in one request)
requests = 0;
assert.equal((await call('GET', 'me')).status, 401);
assert.ok(requests <= 2, 'setting up the tables took ' + requests + ' requests');
const ann = await signIn('ann-apple', 'ann', 'Ann Lee');
const bob = await signIn('bob-apple', 'bob_r', 'Bob Ray');
const cat = await signIn('cat-apple', 'cat', 'Cat Moss');
assert.equal((await call('PATCH', 'me', { name: 'X', username: 'ann' }, bob.token)).error, 'taken');
assert.equal((await call('PATCH', 'me', { name: 'X', username: 'A!' }, bob.token)).error, 'username');
{
  // The same Apple ID comes back to the same account; Apple's name fills in a new one.
  assert.equal((await appleIn('ann-apple')).user.id, ann.id);
  const fay = await appleIn('fay-apple', {}, { first: ' Fay ', last: 'Wu' });
  assert.deepEqual([fay.user.first, fay.user.last, fay.user.username], ['Fay', 'Wu', null]);
  // Tokens that are forged, expired, for another app or from the wrong issuer are refused.
  const bad = async (provider, claims, key) => (await call('POST', 'auth/' + provider, { token: await idToken(provider, { sub: 'x', ...claims }, key) })).error;
  assert.equal(await bad('apple', {}, other.privateKey), 'apple');
  assert.equal(await bad('apple', { exp: Math.floor(Date.now() / 1000) - 600 }), 'apple');
  assert.equal(await bad('apple', { aud: 'com.someone.else' }), 'apple');
  assert.equal(await bad('google', { iss: 'https://appleid.apple.com' }), 'google');
  assert.equal(await bad('google', { aud: 'com.timcaseria.bible-verse-memory-app' }), 'google');
  assert.equal((await call('POST', 'auth/apple', { token: 'nonsense' })).error, 'apple');
  // A Google sign-in with the same confirmed email as an Apple one is the same account;
  // an unconfirmed email isn't trusted to join them.
  const gil = await appleIn('gil-apple', { email: 'Gil@Example.com', email_verified: 'true' });
  const g1 = await call('POST', 'auth/google', { token: await idToken('google', { sub: 'gil-google', email: 'gil@example.com', email_verified: true }) });
  assert.equal(g1.user.id, gil.user.id);
  const g2 = await call('POST', 'auth/google', { token: await idToken('google', { sub: 'other-google', email: 'gil@example.com', email_verified: false }) });
  assert.notEqual(g2.user.id, gil.user.id);
  // The sign-in for the Simulator is off unless DEV_SIGNIN=1, and never in production.
  assert.equal((await call('POST', 'auth/dev', { key: 'tim@example.com' })).status, 404);
  process.env.DEV_SIGNIN = '1';
  const d = await call('POST', 'auth/dev', { key: 'gil@example.com' });
  assert.equal(d.user.id, gil.user.id);
  process.env.NODE_ENV = 'production';
  assert.equal((await call('POST', 'auth/dev', { key: 'tim@example.com' })).status, 404);
  delete process.env.NODE_ENV; delete process.env.DEV_SIGNIN;
}

// The demo sign-in: off until it's set up with a long password, then only the right username and
// password open it, and only its own account, with sample verses in it.
{
  const demo = (username, password) => call('POST', 'auth/demo', { username, password });
  assert.equal((await demo('review', 'a long password')).status, 404);
  process.env.DEMO_USERNAME = 'Review'; process.env.DEMO_PASSWORD = 'short';
  assert.equal((await demo('review', 'short')).status, 404);
  process.env.DEMO_PASSWORD = 'correct horse battery';
  for (const [u, p] of [['review', 'wrong'], ['review', ''], ['ann', 'correct horse battery'], ['', ''], [undefined, undefined], [['review'], { a: 1 }],
    ['review', 'correct horse battery '], ['review', 'Correct horse battery']]) {
    const x = await demo(u, p);
    assert.deepEqual([x.status, x.error, x.token], [401, 'demo', undefined]);
  }
  const d = await demo(' review ', 'correct horse battery');
  assert.deepEqual([d.user.name, d.user.username, d.user.email, d.user.trusted], ['Demo Account', 'demo_account', null, false]);
  const s = await call('POST', 'sync', { since: 0 }, d.token);
  assert.deepEqual(s.folders.map((f) => [f.name, f.sections.length]), [['Hope and comfort', 4], ['Trusting God', 3]]);
  assert.equal(Object.values(s.progress).filter((x) => x[1] > 0).length, 4);
  // Signing in again is the same account, and doesn't add to its progress.
  const again = await demo('review', 'correct horse battery');
  assert.equal(again.user.id, d.user.id);
  assert.deepEqual((await call('POST', 'sync', { since: 0 }, again.token)).progress, s.progress);
  // People don't find it by searching.
  assert.deepEqual((await call('GET', 'people?q=demo', null, ann.token)).people, []);
  // If a reviewer deletes it, the next sign-in makes it again, filled in.
  await call('DELETE', 'me', null, d.token);
  const back = await demo('review', 'correct horse battery');
  assert.notEqual(back.user.id, d.user.id);
  assert.equal((await call('POST', 'sync', { since: 0 }, back.token)).folders.length, 2);
  // Someone else already has the username it would take.
  await call('DELETE', 'me', null, back.token);
  const taken = await signIn('taker-apple', 'demo_account', 'Some One');
  const other2 = await demo('review', 'correct horse battery');
  assert.ok(other2.user.username.startsWith('demo_account_') && other2.user.id !== taken.id);
  await call('DELETE', 'me', null, other2.token); await call('DELETE', 'me', null, taken.token);
  delete process.env.DEMO_USERNAME; delete process.env.DEMO_PASSWORD;
}

// Names in parts: first and last are needed, others see "First Last", and usernames stay unique
// in any case and even when two people choose one at the same moment.
{
  const dan = await signIn('dan-apple', 'dan', 'Dan');
  const p = await call('PATCH', 'me', { username: 'dan', first: ' Dan ', middle: 'Q', last: 'Hill' }, dan.token);
  assert.deepEqual([p.user.name, p.user.first, p.user.middle, p.user.last], ['Dan Hill', 'Dan', 'Q', 'Hill']);
  assert.equal((await call('PATCH', 'me', { username: 'dan', first: 'Dan', last: '' }, dan.token)).error, 'name');
  assert.equal((await call('PATCH', 'me', { username: 'dan', first: '', middle: 'Q', last: 'Hill' }, dan.token)).error, 'name');
  assert.equal((await call('PATCH', 'me', { username: 'ANN', first: 'A', last: 'B' }, dan.token)).error, 'taken');
  const seen = await call('GET', 'people/' + dan.id, null, ann.token);
  assert.equal(seen.user.name, 'Dan Hill');
  assert.equal(seen.user.middle, undefined);
  const e1 = await signIn('e1-apple', 'eone', 'E One'), e2 = await signIn('e2-apple', 'etwo', 'E Two');
  const both = await Promise.all([e1, e2].map((x) => call('PATCH', 'me', { username: 'same', first: 'E', last: 'X' }, x.token)));
  assert.deepEqual(both.map((r) => (r.user ? 'ok' : r.error)).sort(), ['ok', 'taken']);
}

// people search and friends
const found = await call('GET', 'people?q=bo', null, ann.token);
assert.deepEqual(found.people.map((p) => [p.username, p.relation]), [['bob_r', 'none']]);
assert.equal((await call('POST', 'friends/' + bob.id, null, ann.token)).relation, 'sent');
assert.deepEqual((await call('GET', 'people?q=bo', null, ann.token)).people.map((p) => p.relation), ['sent']);
assert.deepEqual((await call('GET', 'people?q=ann', null, bob.token)).people.map((p) => p.relation), ['received']);
assert.equal((await call('GET', 'people/' + ann.id, null, bob.token)).relation, 'received');
let bobs = await call('GET', 'friends', null, bob.token);
assert.deepEqual(bobs.incoming.map((p) => p.username), ['ann']);
assert.equal((await call('GET', 'me', null, bob.token)).requests, 1);
assert.equal((await call('POST', 'friends/' + ann.id, null, bob.token)).relation, 'friends');
bobs = await call('GET', 'friends', null, bob.token);
assert.deepEqual(bobs.friends.map((p) => p.username), ['ann']);
assert.deepEqual((await call('GET', 'people?q=bo', null, ann.token)).people.map((p) => p.relation), ['friends']);
assert.equal(bobs.incoming.length, 0);

// Asking is never enough by itself: asking twice still waits for an answer, and it can be declined.
{
  const people = async (who) => { const f = await call('GET', 'friends', null, who.token); return [f.friends, f.incoming, f.outgoing].map((l) => l.map((p) => p.username)); };
  const hal = await signIn('hal-apple', 'hal', 'Hal Orr');
  assert.equal((await call('POST', 'friends/' + cat.id, null, hal.token)).relation, 'sent');
  assert.equal((await call('POST', 'friends/' + cat.id, null, hal.token)).relation, 'sent');
  assert.deepEqual(await people(hal), [[], [], ['cat']]);
  assert.deepEqual(await people(cat), [[], ['hal'], []]);
  assert.equal((await call('DELETE', 'friends/' + hal.id, null, cat.token)).relation, 'none');
  assert.deepEqual([await people(hal), await people(cat)], [[[], [], []], [[], [], []]]);
}

// collections: private ones stay private, public ones show to friends, and to everyone
// under Featured only when a trusted owner features them
const sections = [{ book: 'Psalms', chap: 23, from: 1, to: 3 }, { book: 'John', chap: 3, from: 16, to: 16 }];
assert.equal((await call('PUT', 'collections/f1', { title: 'Mine', sections, public: false }, ann.token)).ok, true);
assert.equal((await call('GET', 'collections?scope=friends', null, bob.token)).collections.length, 0);
assert.equal((await call('GET', 'people/' + ann.id, null, bob.token)).collections.length, 0);
await call('PUT', 'collections/f1', { title: 'Mine', sections, public: true }, ann.token);
const fc = await call('GET', 'collections?scope=friends', null, bob.token);
assert.deepEqual(fc.collections.map((x) => [x.title, x.owner.username, x.sections.length]), [['Mine', 'ann', 2]]);
assert.equal(fc.collections[0].owner.avatar, null);
assert.equal((await call('GET', 'collections?scope=friends', null, cat.token)).collections.length, 0);
assert.equal((await call('GET', 'collections?scope=featured')).collections.length, 0);
assert.equal((await call('GET', 'collections?scope=everyone', null, cat.token)).error, 'bad');
{
  const mine = (extra) => ({ folders: [{ id: 'f1', name: 'Mine', pos: 0, pub: true, sections, ...extra }] });
  const featured = async () => (await call('GET', 'collections?scope=featured')).collections.map((x) => x.title);
  // Someone who isn't trusted can't feature a collection.
  assert.equal((await call('GET', 'me', null, ann.token)).user.trusted, false);
  await call('POST', 'sync', mine({ feat: true }), ann.token);
  assert.deepEqual(await featured(), []);
  // Trusted: public alone isn't featured; featuring it is.
  await q(`update users set trusted = true where username = 'ann'`);
  assert.equal((await call('GET', 'me', null, ann.token)).user.trusted, true);
  assert.deepEqual(await featured(), []);
  const s1 = await call('POST', 'sync', mine({ feat: true }), ann.token);
  assert.equal(s1.folders.find((f) => f.id === 'f1').feat, true);
  assert.deepEqual(await featured(), ['Mine']);
  assert.equal((await call('GET', 'collections?scope=featured', null, cat.token)).collections.length, 1);
  // Each carries its id in the owner's app, so the owner's phone can open its own copy.
  assert.equal((await call('GET', 'collections?scope=featured')).collections[0].localId, 'f1');
  // An app that doesn't send feat leaves it featured; making it private takes it off Featured.
  await call('POST', 'sync', mine(), ann.token);
  assert.deepEqual(await featured(), ['Mine']);
  await call('POST', 'sync', mine({ pub: false, feat: true }), ann.token);
  assert.deepEqual(await featured(), []);
  await call('POST', 'sync', mine({ feat: false }), ann.token);
  assert.deepEqual(await featured(), []);
  await call('POST', 'sync', mine({ feat: true }), ann.token);
  assert.deepEqual(await featured(), ['Mine']);
  // No longer trusted: off Featured straight away.
  await q(`update users set trusted = false where username = 'ann'`);
  assert.deepEqual(await featured(), []);
  await q(`update users set trusted = true where username = 'ann'`);
  assert.deepEqual(await featured(), ['Mine']);
}
// A private account shows its progress and collections only to friends (bob is ann's friend, cat isn't).
{
  const see = async (who) => { const r = await call('GET', 'people/' + ann.id, null, who.token); return [!!r.locked, r.collections.length]; };
  const featured = async () => (await call('GET', 'collections?scope=featured')).collections.length;
  await call('PUT', 'me/stats', { points: 10, memorized: 1, heard: 1, week: 0, weekMem: 0, weekHeard: 0, badges: ['v1'] }, ann.token);
  assert.deepEqual([await see(cat), await featured()], [[false, 1], 1]);
  assert.equal((await call('PATCH', 'me', { private: 'yes' }, ann.token)).error, 'bad');
  assert.equal((await call('PATCH', 'me', { private: true }, ann.token)).user.private, true);
  assert.equal((await call('PATCH', 'me', { banner: 'dawn' }, ann.token)).user.private, true);   // other changes leave it
  assert.deepEqual([await see(cat), await see(bob), await see(ann), await featured()], [[true, 0], [false, 1], [false, 1], 0]);
  const locked = await call('GET', 'people/@ann', null, cat.token);
  assert.deepEqual([locked.stats, locked.user.username, locked.relation], [null, 'ann', 'none']);
  assert.equal((await call('GET', 'collections?scope=friends', null, bob.token)).collections.length, 1);
  // They can still be found and asked; asking alone doesn't open the account.
  assert.deepEqual((await call('GET', 'people?q=ann', null, cat.token)).people.map((p) => p.username), ['ann']);
  await call('POST', 'friends/' + ann.id, null, cat.token);
  assert.deepEqual(await see(cat), [true, 0]);
  await call('DELETE', 'friends/' + cat.id, null, ann.token);
  assert.equal((await call('PATCH', 'me', { private: false }, ann.token)).user.private, false);
  assert.deepEqual([await see(cat), await featured()], [[false, 1], 1]);
  await q("update users set stats = null where username = 'ann'");
}
assert.equal((await call('PUT', 'collections/f2', { title: 'Bad', sections: [{ book: 'Psalms', chap: 23, from: 1, to: 9 }], public: true }, ann.token)).error, 'bad');
assert.equal((await call('PUT', 'collections/f2', { title: 'Bad', sections: [{ book: 'Hezekiah', chap: 1, from: 1, to: 1 }], public: true }, ann.token)).error, 'bad');
await call('DELETE', 'collections/f1', null, ann.token);
assert.equal((await call('GET', 'collections?scope=featured')).collections.length, 0);

// progress summary, and looking someone up by @username
{
  assert.equal((await call('GET', 'people/' + ann.id, null, bob.token)).stats, null);
  const stats = { points: 210, memorized: 12, heard: 30, week: 1796000000000, weekMem: 2, weekHeard: 5, badges: ['v1', 'v10', 'psalms-start', 'v1'] };
  assert.equal((await call('PUT', 'me/stats', stats, ann.token)).ok, true);
  const seen = await call('GET', 'people/@Ann', null, bob.token);
  assert.equal(seen.user.id, ann.id);
  assert.deepEqual(seen.stats, { ...stats, badges: ['v1', 'v10', 'psalms-start'] });
  assert.equal((await call('GET', 'people/@ann', null, ann.token)).relation, 'self');
  assert.equal((await call('GET', 'people/@nobody', null, bob.token)).status, 404);
  assert.equal((await call('PUT', 'me/stats', { ...stats, points: -1 }, ann.token)).error, 'bad');
  assert.equal((await call('PUT', 'me/stats', { ...stats, badges: ['<b>'] }, ann.token)).error, 'bad');
  assert.equal((await call('PUT', 'me/stats', stats)).status, 401);
}

// sync: your collections, progress, days and settings, shared between two phones
{
  const v = (b, c, n) => b * 1000000 + c * 1000 + n;
  const ps23 = (n) => v(19, 23, n);
  // Phone A, first sync: everything it has.
  const a1 = await call('POST', 'sync', {
    since: 0,
    progress: { [ps23(1)]: [2, 0, 1000], [ps23(2)]: [1, 5000, 1000] },
    days: ['2026-12-01', '2026-12-02'],
    folders: [
      { id: 'fa', name: 'Psalm 23', pos: 0, mode: 'one', lib: 'psalm23', pub: false, sections: [{ book: 'Psalms', chap: 23, from: 1, to: 3, tr: 'ESV' }] },
      { id: 'fe', name: 'Empty', pos: 1, sections: [] },
    ],
    settings: { translation: 'ESV', reader: 'esv', rate: '0.9' },
  }, cat.token);
  assert.equal(a1.status, 200);
  assert.deepEqual(a1.progress, { [ps23(1)]: [2, 0, 1000], [ps23(2)]: [1, 5000, 1000] });
  assert.deepEqual(a1.folders.map((f) => [f.id, f.name, f.sections.length, f.pub]), [['fa', 'Psalm 23', 1, false], ['fe', 'Empty', 0, false]]);
  assert.equal(a1.folders[0].sections[0].tr, 'ESV');
  assert.deepEqual(a1.settings, { translation: 'ESV', reader: 'esv', rate: '0.9' });
  // A private collection is not shown to anyone.
  assert.equal((await call('GET', 'collections?scope=featured')).collections.length, 0);

  // Phone B, new: gets it all, then adds its own listens (they add up), an earlier memorized
  // date (it wins), and a later one (the earlier stays).
  const b1 = await call('POST', 'sync', { since: 0 }, cat.token);
  assert.deepEqual(b1.progress, a1.progress);
  assert.deepEqual(b1.days.sort(), ['2026-12-01', '2026-12-02']);
  assert.equal(b1.folders.length, 2);
  const b2 = await call('POST', 'sync', {
    since: b1.now,
    progress: { [ps23(1)]: [3, 4000, 3000], [ps23(2)]: [1, 9000, 500] },
    days: ['2026-12-02', '2026-12-03'],
    folders: [{ id: 'fe', deleted: true }],
  }, cat.token);
  assert.deepEqual(b2.progress, { [ps23(1)]: [5, 4000, 3000], [ps23(2)]: [2, 5000, 1000] });

  // Phone A again: sees B's changes, including the deleted collection.
  const a2 = await call('POST', 'sync', { since: a1.now }, cat.token);
  assert.deepEqual(a2.progress, b2.progress);
  assert.ok(a2.days.includes('2026-12-03'));
  assert.deepEqual(a2.folders.filter((f) => f.deleted).map((f) => f.id), ['fe']);
  // Nothing new since: nothing comes back (apart from the short overlap window).
  await new Promise((r) => setTimeout(r, 20));
  const quiet = await call('POST', 'sync', { since: Date.now() + 10000 }, cat.token);
  assert.deepEqual([Object.keys(quiet.progress).length, quiet.days.length, quiet.folders.length, quiet.settings], [0, 0, 0, null]);

  // No longer memorized.
  const un = await call('POST', 'sync', { since: a2.now, progress: { [ps23(1)]: [0, -1, 0], [ps23(4)]: [0, -1, 0] } }, cat.token);
  assert.deepEqual(un.progress[ps23(1)], [5, 0, 3000]);
  assert.deepEqual(un.progress[ps23(4)], [0, 0, 0]);

  // Making it public shares it; profile stats come from the synced progress.
  await call('POST', 'sync', { since: un.now, folders: [{ id: 'fa', name: 'Psalm 23', pos: 0, pub: true, sections: [{ book: 'Psalms', chap: 23, from: 1, to: 3 }] }] }, cat.token);
  const cats = await call('GET', 'people/' + cat.id + '?week=2000', null, ann.token);
  assert.deepEqual(cats.collections.map((x) => x.title), ['Psalm 23']);
  assert.equal(cats.stats.memorized, 1);
  assert.equal(cats.stats.heard, 2);
  assert.equal(cats.stats.weekMem, 1);     // memorized at 5000, after the week began at 2000
  assert.equal(cats.stats.weekHeard, 1);   // only 23:1 was last heard after 2000
  assert.ok(cats.stats.points > 0 && cats.stats.badges.includes('v1'));

  // A copy of someone else's collection keeps its author and can't be made public.
  await call('PUT', 'collections/fz', { title: 'Ann shares', sections: [{ book: 'John', chap: 3, from: 16, to: 16 }], public: true }, ann.token);
  const annz = (await call('GET', 'people/' + ann.id, null, cat.token)).collections.find((x) => x.title === 'Ann shares');
  const cp = await call('POST', 'sync', { since: un.now, folders: [{ id: 'fc', name: 'Ann shares', pos: 1, pub: true, lib: 'u:' + annz.id,
    by: { id: ann.id, name: 'Ann Lee', username: 'ann', avatar: null }, sections: [{ book: 'John', chap: 3, from: 16, to: 16 }] }] }, cat.token);
  const copy = cp.folders.find((f) => f.id === 'fc');
  assert.equal(copy.pub, false);
  assert.deepEqual([copy.by.id, copy.by.username, copy.by.name], [ann.id, 'ann', 'Ann Lee']);
  assert.deepEqual((await call('GET', 'people/' + cat.id, null, ann.token)).collections.map((x) => x.title), ['Psalm 23']);
  // The author's new name shows on the copy; once the original is gone, the copy remembers who made it.
  await q("update users set name = 'Ann Moss' where id = $1", [ann.id]);
  await q('update collections set changed_at = $2 where owner = $1 and local_id = $3', [cat.id, Date.now(), 'fc']);
  assert.equal((await call('POST', 'sync', { since: cp.now }, cat.token)).folders.find((f) => f.id === 'fc').by.name, 'Ann Moss');
  await q("update users set name = 'Ann Lee' where id = $1", [ann.id]);
  await q('delete from collections where owner = $1 and local_id = $2', [ann.id, 'fz']);
  await q('update collections set changed_at = $2 where owner = $1 and local_id = $3', [cat.id, Date.now(), 'fc']);
  assert.equal((await call('POST', 'sync', { since: cp.now }, cat.token)).folders.find((f) => f.id === 'fc').by.username, 'ann');

  // Bad input is refused.
  for (const bad of [
    { progress: { 99999999: [1, 0, 0] } },
    { progress: { [ps23(7)]: [1, 0, 0] } },   // Psalm 23 has 6 verses
    { progress: { [ps23(1)]: [-1, 0, 0] } },
    { days: ['yesterday'] },
    { folders: [{ id: 'x', name: '', pos: 0, sections: [] }] },
    { folders: [{ id: 'x', name: 'X', pos: 0, sections: [{ book: 'Psalms', chap: 23, from: 1, to: 1, tr: '<b>' }] }] },
  ]) assert.equal((await call('POST', 'sync', { since: 0, ...bad }, cat.token)).error, 'bad');
  assert.equal((await call('POST', 'sync', { since: 0 })).status, 401);
}

// unfriend, sign out, delete account
// Profile: join date, friend count, banner and photo.
{
  const me = await call('GET', 'me', null, ann.token);
  assert.equal(me.friends, 1);
  assert.equal(me.requests, 0);
  assert.equal(me.user.banner, 'dawn');
  assert.ok(!Number.isNaN(new Date(me.user.joined).getTime()));
  assert.equal(me.user.avatar, null);
  const photo = 'data:image/jpeg;base64,' + Buffer.from('not really a jpeg').toString('base64');
  const set = await call('PATCH', 'me', { banner: 'sea', avatar: photo }, ann.token);
  assert.equal(set.user.banner, 'sea');
  assert.equal(typeof set.user.avatar, 'number');
  assert.equal((await call('PATCH', 'me', { banner: 'plaid' }, ann.token)).error, 'banner');
  assert.equal((await call('PATCH', 'me', { avatar: 'data:text/html;base64,AAAA' }, ann.token)).error, 'avatar');
  assert.equal((await call('GET', 'avatar/' + ann.id, null, bob.token)).data, photo);
  const seen = await call('GET', 'people/' + ann.id, null, bob.token);
  assert.equal(seen.friends, 1);
  assert.equal(seen.user.banner, 'sea');
  assert.equal((await call('GET', 'friends', null, bob.token)).friends[0].banner, 'sea');
  assert.equal((await call('PATCH', 'me', { avatar: null }, ann.token)).user.avatar, null);
  assert.equal((await call('GET', 'avatar/' + ann.id, null, bob.token)).error, 'missing');
}
assert.equal((await call('DELETE', 'friends/' + ann.id, null, bob.token)).relation, 'none');
assert.equal((await call('POST', 'auth/signout', null, cat.token)).ok, true);
assert.equal((await call('GET', 'me', null, cat.token)).status, 401);
// A first sync with many collections stays within the hosted server's request limit.
{
  const many = Array.from({ length: 300 }, (_, i) => ({ id: 'm' + i, name: 'C' + i, pos: i, sections: [{ book: 'John', chap: 3, from: 16, to: 16 }] }));
  requests = 0;
  const r = await call('POST', 'sync', { since: 0, folders: many }, bob.token);
  assert.ok(r.folders.length >= 300);
  assert.ok(requests <= 12, 'a 300-collection sync took ' + requests + ' requests');
}
assert.equal((await call('DELETE', 'me', null, bob.token)).ok, true);
assert.equal((await call('GET', 'me', null, bob.token)).status, 401);
assert.equal((await call('GET', 'people/' + bob.id, null, ann.token)).status, 404);

console.log('social api: all checks passed');
