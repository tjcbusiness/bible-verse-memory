// The playback loop: read a section, two seconds of silence, read the next (or the same) one.
//
// Only the recordings are ever played, never the phone's own computer voice. If one can't be
// played, reading stops and the app says audio is unavailable.
//
// It chains everything through the audio players' own "finished" status
// instead of timers: recording -> silent gap clip -> next recording. A phone
// keeps an app running in the background only while it is playing audio, so
// the gap is real (silent) audio rather than a wait.
//
// What counts as heard: each verse of a section counts on its own, as the reading reaches it
// (see "Heard verses" below), so stopping halfway counts only the verses already read.
import { createAudioPlayer, setAudioModeAsync, setIsAudioActiveAsync } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { parts } from './esv';
import { translationOf } from './translations';

const GAP = require('../assets/gap.wav'); // two seconds of silence
const LOAD_TIMEOUT = 15000;
const NUDGE_AFTER = 4000;   // ms without sound before turning the audio on and pressing play again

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

let cfg = null;      // { verses, mode, selected, onHeard(v, verseNumbers) } for this run
let session = 0;     // changes on every start/stop, so stale callbacks do nothing
let timer = null;

// ---------- audio players ----------
let rec = null, gap = null;   // one player for recordings, one for the silence
let recUrl = null;
let clip = null;              // the clip being played: { player, onStatus }
let watchdog = null;
let nudge = null;
let release = null;           // timer that hands the phone's audio back to other apps after a stop

// The phone's audio is turned on and off here, not by the players. On iOS a paused player turns
// the audio off a moment later, which could land just after the next play started (a recording
// still loading doesn't count as playing), so turning the speaker off and on again went silent.
const RELEASE_AFTER = 1500;   // ms after stopping
function ensurePlayers() {
  if (rec) return;
  rec = createAudioPlayer(null, { updateInterval: 250, keepAudioSessionActive: true });
  gap = createAudioPlayer(GAP, { updateInterval: 250, keepAudioSessionActive: true });
  rec.addListener('playbackStatusUpdate', (s) => { if (clip && clip.player === rec) clip.onStatus(s); });
  gap.addListener('playbackStatusUpdate', (s) => { if (clip && clip.player === gap) clip.onStatus(s); });
}

// ---------- Heard verses ----------
// A section's verses are read one after another, so a verse counts as heard once the reading
// gets within SLACK seconds of its end (or halfway through it, for a very short verse). The
// slack means the last verse is counted a moment before the reading ends, and stopping also
// checks how far the reading got, so leaving right at the end never loses the last verse.
// A recording has no verse timings, so each verse's share of it is estimated from its length.
const SLACK = 1;          // seconds
let reading = null;       // { v, nums: [verse numbers], sizes: [characters], done: Set }

function startReading(v) {
  const nums = [], sizes = [];
  for (const p of parts(v.text || '')) {
    if (p.num) { const n = Number(p.num); if (n >= v.from && n <= v.to) { nums.push(n); sizes.push(0); } }
    else if (p.text.trim()) {
      if (!nums.length) { nums.push(v.from); sizes.push(0); }   // text before the first number
      sizes[sizes.length - 1] += p.text.trim().length;
    }
  }
  if (!nums.length) for (let n = v.from; n <= v.to; n++) { nums.push(n); sizes.push(1); }
  reading = { v, nums, sizes: sizes.map((x) => Math.max(x, 1)), done: new Set() };
}
function credit(r, ks) {
  const fresh = ks.filter((k) => !r.done.has(k));
  if (!fresh.length) return;
  fresh.forEach((k) => r.done.add(k));
  if (cfg && cfg.onHeard) cfg.onHeard(r.v, fresh.map((k) => r.nums[k]));
}
// Has a stretch of `len` seconds, `into` seconds in, been heard?
const reached = (into, len) => into >= Math.max(len / 2, len - SLACK);
// The recording is `t` of `d` seconds through: count every verse it has reached.
function creditAt(r, t, d) {
  const total = r.sizes.reduce((a, x) => a + x, 0);
  let start = 0;
  const ks = [];
  r.sizes.forEach((x, k) => {
    const len = (d * x) / total;
    if (reached(t - start, len)) ks.push(k);
    start += len;
  });
  credit(r, ks);
}
// When playback stops, count what was reached up to that moment.
function creditSoFar() {
  const r = reading;
  if (!r || !state.playing) return;
  if (clip && clip.player === rec) {
    try { if (rec.duration > 0) creditAt(r, rec.currentTime, rec.duration); } catch { /* no position: count nothing more */ }
  }
}

// Play one clip from the start; onDone when it ends, onFail if it can't load, and onTick
// with (seconds in, length) as it plays.
function playClip(player, source, onDone, onFail, onTick) {
  const mine = session;
  let saw = false, over = false;
  clearTimeout(watchdog);
  const end = (fn) => {
    if (over) return;
    over = true; clearTimeout(watchdog); clearTimeout(nudge); clip = null;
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
      if (onTick && d > 0) onTick(s.currentTime, d);
      // Don't trust the "finished" signal alone; also watch the position.
      if (s.didJustFinish || (!s.playing && d > 0 && s.currentTime >= d - 0.2)) end(onDone);
    },
  };
  // A phone that's slow to start (a quick off and on, a weak signal) gets one more push before
  // the watchdog gives up on the recording.
  const waiting = () => !saw && !over && mine === session;
  clearTimeout(nudge);
  nudge = setTimeout(() => {
    if (!waiting()) return;
    Promise.resolve(setIsAudioActiveAsync(true)).catch(() => {})
      .then(() => { if (waiting()) { try { player.play(); } catch { /* the watchdog takes over */ } } });
  }, NUDGE_AFTER);
  watchdog = setTimeout(() => { if (!saw) end(onFail); }, LOAD_TIMEOUT);
  try {
    if (source !== undefined) { player.replace(source); player.play(); }
    else Promise.resolve(player.seekTo(0)).catch(() => {}).then(() => { if (!over && mine === session) player.play(); });
  } catch (e) { end(onFail); }
}

function playRecording(v, onDone, onFail, onTick) {
  const url = translationOf(v).audioUrl(v);
  // Replay a recording that's already loaded instead of downloading it again; one stopped
  // while still loading is loaded fresh.
  let loaded = false;
  try { loaded = rec.isLoaded; } catch { /* treat as not loaded */ }
  const fresh = recUrl !== url || !loaded;
  recUrl = url;
  try { rec.setActiveForLockScreen(true, { title: v.ref, artist: translationOf(v).id, albumTitle: 'Stored Up' }); } catch (e) {}
  playClip(rec, fresh ? { uri: url } : undefined, onDone, () => {
    recUrl = null;
    onFail();
  }, onTick);
}

function playGap(next) {
  playClip(gap, undefined, next, () => { timer = setTimeout(next, 2000); });
}

// ---------- the loop ----------
function speakVerse(i, onDone) {
  setState({ nowIdx: i, reps: state.reps + 1 });
  const v = cfg.verses[i];
  startReading(v);
  const r = reading;
  // The narrator reads the verses; the reference is shown on screen, not spoken.
  playRecording(v, onDone, () => { stop(); toast('Audio is unavailable at this time'); }, (t, d) => creditAt(r, t, d));
}

function loop(i) {
  if (!state.playing) return;
  speakVerse(i, () => {
    if (!state.playing) return;
    if (reading) credit(reading, reading.nums.map((_, k) => k));   // the reading finished: all of it was heard
    const n = cfg.mode === 'all' ? (i + 1) % cfg.verses.length : i;
    playGap(() => loop(n));   // silence on the audio player, works in the background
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
  clearTimeout(release);
  try { ensurePlayers(); } catch { /* playing the recording fails and says so */ }
  // Separate steps, so a failed audio mode can't leave the phone's audio switched off.
  try { await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }); } catch { /* keep going */ }
  try { await setIsAudioActiveAsync(true); } catch { /* keep going */ }
  if (mine !== session) return;
  loop(first);
}

function halt() {
  creditSoFar();
  reading = null;
  session++;
  clearTimeout(timer); clearTimeout(watchdog); clearTimeout(nudge);
  clip = null;
  try { rec && rec.pause(); gap && gap.pause(); } catch (e) {}
}

export function stop() {
  if (!state.playing) return;
  halt();
  try { rec && rec.clearLockScreenControls(); } catch (e) {}
  Promise.resolve(deactivateKeepAwake('verses')).catch(() => {});
  setState({ playing: false, nowIdx: -1 });
  // Let other apps' audio (music, podcasts) carry on, unless playback starts again first.
  clearTimeout(release);
  release = setTimeout(() => {
    if (!state.playing) Promise.resolve(setIsAudioActiveAsync(false)).catch(() => {});
  }, RELEASE_AFTER);
}
