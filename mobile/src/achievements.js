// Achievements and the points they give. The numbers here follow achievements-and-points.xlsx
// (in this folder): change them there first, then here, so the two stay the same.
// Every point value must end in 0.
import { BOOKS } from './books';

export const VERSE_POINTS = 10;   // each verse memorized

// Every book.
const BOOK = { starter: 50, first10: 100, chapter: 200 };
const BOOK_MILESTONES = [50, 100, 250, 500, 1000];   // verses in the book: 10 points per verse
// The Finisher depends on the book's length: [most verses in the band, points]. The bands are
// only a way to set points; they are never shown in the app.
const FINISHER_BANDS = [[25, 250], [100, 1000], [250, 2500], [500, 5000], [1000, 10000], [1500, 15000], [2000, 20000], [Infinity, 30000]];
export const finisherPoints = (verses) => FINISHER_BANDS.find(([most]) => verses <= most)[1];

// The whole Bible.
const BIBLE_VERSES = BOOKS.reduce((a, b) => a + b[1].reduce((x, y) => x + y, 0), 0);
// Verses memorized in all: the same points as the book milestones (1 and 10 match the book's
// Starter and First 10), then 10 points per verse every 1,000 up to 30,000, then the whole Bible.
export const MEMORIZED_MILESTONES = [
  [1, BOOK.starter], [10, BOOK.first10],
  ...[50, 100, 250, 500].map((n) => [n, n * 10]),
  ...Array.from({ length: 30 }, (_, i) => [(i + 1) * 1000, (i + 1) * 10000]),
  [BIBLE_VERSES, 500000],
];
// Different verses heard: 1 point per verse, then the whole Bible.
export const HEARD_MILESTONES = [
  ...[10, 50, 100, 250, 500, 1000, 2500, 5000, 10000].map((n) => [n, n]),
  [BIBLE_VERSES, 50000],
];

const fmt = (n) => n.toLocaleString('en-US');
const nb = (s) => s.replace(/ /g, ' ');   // keep short names on one line
const versesWord = (n) => (n === 1 ? 'verse' : 'verses');

// Every achievement with how far along you are.
// Each: { id, name, short, kind, book, icon, points, cur, goal, earned, hint, done }, and for book
// achievements marks (1 for the first, 2 for the next...) or laurel (the Finisher).
// short is the name without the book, for lists that are already headed by the book.
// kind: 'memorized' | 'heard' | 'book'. book is the 0-based book index for book achievements.
export function achievementList(s) {
  const out = [];
  const add = (a, cur) => out.push({ ...a, cur: Math.min(cur, a.goal), earned: cur >= a.goal });

  MEMORIZED_MILESTONES.forEach(([n, points]) => {
    const whole = n === BIBLE_VERSES;
    add({
      id: whole ? 'v-bible' : 'v' + n, kind: 'memorized', points, goal: n,
      icon: whole ? 'trophy' : n === 1 ? 'seed' : 'scroll',
      name: whole ? 'Whole Bible Memorized' : n === 1 ? 'First Verse' : n === 10 ? nb('First 10') : nb(`${fmt(n)} Verses`),
      hint: whole ? 'Memorize every verse of the Bible' : n === 1 ? 'Memorize a verse' : `Memorize ${fmt(n)} verses`,
      done: whole ? 'Every verse of the Bible, stored up in your heart.'
        : n === 1 ? 'Your first verse is stored up in your heart.' : `You have memorized ${fmt(n)} verses.`,
    }, s.memVerses);
  });

  HEARD_MILESTONES.forEach(([n, points]) => {
    const whole = n === BIBLE_VERSES;
    add({
      id: whole ? 'h-bible' : 'h' + n, kind: 'heard', points, goal: n, icon: whole ? 'trophy' : 'headphones',
      name: whole ? 'Whole Bible Heard' : nb(`${fmt(n)} Heard`),
      hint: whole ? 'Hear every verse of the Bible' : `Hear ${fmt(n)} different verses`,
      done: whole ? 'You have heard every verse of the Bible.' : `You have heard ${fmt(n)} different verses.`,
    }, s.heardVerses);
  });

  BOOKS.forEach(([name], i) => {
    const bk = s.books[i], id = name.toLowerCase().replace(/ /g, '');
    const base = { kind: 'book', book: i };
    const first = out.length;
    add({ ...base, id: id + '-start', name: `${name} Starter`, short: 'Starter', icon: 'seed', points: BOOK.starter, goal: 1,
      hint: `Memorize a verse in ${name}`, done: `Your first verse from ${name}, memorized.` }, bk.mem);
    add({ ...base, id: id + '-10', name: `${name} ${nb('First 10')}`, short: nb('First 10'), icon: 'scroll', points: BOOK.first10, goal: 10,
      hint: `Memorize 10 verses in ${name}`, done: `Ten verses from ${name}, memorized.` }, bk.mem);
    add({ ...base, id: id + '-ch', name: `${name} ${nb('First Chapter')}`, short: 'First Chapter', icon: 'bookOpen', points: BOOK.chapter, goal: 1,
      hint: `Memorize every verse of a chapter in ${name}`, done: `A whole chapter of ${name}, memorized.` }, bk.memChapters);
    BOOK_MILESTONES.filter((n) => n <= bk.total).forEach((n) => add({ ...base, id: `${id}-${n}`, name: `${name} ${nb(`${fmt(n)} Verses`)}`, short: nb(`${fmt(n)} Verses`),
      icon: 'layers', points: n * 10, goal: n, hint: `Memorize ${fmt(n)} verses in ${name}`,
      done: `${fmt(n)} verses from ${name}, memorized.` }, bk.mem));
    add({ ...base, id: id + '-finish', name: `${name} Finisher`, short: 'Finisher', icon: 'trophy', points: finisherPoints(bk.total), goal: bk.total,
      hint: `Memorize all ${fmt(bk.total)} ${versesWord(bk.total)} of ${name}`, done: `Every verse of ${name}, memorized.` }, bk.mem);
    // Every achievement for a book shares its symbol: each one adds a mark on the rim, and the Finisher gets a laurel.
    out.slice(first).forEach((x, k, all) => { if (k === all.length - 1) x.laurel = true; else x.marks = k + 1; });
  });
  return out;
}

// Points from verses plus every achievement earned.
export function pointsFor(s, list = achievementList(s)) {
  return s.memVerses * VERSE_POINTS + list.reduce((a, x) => a + (x.earned ? x.points : 0), 0);
}

// The next overall memorizing milestone, e.g. { name: 'First 10', need: 3, cur: 7, goal: 10, from: 1 }.
export function nextMilestone(memVerses) {
  for (let i = 0; i < MEMORIZED_MILESTONES.length; i++) {
    const [goal] = MEMORIZED_MILESTONES[i];
    if (memVerses < goal) {
      const name = goal === BIBLE_VERSES ? 'Whole Bible Memorized' : goal === 1 ? 'First Verse' : goal === 10 ? 'First 10' : `${fmt(goal)} Verses`;
      return { name, goal, need: goal - memVerses, cur: memVerses, from: i ? MEMORIZED_MILESTONES[i - 1][0] : 0 };
    }
  }
  return null;
}

// Points for memorizing your very first verse (shown in the introduction): the verse, its
// book's Starter and the First Verse achievement.
export const FIRST_VERSE_POINTS = VERSE_POINTS + BOOK.starter + MEMORIZED_MILESTONES[0][1];
