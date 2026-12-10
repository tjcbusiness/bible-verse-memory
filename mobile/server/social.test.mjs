// Runs the social API against an in-memory Postgres (PGlite): npm run test:server
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const { handle } = await import('./.social.bundle.mjs');
const db = new PGlite();
const q = async (text, params) => (await db.query(text, params)).rows;

const codes = {};
const log = console.log;
console.log = (...a) => { const m = /code for (\S+): (\d{6})/.exec(a.join(' ')); if (m) codes[m[1]] = m[2]; else log(...a); };

async function call(method, path, body, token) {
  const r = await handle(new Request('http://x/api/social/' + path, {
    method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }), q);
  return { status: r.status, ...(await r.json()) };
}
async function signIn(email, username, name) {
  assert.equal((await call('POST', 'auth/code', { email })).ok, true);
  const r = await call('POST', 'auth/verify', { email, code: codes[email.toLowerCase()] });
  assert.ok(r.token);
  const p = await call('PATCH', 'me', { name, username }, r.token);
  assert.equal(p.user.username, username);
  return { token: r.token, id: p.user.id };
}

// sign-in
await call('POST', 'auth/code', { email: 'eve@example.com' });
assert.equal((await call('POST', 'auth/code', { email: 'EVE@example.com ' })).error, 'wait');
assert.equal((await call('POST', 'auth/code', { email: 'nope' })).error, 'email');
assert.equal((await call('GET', 'me')).status, 401);
const ann = await signIn('Ann@Example.com', 'ann', 'Ann Lee');
const bob = await signIn('bob@example.com', 'bob_r', 'Bob Ray');
const cat = await signIn('cat@example.com', 'cat', 'Cat Moss');
assert.equal((await call('PATCH', 'me', { name: 'X', username: 'ann' }, bob.token)).error, 'taken');
assert.equal((await call('PATCH', 'me', { name: 'X', username: 'A!' }, bob.token)).error, 'username');

// wrong codes run out
await db.query("delete from login_codes");
await call('POST', 'auth/code', { email: 'dan@example.com' });
for (let i = 0; i < 4; i++) assert.equal((await call('POST', 'auth/verify', { email: 'dan@example.com', code: '000000' === codes['dan@example.com'] ? '111111' : '000000' })).error, 'code');
assert.equal((await call('POST', 'auth/verify', { email: 'dan@example.com', code: '000000' === codes['dan@example.com'] ? '111111' : '000000' })).error, 'expired');
assert.equal((await call('POST', 'auth/verify', { email: 'dan@example.com', code: codes['dan@example.com'] })).error, 'expired');

// people search and friends
const found = await call('GET', 'people?q=bo', null, ann.token);
assert.deepEqual(found.people.map((p) => [p.username, p.relation]), [['bob_r', 'none']]);
assert.equal((await call('POST', 'friends/' + bob.id, null, ann.token)).relation, 'sent');
assert.equal((await call('GET', 'people/' + ann.id, null, bob.token)).relation, 'received');
let bobs = await call('GET', 'friends', null, bob.token);
assert.deepEqual(bobs.incoming.map((p) => p.username), ['ann']);
assert.equal((await call('GET', 'me', null, bob.token)).requests, 1);
assert.equal((await call('POST', 'friends/' + ann.id, null, bob.token)).relation, 'friends');
bobs = await call('GET', 'friends', null, bob.token);
assert.deepEqual(bobs.friends.map((p) => p.username), ['ann']);
assert.equal(bobs.incoming.length, 0);

// collections: private ones stay private, public ones show to friends, and to everyone
// under Featured only when the owner is trusted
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
await q(`update users set trusted = true where username = 'ann'`);
assert.deepEqual((await call('GET', 'collections?scope=featured')).collections.map((x) => x.title), ['Mine']);
assert.equal((await call('GET', 'collections?scope=featured', null, cat.token)).collections.length, 1);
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
assert.equal((await call('DELETE', 'me', null, bob.token)).ok, true);
assert.equal((await call('GET', 'me', null, bob.token)).status, 401);
assert.equal((await call('GET', 'people/' + bob.id, null, ann.token)).status, 404);

log('social api: all checks passed');
