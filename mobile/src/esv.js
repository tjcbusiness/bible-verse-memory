import { BOOKS } from './books';

// ---------- references ----------
export const bookName = (v) => (v.book === 'Psalms' ? 'Psalm' : v.book);
export const isOneChapter = (v) => BOOKS.find((x) => x[0] === v.book)[1].length === 1;

export function refText(v) {
  return `${bookName(v)} ${v.chap}:${v.from}${v.to > v.from ? '-' + v.to : ''}`;
}

// The two lines shown on the now-playing screen: "Romans 8" over "38–39".
export function refLines(v, dash = '–') {
  return [
    isOneChapter(v) ? bookName(v) : `${bookName(v)} ${v.chap}`,
    v.to > v.from ? `${v.from}${dash}${v.to}` : String(v.from),
  ];
}

// ---------- verse text ----------
// Verse text is stored like "[38] For I am sure… [39] nor height…".
export const plain = (s) => s.replace(/\[\d+\]\s*/g, '');

// Split stored text into pieces: { num: '38' } or { text: 'For I am sure…' }.
export function parts(s) {
  const out = [];
  const re = /\[(\d+)\]\s*/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ num: m[1] });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const superscript = (n) => String(n).replace(/\d/g, (d) => SUP[d]);

export const verseCount = (folders) =>
  folders.reduce((s, f) => s + f.verses.reduce((a, v) => a + (v.to - v.from + 1), 0), 0);

// ---------- ESV recordings ----------
// Crossway's recordings live at audio.esv.org/hw/<start>-<end>.mp3, where each id is
// book (2 digits) + chapter (3) + verse (3), e.g. Romans 8:38 = 45008038.
// This address is undocumented; if it fails the app says audio is unavailable.
function verseId(v, n) {
  const b = BOOKS.findIndex((x) => x[0] === v.book) + 1;
  return String(b).padStart(2, '0') + String(v.chap).padStart(3, '0') + String(n).padStart(3, '0');
}
export const recordingUrl = (v) =>
  `https://audio.esv.org/hw/${verseId(v, v.from)}-${verseId(v, v.to)}.mp3`;
