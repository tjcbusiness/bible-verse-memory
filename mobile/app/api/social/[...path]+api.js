// Accounts, profiles, friends and shared collections: see server/social.js.
// DATABASE_URL is the Neon connection string. While developing, DATABASE_URL=memory sends
// queries to the throwaway database from `npm run devdb` (server/devdb.mjs) instead.
import { neon } from '@neondatabase/serverless';

import { handle } from '../../../server/social';

let q = null;
function query() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!q && url === 'memory' && process.env.NODE_ENV !== 'production') {
    const at = `http://127.0.0.1:${process.env.DEVDB_PORT || 8790}/query`;
    q = async (text, params) => {
      const r = await fetch(at, { method: 'POST', body: JSON.stringify({ text, params }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      return j.rows;
    };
  }
  if (!q) {
    const sql = neon(url);
    q = (text, params) => sql.query(text, params);
    // Several statements in one request (EAS Hosting limits how many requests a visit makes).
    q.batch = (list) => sql.transaction(list.map(([text, params]) => sql.query(text, params)));
  }
  return q;
}
const run = (request) => handle(request, query());

export const GET = run;
export const POST = run;
export const PUT = run;
export const PATCH = run;
export const DELETE = run;
