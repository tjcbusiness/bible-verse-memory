// Helpers for collections from the Collections tab. Featured collections are the public ones
// trusted members chose to feature (set who is trusted with npm run trust).

import { bookNumber, vid } from './progress';

// Who made a collection in My Verses: someone else's for a copy (kept with it, so it stays theirs),
// or null for your own. Copies of the old built-in collections have no author.
export const folderAuthor = (f) => (!f || !f.lib ? null : f.by || null);

// How many of a collection's verses are memorized and how many have been heard.
export function libraryProgress(item, progress) {
  let mem = 0, heard = 0;
  for (const x of item.sections) {
    const b = bookNumber(x.book);
    for (let n = x.from; n <= x.to; n++) {
      const p = progress[vid(b, x.chap, n)];
      if (p && p[1]) mem++;
      if (p && p[0]) heard++;
    }
  }
  return { mem, heard };
}

export const verseTotal = (item) => item.sections.reduce((a, x) => a + x.to - x.from + 1, 0);
