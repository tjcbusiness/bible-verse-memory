// Every translation the app can show and play.
// To add one: add an entry here with how to get its text and its narration.
// Nothing else in the app is tied to a particular translation, and what you've
// memorized or heard is tracked per verse, so it counts in every translation.
import { fetchESV, recordingUrl } from './esv';

export const TRANSLATIONS = {
  ESV: {
    id: 'ESV',
    name: 'English Standard Version',
    fetchText: (v, apiKey) => fetchESV(v, apiKey),   // "[38] For I am sure…" with verse numbers in brackets
    audioUrl: (v) => recordingUrl(v),                 // a recording of exactly these verses
  },
};

export const DEFAULT_TRANSLATION = 'ESV';
export const translationList = Object.values(TRANSLATIONS);
// Saved verses carry a `tr` tag; anything saved before tags existed is ESV.
export const translationOf = (v) => TRANSLATIONS[v && v.tr] || TRANSLATIONS[DEFAULT_TRANSLATION];
