// Typing a verse from memory: one letter per word. The person types the first letter of
// each word and the word appears when the letter is right. Nothing is shown ahead of time,
// so the verse has to come from memory, not from a word bank.

// A verse passes, and is marked memorized, only when every word is right. A word is right
// when its letter is typed within MAX_TRIES tries: one wrong letter per word is allowed.
export const PASS = 1;
// After this many wrong letters on one word, the word is shown and counts as missed.
export const MAX_TRIES = 2;

// Words are runs of letters and digits, with apostrophes or hyphens inside them
// ("LORD’s", "burnt-offering"). Everything else (spaces, punctuation, dashes, quotes)
// is shown as it is and never typed.
const WORD = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

// Splits stored verse text ("[11] I have stored up…") into pieces:
//   { num: '11' }                           a verse number, shown small, never typed
//   { gap: ', ' }                           punctuation and spaces, always shown
//   { word: 'heart', key: 'h', i: 7 }       a word to type; i counts the typed words
//   { word: '119', auto: true, i: 8 }       a number, filled in by itself (there are no digit keys)
export function tokenize(text) {
  const out = [];
  let i = 0;
  const re = /\[(\d+)\]\s*/g;
  const pieces = [];
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) pieces.push({ text: text.slice(last, m.index) });
    pieces.push({ num: m[1] });
    last = re.lastIndex;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });

  for (const p of pieces) {
    if (p.num) { out.push(p); continue; }
    const s = p.text;
    let at = 0;
    for (const w of s.matchAll(WORD)) {
      if (w.index > at) out.push({ gap: s.slice(at, w.index) });
      const word = w[0];
      const first = word[0].toLowerCase();
      out.push(/[0-9]/.test(first) ? { word, auto: true, i: i++ } : { word, key: first, i: i++ });
      at = w.index + word.length;
    }
    if (at < s.length) out.push({ gap: s.slice(at) });
  }
  return out;
}

// The words in order, for stepping through.
export const wordsOf = (tokens) => tokens.filter((t) => t.word);

// Moves past any words that fill in by themselves, starting at idx.
export function skipAuto(words, idx) {
  while (idx < words.length && words[idx].auto) idx++;
  return idx;
}

// How a finished attempt went. Numbers that filled in by themselves don't count.
export function score(words, results) {
  const typed = words.filter((w) => !w.auto);
  const right = typed.filter((w) => results[w.i] === 'right').length;
  const total = typed.length;
  const frac = total ? right / total : 1;
  return { right, total, frac, pass: frac >= PASS };
}

// The words as they're shown once typed, with punctuation attached: what comes after a word
// up to the next space goes with it ("heart," "word—"), and what comes before a word after a
// space goes with that word ("“The"). A verse number goes in front of the first word of its
// verse. joined is true when nothing but punctuation separates the word from the one before.
export function shownWords(tokens) {
  const out = [];
  let lead = '', num = null, joined = false;
  for (const t of tokens) {
    if (t.num) { num = t.num; continue; }
    if (t.gap !== undefined) {
      const k = Math.max(t.gap.lastIndexOf(' '), t.gap.lastIndexOf('\n'));
      if (k < 0) {
        if (out.length && !lead) { out[out.length - 1].trail += t.gap; joined = true; } else lead += t.gap;
      } else {
        if (out.length) out[out.length - 1].trail += t.gap.slice(0, k).trim();
        lead += t.gap.slice(k + 1);
        joined = false;
      }
      continue;
    }
    out.push({ i: t.i, lead, word: t.word, trail: '', num, joined });
    lead = ''; num = null; joined = false;
  }
  return out;
}
