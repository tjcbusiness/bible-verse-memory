// A throwaway Postgres for development: npm run devdb, then start the app with
// DATABASE_URL=memory. The social API sends each query here instead of to Neon.
// Nothing is kept when this stops. Listens on 127.0.0.1 only.
import { createServer } from 'node:http';
import { PGlite } from '@electric-sql/pglite';

const PORT = Number(process.env.DEVDB_PORT || 8790);
const db = new PGlite();

createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/query') { res.writeHead(404).end(); return; }
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', async () => {
    try {
      const { text, params } = JSON.parse(body);
      const { rows } = await db.query(text, params || []);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ rows }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(e.message || e) }));
    }
  });
}).listen(PORT, '127.0.0.1', () => console.log(`dev database on http://127.0.0.1:${PORT}`));
