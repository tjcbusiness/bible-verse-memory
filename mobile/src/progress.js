// Per-verse progress, saved on the phone.
// progress = { [verseId]: [timesHeard, memorizedAt, lastHeardAt] }  (times are 0 until they happen;
// lastHeardAt was added later, so older entries may not have it)
// verseId = book (1-66) * 1,000,000 + chapter * 1,000 + verse, e.g. Romans 8:38 = 45008038.
import { BOOKS } from './books';
import { achievementList, pointsFor } from './achievements';

export { nextMilestone } from './achievements';

export const vid = (b, c, v) => b * 1000000 + c * 1000 + v;
export const bookNumber = (name) => BOOKS.findIndex((x) => x[0] === name) + 1;
export const TOTAL_VERSES = BOOKS.reduce((a, b) => a + b[1].reduce((x, y) => x + y, 0), 0);
export const TOTAL_CHAPTERS = BOOKS.reduce((a, b) => a + b[1].length, 0);

export function idsOf(v) {
  const b = bookNumber(v.book), out = [];
  for (let n = v.from; n <= v.to; n++) out.push(vid(b, v.chap, n));
  return out;
}

export const heard = (progress, id) => (progress[id] ? progress[id][0] : 0);
export const memorized = (progress, id) => !!(progress[id] && progress[id][1]);
export const sectionMemorized = (progress, v) => idsOf(v).every((id) => memorized(progress, id));

// Each returns a new progress object.
// One more listen for the verses of section v that were heard (verse numbers in nums), or for
// all of them when nums is left out.
export function addListen(progress, v, nums) {
  const next = { ...progress };
  const now = Date.now();
  const ids = nums ? nums.map((n) => vid(bookNumber(v.book), v.chap, n)) : idsOf(v);
  for (const id of ids) { const p = next[id] || [0, 0, 0]; next[id] = [p[0] + 1, p[1], now]; }
  return next;
}
export function setMemorized(progress, ids, on) {
  const next = { ...progress }, now = Date.now();
  for (const id of ids) { const p = next[id] || [0, 0, 0]; next[id] = [p[0], on ? p[1] || now : 0, p[2] || 0]; }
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
    bk.memChapters = 0;
    for (const ch of bk.chapters) if (ch.mem === ch.total) { memChapters++; bk.memChapters++; }
    if (bk.mem === bk.total) memBooks++;
  }
  const s = { books, memVerses, heardVerses, listens, memChapters, memBooks };
  // Points: 10 per verse memorized plus every achievement earned (see achievements.js).
  s.achievements = achievementList(s);
  s.points = pointsFor(s, s.achievements);
  return s;
}

export function pct(n, total) {
  const p = (100 * n) / total;
  if (p === 0) return '0%';
  if (p < 0.01) return '<0.01%';
  return (p < 10 ? p.toFixed(2) : p.toFixed(1)) + '%';
}


// ---------- Days, streaks, goals ----------
// A "practice day" is any day you heard or memorized a verse. Days are stored as local
// 'YYYY-MM-DD' keys in `days` (saved separately), and also read back from the verse timestamps,
// so progress made before days were saved still counts.
export const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const midnight = (d, plus = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus);
// The week starts on Monday.
export const weekStart = (now = new Date()) => midnight(now, -((now.getDay() + 6) % 7));

export function practiceDays(progress, days = []) {
  const set = new Set(days);
  for (const key in progress) {
    const [, m, last] = progress[key];
    if (m) set.add(dayKey(m));
    if (last) set.add(dayKey(last));
  }
  return set;
}
export const withToday = (days, now = Date.now()) => {
  const k = dayKey(now);
  return days.includes(k) ? days : [...days, k].slice(-800);
};

// Current streak counts back from today; if you haven't practiced yet today, yesterday's
// streak is still alive (no one loses a streak at breakfast).
export function streaks(set, now = new Date()) {
  let cur = 0;
  let d = midnight(now);
  if (!set.has(dayKey(d))) d = midnight(now, -1);
  while (set.has(dayKey(d))) { cur++; d = midnight(d, -1); }
  const sorted = [...set].sort();
  let best = 0, run = 0, prev = null;
  for (const k of sorted) {
    const [y, mo, da] = k.split('-').map(Number);
    const t = new Date(y, mo - 1, da);
    run = prev && midnight(prev, 1).getTime() === t.getTime() ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  return { current: cur, best: Math.max(best, cur), today: set.has(dayKey(now)) };
}

// Mon..Sun of this week: 'done' | 'today' | 'missed' | 'future' ('today' means not yet practiced).
export function weekDays(set, now = new Date()) {
  const start = weekStart(now), todayK = dayKey(now);
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, i) => {
    const d = midnight(start, i), k = dayKey(d);
    const done = set.has(k), isToday = k === todayK;
    const state = done ? 'done' : isToday ? 'today' : d > now ? 'future' : 'missed';
    return { letter, key: k, state, isToday, name: d.toLocaleDateString('en-US', { weekday: 'long' }) };
  });
}

export const DAILY_GOAL = 3;
// Different verses you heard or memorized today.
export function today(progress, now = new Date()) {
  const start = midnight(now).getTime();
  let n = 0;
  for (const key in progress) {
    const [, m, last] = progress[key];
    if ((last && last >= start) || (m && m >= start)) n++;
  }
  return n;
}

// This week (from Monday): how many different verses were heard, and how many were memorized.
export function thisWeek(progress, now = new Date()) {
  const start = weekStart(now).getTime();
  let heardCount = 0, memCount = 0;
  for (const key in progress) {
    const [, m, last] = progress[key];
    if (last && last >= start) heardCount++;
    if (m && m >= start) memCount++;
  }
  return { heard: heardCount, mem: memCount };
}

// ---------- Levels ----------
// Points are the experience. Set so that listening to the whole Bible, with no memorizing,
// reaches Follower; memorizing gets there much sooner. (Same as the Levels tab of
// achievements-and-points.xlsx.)
export const LEVELS = [
  [0, 'Wanderer'], [50, 'Hearer'], [250, 'Listener'], [1000, 'Learner'], [2500, 'Studier'],
  [5000, 'Meditator'], [15000, 'Pursuer'], [50000, 'Follower'],
];
export function levelOf(points) {
  let i = 0;
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1][0]) i++;
  const [from, name] = LEVELS[i], next = LEVELS[i + 1];
  return {
    n: i + 1, name, from,
    next: next ? { n: i + 2, name: next[1], at: next[0], need: next[0] - points } : null,
    frac: next ? (points - from) / (next[0] - from) : 1,
  };
}
