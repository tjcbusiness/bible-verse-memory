// Per-verse progress, saved on the phone.
// progress = { [verseId]: [timesHeard, memorizedAt] }  (memorizedAt is 0 until memorized)
// verseId = book (1-66) * 1,000,000 + chapter * 1,000 + verse, e.g. Romans 8:38 = 45008038.
import { BOOKS } from './books';

export const vid = (b, c, v) => b * 1000000 + c * 1000 + v;
export const bookNumber = (name) => BOOKS.findIndex((x) => x[0] === name) + 1;
export const TOTAL_VERSES = BOOKS.reduce((a, b) => a + b[1].reduce((x, y) => x + y, 0), 0);
export const TOTAL_CHAPTERS = BOOKS.reduce((a, b) => a + b[1].length, 0);

// Points: change these to change the scoring.
export const POINTS = { verse: 10, chapter: 100, book: 1000 };

export function idsOf(v) {
  const b = bookNumber(v.book), out = [];
  for (let n = v.from; n <= v.to; n++) out.push(vid(b, v.chap, n));
  return out;
}

export const heard = (progress, id) => (progress[id] ? progress[id][0] : 0);
export const memorized = (progress, id) => !!(progress[id] && progress[id][1]);
export const sectionMemorized = (progress, v) => idsOf(v).every((id) => memorized(progress, id));

// Each returns a new progress object.
export function addListen(progress, v) {
  const next = { ...progress };
  for (const id of idsOf(v)) { const p = next[id] || [0, 0]; next[id] = [p[0] + 1, p[1]]; }
  return next;
}
export function setMemorized(progress, ids, on) {
  const next = { ...progress }, now = Date.now();
  for (const id of ids) { const p = next[id] || [0, 0]; next[id] = [p[0], on ? p[1] || now : 0]; }
  return next;
}

export function refOf(id) {
  const b = Math.floor(id / 1000000), c = Math.floor(id / 1000) % 1000, v = id % 1000;
  const name = BOOKS[b - 1][0] === 'Psalms' ? 'Psalm' : BOOKS[b - 1][0];
  return `${name} ${c}:${v}`;
}

export function summarize(progress) {
  // books[b] = { total, mem, heard, chapters: [{ total, mem, heard }] }
  const books = BOOKS.map(([, chs]) => ({
    total: chs.reduce((a, n) => a + n, 0), mem: 0, heard: 0,
    chapters: chs.map((n) => ({ total: n, mem: 0, heard: 0 })),
  }));
  let memVerses = 0, heardVerses = 0, listens = 0;
  for (const key in progress) {
    const id = +key, [h, m] = progress[key];
    const bk = books[Math.floor(id / 1000000) - 1];
    const ch = bk && bk.chapters[(Math.floor(id / 1000) % 1000) - 1];
    if (!ch) continue;
    if (h) { heardVerses++; listens += h; bk.heard++; ch.heard++; }
    if (m) { memVerses++; bk.mem++; ch.mem++; }
  }
  let memChapters = 0, memBooks = 0;
  for (const bk of books) {
    for (const ch of bk.chapters) if (ch.mem === ch.total) memChapters++;
    if (bk.mem === bk.total) memBooks++;
  }
  const points = memVerses * POINTS.verse + memChapters * POINTS.chapter + memBooks * POINTS.book;
  return { books, memVerses, heardVerses, listens, memChapters, memBooks, points };
}

export function pct(n, total) {
  const p = (100 * n) / total;
  if (p === 0) return '0%';
  if (p < 0.01) return '<0.01%';
  return (p < 10 ? p.toFixed(2) : p.toFixed(1)) + '%';
}
