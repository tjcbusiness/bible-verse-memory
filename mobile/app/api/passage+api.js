// The key server. The app asks for a passage in a translation, e.g.
// /api/passage?tr=ESV&q=Psalm 119:11-12, and this adds that translation's API key and
// fetches the text. Keys never reach the phone: they are environment variables on the
// server (EAS Hosting in production, mobile/.env.local while developing).
//
// Only plain references are accepted and each source's options are fixed here, so the
// keys can't be used for anything else.
//
// To add a translation: add an entry to SOURCES (where its key is and how to fetch it), and a matching entry in src/translations.js. Each source returns the text with verse
// numbers in brackets, like "[38] For I am sure…".

const REF = /^(?:[1-3] )?[A-Za-z]+(?: [A-Za-z]+){0,3} \d{1,3}:\d{1,3}(?:-\d{1,3})?$/;

// Thrown by a source to send one of the app's error codes back.
class SourceError extends Error {}

const ESV_OPTIONS = {
  'include-passage-references': 'false', 'include-verse-numbers': 'true', 'include-first-verse-numbers': 'true',
  'include-footnotes': 'false', 'include-footnote-body': 'false', 'include-headings': 'false',
  'include-short-copyright': 'false', 'include-selahs': 'true', 'indent-paragraphs': '0', 'indent-poetry': 'false',
  'indent-declares': '0', 'indent-psalm-doxology': '0', 'line-length': '0',
};

const SOURCES = {
  ESV: {
    key: () => process.env.ESV_API_KEY,
    async fetchText(q, key) {
      // ESV_API_BASE exists only so tests can point at a stand-in; normally it is unset.
      const base = process.env.ESV_API_BASE || 'https://api.esv.org';
      const r = await fetch(`${base}/v3/passage/text/?` + new URLSearchParams({ q, ...ESV_OPTIONS }).toString(), {
        headers: { Authorization: 'Token ' + key },
        signal: AbortSignal.timeout(12000),
      });
      if (r.status === 401 || r.status === 403) throw new SourceError('key');
      if (r.status === 429) throw new SourceError('busy');
      if (!r.ok) throw new SourceError('http');
      const j = await r.json().catch(() => ({}));
      return (j.passages || []).join(' ');
    },
  },
};

// Psalm titles ("A Psalm of David.") and Psalm 119's section letters ("Aleph") come back
// as paragraphs of their own, with no verse number. People don't memorize them, so they're
// dropped. Only those two shapes are removed, so verse text is never touched; "Selah" stays.
const HEBREW_LETTERS = new Set(['Aleph', 'Beth', 'Gimel', 'Daleth', 'He', 'Waw', 'Zayin', 'Heth', 'Teth', 'Yodh', 'Kaph',
  'Lamedh', 'Mem', 'Nun', 'Samekh', 'Ayin', 'Pe', 'Tsadhe', 'Qoph', 'Resh', 'Sin and Shin', 'Taw']);
function withoutPsalmTitles(q, text) {
  if (!/^Psalms? /.test(q)) return text;
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.filter((b, k) => {
    if (/\[\d+\]/.test(b)) return true;
    if (k === 0 && blocks.length > 1 && /^\[1\]/.test(blocks[1])) return false;   // the title, before verse 1
    return !HEBREW_LETTERS.has(b);
  }).join('\n\n');
}

const STATUS = { bad: 400, nokey: 503, key: 502, busy: 503, http: 502, empty: 404 };
const fail = (error) => Response.json({ error }, { status: STATUS[error], headers: { 'Cache-Control': 'no-store' } });

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const source = SOURCES[params.get('tr') || 'ESV'];
  const q = (params.get('q') || '').trim();
  if (!source || q.length > 40 || !REF.test(q)) return fail('bad');
  const key = source.key();
  if (!key) return fail('nokey');
  let text;
  try {
    text = withoutPsalmTitles(q, await source.fetchText(q, key)).replace(/\s+/g, ' ').trim();
  } catch (e) {
    return fail(e instanceof SourceError ? e.message : 'http');
  }
  if (!text) return fail('empty');
  return Response.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
}
