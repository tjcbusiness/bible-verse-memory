// Verse text for any translation comes from the app's own small server
// (app/api/passage+api.js), which holds the API keys, so no key is ever in the app.
// Errors come back as 'key', 'nokey', 'busy', 'empty' or 'http' (couldn't connect).
export async function fetchPassage(v, tr) {
  const q = `${v.book} ${v.chap}:${v.from}${v.to > v.from ? '-' + v.to : ''}`;
  // Give up after 15 seconds, so a stalled connection shows an error instead of waiting forever.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let r, j;
  try {
    r = await fetch('/api/passage?' + new URLSearchParams({ tr, q }).toString(), { signal: ctrl.signal });
    j = await r.json();
  } catch {
    throw new Error('http');
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok || !j.text) throw new Error(['key', 'nokey', 'busy', 'empty'].includes(j.error) ? j.error : 'http');
  return j.text;
}
