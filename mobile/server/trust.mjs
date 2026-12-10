// Marks someone as a trusted member, so their public collections show under Featured for
// everyone. Uses DATABASE_URL from .env.local (or DATABASE_URL=memory for `npm run devdb`).
//   npm run trust -- ann         trust @ann
//   npm run trust -- ann off     stop trusting @ann
//   npm run trust                list trusted members
import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) { console.error('Set DATABASE_URL in .env.local first.'); process.exit(1); }

let q;
if (url === 'memory') {
  const at = `http://127.0.0.1:${process.env.DEVDB_PORT || 8790}/query`;
  q = async (text, params) => {
    const r = await fetch(at, { method: 'POST', body: JSON.stringify({ text, params }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j.rows;
  };
} else {
  const sql = neon(url);
  q = (text, params) => sql.query(text, params);
}

const [name, off] = process.argv.slice(2);
// The app adds this column when it first runs; adding it here too means this works either way.
await q('alter table users add column if not exists trusted boolean not null default false', []);
if (name) {
  const username = name.replace(/^@/, '').toLowerCase();
  const rows = await q('update users set trusted = $1 where username = $2 returning username', [off !== 'off', username]);
  if (!rows.length) { console.error(`No account is called @${username}.`); process.exit(1); }
  console.log(off === 'off' ? `@${username} is no longer trusted.` : `@${username} is now trusted.`);
}
const list = await q('select username, name from users where trusted order by username', []);
console.log(list.length ? 'Trusted: ' + list.map((u) => `@${u.username} (${u.name})`).join(', ') : 'No one is trusted yet.');
