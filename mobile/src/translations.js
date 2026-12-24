// Every translation the app can show and play.
// To add one: add an entry here, and a matching entry in SOURCES in app/api/passage+api.js
// (the server, which holds the API keys).
// Nothing else in the app is tied to a particular translation, and what you've
// memorized or heard is tracked per verse, so it counts in every translation.
import { recordingUrl } from './esv';
import { fetchBlocks, fetchPassage } from './passages';

export const TRANSLATIONS = {
  ESV: {
    id: 'ESV',
    name: 'English Standard Version',
    fetchText: (v) => fetchPassage(v, 'ESV'),   // "[38] For I am sure…" with verse numbers in brackets
    fetchBlocks: (v) => fetchBlocks(v, 'ESV'),        // the same verses laid out with headings (see passages.js)
    audioUrl: (v) => recordingUrl(v),                 // a recording of exactly these verses
  },
};

export const DEFAULT_TRANSLATION = 'ESV';
export const translationList = Object.values(TRANSLATIONS);
// Saved verses carry a `tr` tag; anything saved before tags existed is ESV.
export const translationOf = (v) => TRANSLATIONS[v && v.tr] || TRANSLATIONS[DEFAULT_TRANSLATION];
