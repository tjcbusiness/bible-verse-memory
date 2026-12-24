// Verse text for any translation comes from the app's own small server
// (app/api/passage+api.js), which holds the API keys, so no key is ever in the app.
// Errors come back as 'key', 'nokey', 'busy', 'empty' or 'http' (couldn't connect).
export async function fetchPassage(v, tr) {
  const j = await ask(v, tr);
  if (!j.text) throw new Error('http');
  return j.text;
}

// The same passage laid out with its headings: a list of { h }, { t } and { p } blocks
// (see app/api/passage+api.js).
export async function fetchBlocks(v, tr) {
  const j = await ask(v, tr, { headings: '1' });
  if (!Array.isArray(j.blocks)) throw new Error('http');
  return j.blocks;
}

// What to tell someone when one of those errors comes back.
export const passageError = (e) => (e.message === 'key' ? 'The ESV service did not accept the app\'s key. Please try again later.'
  : e.message === 'nokey' ? 'Adding verses is not set up in this copy of the app yet.'
    : e.message === 'busy' ? 'The ESV service is busy right now. Please try again in a few minutes.'
      : e.message === 'empty' ? 'No text came back for this passage.'
        : 'Could not reach the ESV service. Check your internet connection and try again.');

async function ask(v, tr, extra) {
  const q = `${v.book} ${v.chap}:${v.from}${v.to > v.from ? '-' + v.to : ''}`;
  // Give up after 15 seconds, so a stalled connection shows an error instead of waiting forever.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let r, j;
  try {
    r = await fetch('/api/passage?' + new URLSearchParams({ tr, q, ...extra }).toString(), { signal: ctrl.signal });
    j = await r.json();
  } catch {
    throw new Error('http');
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) throw new Error(['key', 'nokey', 'busy', 'empty'].includes(j.error) ? j.error : 'http');
  return j;
}
