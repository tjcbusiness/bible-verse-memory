// The playback loop: read a section, two seconds of silence, read the next (or the same) one.
//
// ESV mode chains everything through the audio players' own "finished" status
// instead of timers: recording -> silent gap clip -> next recording. A phone
// keeps an app running in the background only while it is playing audio, so
// the gap is real (silent) audio rather than a wait.
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';
import { chunks, plain, spokenRef } from './esv';
import { translationOf } from './translations';

const GAP = require('../assets/gap.wav'); // two seconds of silence
const LOAD_TIMEOUT = 15000;

let state = { playing: false, nowIdx: -1, reps: 0 };
const listeners = new Set();
function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const getState = () => state;

let toast = () => {};
export const setToaster = (fn) => { toast = fn; };

let cfg = null;      // { verses, mode, selected, reader, rate, voice } for this run
let session = 0;     // changes on every start/stop, so stale callbacks do nothing
let timer = null;
let audioWarned = false;

// ---------- audio players ----------
let rec = null, gap = null;   // one player for recordings, one for the silence
let recUrl = null;
let clip = null;              // the clip being played: { player, onStatus }
let watchdog = null;

function ensurePlayers() {
  if (rec) return;
  rec = createAudioPlayer(null, { updateInterval: 250 });
  gap = createAudioPlayer(GAP, { updateInterval: 250 });
  rec.addListener('playbackStatusUpdate', (s) => { if (clip && clip.player === rec) clip.onStatus(s); });
  gap.addListener('playbackStatusUpdate', (s) => { if (clip && clip.player === gap) clip.onStatus(s); });
}

// Play one clip from the start; onDone when it ends, onFail if it can't load.
function playClip(player, source, onDone, onFail) {
  const mine = session;
  let saw = false, over = false;
  clearTimeout(watchdog);
  const end = (fn) => {
    if (over) return;
    over = true; clearTimeout(watchdog); clip = null;
    if (mine === session && state.playing) fn();
  };
  clip = {
    player,
    onStatus(s) {
      if (over || mine !== session) return;
      if (s.error) { end(onFail); return; }
      if (s.playing) saw = true;
      if (!saw) return;   // ignore leftovers from the previous clip
      const d = s.duration;
      // Don't trust the "finished" signal alone; also watch the position.
      if (s.didJustFinish || (!s.playing && d > 0 && s.currentTime >= d - 0.2)) end(onDone);
    },
  };
  watchdog = setTimeout(() => { if (!saw) end(onFail); }, LOAD_TIMEOUT);
  try {
    if (source !== undefined) { player.replace(source); player.play(); }
    else Promise.resolve(player.seekTo(0)).catch(() => {}).then(() => { if (!over && mine === session) player.play(); });
  } catch (e) { end(onFail); }
}

function playRecording(v, onDone, onFail) {
  const url = translationOf(v).audioUrl(v);
  const fresh = recUrl !== url;
  recUrl = url;
  try { rec.setActiveForLockScreen(true, { title: v.ref, artist: translationOf(v).id, albumTitle: 'Stored Up' }); } catch (e) {}
  playClip(rec, fresh ? { uri: url } : undefined, onDone, () => {
    recUrl = null;
    if (!audioWarned) { audioWarned = true; toast("ESV recording didn't load, so the phone voice is reading"); }
    onFail();
  });
}

function playGap(next) {
  playClip(gap, undefined, next, () => { timer = setTimeout(next, 2000); });
}

// ---------- phone voice ----------
function say(text, onDone) {
  const mine = session;
  const go = () => { if (mine === session && state.playing) onDone(); };
  const opts = { rate: parseFloat(cfg.rate) || 0.9, onDone: go, onError: go };
  if (cfg.voice) opts.voice = cfg.voice; else opts.language = 'en-US';
  Speech.speak(text, opts);
}
function sayAll(queue, onDone, pauseAfterFirst) {
  let k = 0;
  const next = () => {
    if (!state.playing) return;
    if (k >= queue.length) { onDone(); return; }
    const t = queue[k++];
    if (pauseAfterFirst && k === 2) timer = setTimeout(() => say(t, next), 500); // short pause after the reference
    else say(t, next);
  };
  next();
}

// ---------- the loop ----------
function speakVerse(i, onDone) {
  setState({ nowIdx: i, reps: state.reps + 1 });
  const v = cfg.verses[i];
  if (cfg.reader === 'esv') {
    // The narrator reads the verses; the reference is shown on screen, not spoken.
    playRecording(v, onDone, () => sayAll(chunks(plain(v.text)), onDone));
    return;
  }
  sayAll([spokenRef(v), ...chunks(plain(v.text))], onDone, true);
}

function loop(i) {
  if (!state.playing) return;
  speakVerse(i, () => {
    if (!state.playing) return;
    if (cfg.onHeard) cfg.onHeard(cfg.verses[i]);   // a full reading just finished
    const n = cfg.mode === 'all' ? (i + 1) % cfg.verses.length : i;
    if (cfg.reader === 'esv') playGap(() => loop(n));   // silence on the audio player, works in the background
    else timer = setTimeout(() => loop(n), 2000);       // pause between readings
  });
}

export async function start(config) {
  if (!config.verses.length) return;
  halt();
  cfg = config;
  const mine = ++session;
  const first = cfg.mode === 'one' ? cfg.selected : 0;
  setState({ playing: true, reps: 0, nowIdx: first });
  activateKeepAwakeAsync('verses').catch(() => {});
  try {
    ensurePlayers();
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
  } catch (e) {}
  if (mine !== session) return;
  loop(first);
}

function halt() {
  session++;
  clearTimeout(timer); clearTimeout(watchdog);
  clip = null;
  Promise.resolve(Speech.stop()).catch(() => {});
  try { rec && rec.pause(); gap && gap.pause(); } catch (e) {}
}

export function stop() {
  if (!state.playing) return;
  halt();
  recUrl = null;   // load the recording fresh next time instead of rewinding a stopped player
  try { rec && rec.clearLockScreenControls(); } catch (e) {}
  Promise.resolve(deactivateKeepAwake('verses')).catch(() => {});
  setState({ playing: false, nowIdx: -1 });
}
