// The Collections tab: ready-made collections anyone can add to their Verses.
// Only references live here. The verse text is fetched with the app's ESV key when they
// add a collection (ESV text can't be bundled in the app), so keep each collection well under
// the 500-verse ESV limit.
//
// To add a collection, add an entry:
//   id:       a short, unique, never-changing name (used to know it's already been added)
//   title:    shown on the card and used as the collection's name in Verses
//   about:    a short description, shown when the collection is opened
//   sections: each { book, chap, from, to } becomes one section to repeat
// Book names must match books.js exactly ('Psalms', '1 Peter', ...).

import { bookNumber, vid } from './progress';

const s = (book, chap, from, to = from) => ({ book, chap, from, to });

// The author shown on the ready-made collections. Tapping it opens this account's profile,
// so make an account with this username (it shows "Account not found" until then).
export const OFFICIAL = { name: 'Stored Up', username: 'storedup' };

// Who made a collection in My Verses: someone else's for a copy (kept with it, so it stays theirs),
// Stored Up for a copy of a ready-made one, or null for your own.
export const folderAuthor = (f) => (!f || !f.lib ? null : f.by || (f.lib.startsWith('u:') ? null : OFFICIAL));

export const LIBRARY = [
  {
    id: 'gods-word',
    title: "God's Word",
    about: 'Verses about Scripture itself, beginning with Psalm 119:11.',
    sections: [
      s('Psalms', 119, 11), s('Psalms', 119, 105), s('Joshua', 1, 8), s('Isaiah', 40, 8),
      s('2 Timothy', 3, 16, 17), s('Hebrews', 4, 12),
    ],
  },
  {
    id: 'gospel',
    title: 'The Gospel',
    about: 'The good news in six passages.',
    sections: [
      s('Romans', 3, 23), s('Romans', 6, 23), s('John', 3, 16), s('Ephesians', 2, 8, 9),
      s('Romans', 10, 9), s('2 Corinthians', 5, 17),
    ],
  },
  {
    id: 'psalm-23',
    title: 'Psalm 23',
    about: 'The Lord is my shepherd. The whole psalm in three parts.',
    sections: [s('Psalms', 23, 1, 3), s('Psalms', 23, 4), s('Psalms', 23, 5, 6)],
  },
  {
    id: 'peace',
    title: 'Peace in Anxiety',
    about: 'For worried days.',
    sections: [
      s('Philippians', 4, 6, 7), s('Isaiah', 26, 3), s('Matthew', 11, 28, 30), s('1 Peter', 5, 7), s('John', 14, 27),
    ],
  },
  {
    id: 'beatitudes',
    title: 'The Beatitudes',
    about: 'The opening of the Sermon on the Mount.',
    sections: [s('Matthew', 5, 3, 6), s('Matthew', 5, 7, 10), s('Matthew', 5, 11, 12)],
  },
];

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
