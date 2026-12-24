// Turns what someone types ("rom 8", "1cor 13", "jn 3:16-18", "ps") into chapters to pick from.
import { BOOKS } from './books';

const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const NAMES = BOOKS.map(([name]) => squash(name));
const ALSO = { songofsongs: 'Song of Solomon', canticles: 'Song of Solomon', apocalypse: 'Revelation' };

// Short forms whose letters would find another book first, or none.
const SHORT = { jn: 'John', jhn: 'John', '1jn': '1 John', '2jn': '2 John', '3jn': '3 John', phm: 'Philemon', jdg: 'Judges', sos: 'Song of Solomon' };

// "Romans 8", "Psalm 23", or just "Jude" for a book with one chapter.
export function chapterName(b, chap) {
  const [name, verses] = BOOKS[b];
  return verses.length === 1 ? name : `${name === 'Psalms' ? 'Psalm' : name} ${chap}`;
}

// Do the letters appear in the name in order, starting with its first? ("jn" in "john")
function shortFor(q, name) {
  if (q[0] !== name[0]) return false;
  let i = 0;
  for (const ch of name) if (ch === q[i]) i++;
  return i === q.length;
}

// Book numbers matching a typed name, best first.
function findBooks(typed) {
  const q = squash(typed);
  if (!q) return [];
  if (SHORT[q]) return [BOOKS.findIndex((x) => x[0] === SHORT[q])];
  const all = NAMES.map((_, b) => b);
  const plain = (n) => n.replace(/^[123]/, '');
  const exact = all.filter((b) => NAMES[b] === q);
  const starts = all.filter((b) => NAMES[b] !== q && NAMES[b].startsWith(q));
  const numbered = all.filter((b) => /^[123]/.test(NAMES[b]) && plain(NAMES[b]).startsWith(q));   // "cor", "john"
  const also = Object.keys(ALSO).filter((k) => q.length > 2 && k.startsWith(q)).map((k) => BOOKS.findIndex((x) => x[0] === ALSO[k]));
  const found = [...new Set([...exact, ...starts, ...numbered, ...also])];
  if (found.length || q.length < 2) return found;
  const digit = (q.match(/^[123]/) || [''])[0], rest = plain(q);
  if (!rest) return [];
  return all.filter((b) => (NAMES[b].match(/^[123]/) || [''])[0] === digit && shortFor(rest, plain(NAMES[b])));
}

// { books: [...], chapters: [{ b, chap, from, to }] }. `chapters` is filled once a chapter number
// is typed (from and to only when verses are typed too); until then `books` is what matches.
export function findChapter(typed) {
  const t = typed.toLowerCase().trim().replace(/^(first|1st|i)\s+(?=[a-z])/, '1 ').replace(/^(second|2nd|ii)\s+(?=[a-z])/, '2 ')
    .replace(/^(third|3rd|iii)\s+(?=[a-z])/, '3 ');
  const m = t.match(/^([123]?\s*[a-z][a-z.\s]*?)\s*(?:(\d+)\s*(?:[:.\s]\s*(\d+)?\s*(?:[-–—]\s*(\d+)?)?)?)?$/);
  if (!m) return { books: /^[123]$/.test(t) ? findBooks(t) : [], chapters: [] };
  const books = findBooks(m[1]);
  if (!m[2]) return { books, chapters: [] };
  const chapters = [];
  for (const b of books) {
    const verses = BOOKS[b][1];
    let from = Number(m[3]) || 0, to = Number(m[4]) || from;
    let list;
    if (verses.length === 1) {
      // "Jude 5" means verse 5; "Jude 1:5" works too.
      if (!m[3] && !m[4] && m[2] !== '1') { from = Number(m[2]); to = from; }
      list = [1];
    } else {
      const typedAll = m[3] || /[:.]/.test(t.slice(m[1].length));
      list = verses.map((_, k) => k + 1).filter((n) => (typedAll ? String(n) === m[2] : String(n).startsWith(m[2])));
    }
    for (const chap of list) {
      const max = verses[chap - 1];
      const ok = from >= 1 && from <= max;
      chapters.push({ b, chap, ...(ok ? { from, to: Math.min(Math.max(to, from), max) } : {}) });
    }
  }
  // The very chapter typed comes before longer numbers that start the same way (1 before 10).
  const same = (x) => (String(x.chap) === m[2] || BOOKS[x.b][1].length === 1 ? 0 : 1);
  return { books, chapters: chapters.map((x, i) => [same(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]).slice(0, 8) };
}
