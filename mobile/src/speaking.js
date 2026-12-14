// Saying a verse from memory: the phone's speech recognition turns what was said into words,
// and those are matched in order against the verse's words (see typing.js for how a verse is
// split). Recognition isn't perfect, so a word counts when it sounds the same or is spelled
// almost the same, and words said that aren't in the verse ("um", a repeat) are passed over.
// A word left out, or said wrong, counts as missed, but a verse said aloud passes with a few
// misses (SAY_PASS); typing a verse has to be exact.

import { score } from './typing';

// The share of words that must be right for a verse said aloud to count as memorized.
export const SAY_PASS = 0.9;

// How an attempt went, like typing's score but passing at SAY_PASS.
export function scoreSaid(words, results) {
  const r = score(words, results);
  return { ...r, pass: r.frac >= SAY_PASS - 1e-9 };
}

// The same sound, written differently.
const SOUNDS = [
  'to too two', 'there their theyre', 'your youre', 'no know', 'knew new', 'hear here', 'right write rite',
  'one won', 'sun son', 'whole hole', 'heal heel', 'pray prey', 'peace piece', 'threw through', 'by buy bye',
  'for four fore', 'be bee', 'see sea', 'eye i aye', 'made maid', 'rain reign rein', 'seen scene', 'sole soul',
  'meet meat', 'where wear', 'weak week', 'wood would', 'road rode rowed', 'praise prays preys', 'raise rays',
  'o oh owe', 'thee the', 'way weigh', 'wait weight', 'die dye', 'sow so sew', 'mourning morning',
  'heart hart hard', 'altar alter', 'holy wholly', 'sin sinned', 'christ crist', 'amen ahmen', 'lo low',
  'mighty might', 'unto into onto', 'shall shell', 'thy thine', 'ye yee', 'hath has', 'doth does', 'saith says', 'lead led', 'not knot', 'night knight', 'nay neigh', 'flee flea', 'tide tied',
].reduce((m, line) => { const ws = line.split(' '); ws.forEach((w) => { m[w] = ws; }); return m; }, {});

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

// Lower case, with apostrophes and hyphens taken out ("LORD’s" → "lords", "burnt-offering" →
// "burntoffering"), and small numbers written as words.
export function norm(word) {
  const w = word.toLowerCase().replace(/['’-]/g, '');
  return /^\d+$/.test(w) && +w < NUMBERS.length ? NUMBERS[+w] : w;
}

// The words in what was heard.
export const heardWords = (text) => (text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).map(norm).filter(Boolean);

function near(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let k = 1; k <= b.length; k++) row[k] = Math.min(prev[k] + 1, row[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    if (Math.min(...row) > most) return false;
    prev = row;
  }
  return prev[b.length] <= most;
}

// Whether a heard word counts as the verse's word (both already through norm).
export function same(want, got) {
  if (want === got) return true;
  if (SOUNDS[want] && SOUNDS[want].includes(got)) return true;
  if (want.length >= 8) return near(want, got, 2);
  // Mid-length words may be two letters off if they start the same ("heart" heard as "hearth").
  if (want.length >= 5 && want[0] === got[0]) return near(want, got, 2);
  if (want.length >= 4) return near(want, got, 1);
  return false;
}

// Small words recognition often drops; leaving one out isn't counted against them.
const SMALL = new Set(['a', 'an', 'the', 'and', 'of', 'to', 'in', 'is', 'it', 'that', 'for', 'on', 'be', 'as', 'at', 'by', 'or', 'so']);

// How far ahead a heard word may be matched when words were left out.
const AHEAD = 3;

// Matches what was heard against the verse's words (wordsOf(tokens) from typing.js; numbers
// written as digits fill in by themselves and are never matched). Returns
//   results: word i -> 'right' | 'missed', for the words reached so far
//   next:    the index in words of the next word to say (words.length when all are done)
// A word heard further ahead only counts, and the words before it as missed, once the word
// after it is heard too, so one stray "the" can't skip half a verse; when done is true (they
// finished), the last word heard is enough, and every word not reached is missed.
export function match(words, heard, done = false) {
  const said = words.filter((w) => !w.auto);
  const keys = said.map((w) => norm(w.word));
  const results = {};
  let at = 0;   // the next word to say, in said
  for (let j = 0; j < heard.length && at < said.length; j++) {
    const h = heard[j];
    if (same(keys[at], h)) { results[said[at++].i] = 'right'; continue; }
    // A small word dropped: the word after it was heard.
    if (SMALL.has(keys[at]) && at + 1 < said.length && same(keys[at + 1], h)) {
      results[said[at++].i] = 'right'; results[said[at++].i] = 'right'; continue;
    }
    // A word heard as two ("burnt offering") or two words heard as one.
    if (j + 1 < heard.length && same(keys[at], h + heard[j + 1])) { results[said[at++].i] = 'right'; j++; continue; }
    if (at + 1 < said.length && same(keys[at] + keys[at + 1], h)) {
      results[said[at++].i] = 'right'; results[said[at++].i] = 'right'; continue;
    }
    for (let k = 1; k <= AHEAD && at + k < said.length; k++) {
      if (!same(keys[at + k], h)) continue;
      const last = j + 1 >= heard.length;
      const sure = last ? done : at + k + 1 >= said.length || same(keys[at + k + 1], heard[j + 1]);
      if (!sure) continue;
      for (; k > 0; k--) results[said[at++].i] = 'missed';
      results[said[at++].i] = 'right';
      break;
    }
  }
  if (done) for (; at < said.length; at++) results[said[at].i] = 'missed';
  const next = at < said.length ? words.indexOf(said[at]) : words.length;
  return { results, next };
}

// Words to help the recognizer with: names and long words from the verse.
export function hints(words) {
  const out = new Set();
  for (const w of words) {
    if (w.auto) continue;
    const plain = w.word.replace(/['’]s$/, '');
    if (plain.length >= 7 || (/^[A-Z][a-z]/.test(plain) && w.i > 0)) out.add(plain);
  }
  return [...out].slice(0, 40);
}
