// Helpers for collections from the Collections tab. Featured collections are the public ones
// trusted members chose to feature (set who is trusted with npm run trust).

import { bookNumber, vid } from './progress';

// Who made a collection in My Verses: someone else's for a copy (kept with it, so it stays theirs),
// or null for your own. Copies of the old built-in collections have no author.
export const folderAuthor = (f) => (!f || !f.lib ? null : f.by || null);

// The verses of a collection's sections, each once: sections can overlap (John 3:16 and
// John 3:16-18), and a verse in two of them is still one verse.
export function verseIds(sections) {
  const out = new Set();
  for (const x of sections) {
    const b = bookNumber(x.book);
    if (b < 1) continue;
    for (let n = x.from; n <= x.to; n++) out.add(vid(b, x.chap, n));
  }
  return [...out];
}

// How many of a collection's verses are memorized and how many have been heard.
export function libraryProgress(item, progress) {
  let mem = 0, heard = 0;
  for (const id of verseIds(item.sections)) {
    const p = progress[id];
    if (p && p[1]) mem++;
    if (p && p[0]) heard++;
  }
  return { mem, heard };
}

export const verseTotal = (item) => verseIds(item.sections).length;
