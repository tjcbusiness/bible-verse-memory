import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { EBGaramond_400Regular } from '@expo-google-fonts/eb-garamond/400Regular';
import { EBGaramond_400Regular_Italic } from '@expo-google-fonts/eb-garamond/400Regular_Italic';
import { EBGaramond_500Medium } from '@expo-google-fonts/eb-garamond/500Medium';
import { BlurView } from 'expo-blur';
import { useFonts } from 'expo-font';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated, AppState, BackHandler, Easing, KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, Share, StyleSheet, Switch, Text, TextInput,
  useColorScheme, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { loadAccount, signOut, useAccount } from './src/account';
import BibleScreen, { openBibleAt } from './src/BibleScreen';
import { FIRST_VERSE_POINTS } from './src/achievements';
import CollectionsScreen from './src/CollectionsScreen';
import { BOOKS, NT_START } from './src/books';
import { parts, refLines, refText, superscript, verseCount } from './src/esv';
import Onboarding, { FIRST_VERSE } from './src/Onboarding';
import { folderAuthor } from './src/library';
import * as player from './src/player';
import { Avatar } from './src/ProfileHeader';
import {
  addListen, idsOf, levelOf, practiceDays, sectionMemorized, setMemorized, streaks, summarize, withToday,
} from './src/progress';
import ProfileScreen, { AccountGate } from './src/ProfileScreen';
import StatsScreen, { Celebration, LevelUp } from './src/StatsScreen';
import { TOUR, TourOverlay } from './src/Tour';
import ReorderList from './src/Reorder';
import SpeakScreen, { canSpeak } from './src/SpeakScreen';
import TypeScreen from './src/TypeScreen';
import * as storage from './src/storage';
import * as sync from './src/sync';
import { TRANSLATIONS, translationList, DEFAULT_TRANSLATION } from './src/translations';
import {
  BOLD, BODY, cardStyle, DARK, Fade, FadeIn, HEAVY, Icon, LIGHT, MARGIN, Press, RADII, SERIF, SERIF_M, shadow, SPACE, TOUCH, TYPE,
} from './src/theme';
import { Bar, Button, Confetti, haptic, SectionHeader, SettingsButton, Sheet } from './src/ui';

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold,
    EBGaramond_400Regular, EBGaramond_400Regular_Italic, EBGaramond_500Medium,
  });
  const [data, setData] = useState(null);
  useEffect(() => { storage.loadAll().then((d) => { sync.loadSync(d.sync); setData(d); }); }, []);
  const scheme = useColorScheme();
  const c = (storage.DEMO_THEME || scheme) === 'dark' ? DARK : LIGHT;
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {fontsLoaded && data ? <Main initial={data} c={c} /> : null}
      </View>
    </SafeAreaProvider>
  );
}

function Main({ initial, c }) {
  const st = useMemo(() => makeStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const [folders, setFolders] = useState(initial.folders);
  const [reader, setReader] = useState(initial.reader);
  const [rate, setRate] = useState(initial.rate);
  const [voice, setVoice] = useState(initial.voice);
  const [translation, setTranslation] = useState(TRANSLATIONS[initial.translation] ? initial.translation : DEFAULT_TRANSLATION);
  const [fi, setFi] = useState(null);            // index of the open folder, or null on the folder list
  const [tab, setTab] = useState('verses');      // 'verses' | 'library' | 'stats' | 'bible' (opened from Profile)
  const [progress, setProgressState] = useState(initial.progress);
  const progressRef = useRef(initial.progress);
  const [days, setDays] = useState(initial.days);
  // Any listen or newly memorized verse makes today a practice day.
  const setProgress = (next, practiced = true) => {
    sync.recordProgress(progressRef.current, next);
    progressRef.current = next; setProgressState(next); storage.set('progress', next);
    if (practiced) setDays((d) => { const n = withToday(d); if (n !== d) { storage.set('days', n); sync.recordDays(d, n); } return n; });
  };
  const summary = useMemo(() => summarize(progress), [progress]);
  const daySet = useMemo(() => practiceDays(progress, days), [progress, days]);
  const streak = useMemo(() => streaks(daySet), [daySet]);
  const badgeList = summary.achievements;
  // Achievements already celebrated. The first time (including the first time after this
  // version), everything already earned counts as seen, so nothing old is celebrated.
  const [seen, setSeen] = useState(() => initial.seenBadges || summarize(initial.progress).achievements.filter((b) => b.earned).map((b) => b.id));
  useEffect(() => { if (!initial.seenBadges) storage.set('achievements', seen); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // Newly earned achievements are celebrated one at a time, the one worth the most points first.
  const freshList = useMemo(() => badgeList.filter((b) => b.earned && !seen.includes(b.id)).sort((a, b) => b.points - a.points), [badgeList, seen]);
  const fresh = freshList[0] || null;
  const markSeen = (ids) => setSeen((x) => { const n = [...x, ...ids.filter((id) => !x.includes(id))]; storage.set('achievements', n); return n; });
  // How many of this run of achievements have been shown, for "2 of 3".
  const [shownRun, setShownRun] = useState(0);
  // A short pause between celebrations, so each sheet slides away before the next one comes up.
  const [between, setBetween] = useState(false);
  const pause = () => { setBetween(true); setTimeout(() => setBetween(false), 450); };
  const nextBadge = () => {
    if (!fresh) return;
    setShownRun(freshList.length > 1 ? shownRun + 1 : 0);
    markSeen([fresh.id]);
    pause();
  };
  // Level-ups get a full screen, always after the achievements that led to them.
  // The first time (including the first time after this version), the current level counts as seen.
  const level = levelOf(summary.points);
  const [levelSeen, setLevelSeen] = useState(() => initial.levelSeen || levelOf(summarize(initial.progress).points).n);
  useEffect(() => { if (!initial.levelSeen) storage.set('level', levelSeen); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const closeLevel = () => { setLevelSeen(level.n); storage.set('level', level.n); pause(); };
  const [intro, setIntro] = useState(initial.onboarded ? null : 'onboarding');   // 'onboarding' (the welcome screen) | null
  const [tour, setTour] = useState(null);         // null | step in TOUR
  const [tourRect, setTourRect] = useState(null); // where the highlighted button is on screen
  const targets = useRef({});                      // tour step id -> the real button it points at
  const tref = (id) => (r) => { if (r) targets.current[id] = r; };
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);
  const [profilePage, setProfilePage] = useState(null);   // a page of ProfileScreen.js, or null
  const [shown, setShown] = useState({ n: 0, item: null });   // a collection opened from someone's profile
  const [naming, setNaming] = useState(null);    // null | { folder: index or null for a new one }
  const [open, setOpen] = useState(null);         // null | { i: verse index in the open collection, view: 'ref' | 'text' }
  const [menuFor, setMenuFor] = useState(null);   // verse index whose options sheet is showing
  const [menuPick, setMenuPick] = useState(null);  // what the options sheet shows: null, 'recite' or 'folders'
  const afterMenu = useRef(null);                  // a naming box to open once the options sheet has gone
  const [examFor, setExamFor] = useState(null);   // verse index whose exam menu is showing
  const [typing, setTyping] = useState(null);     // null | { v: the section being recited, was: memorized before, speak: said aloud, not typed }
  const typedPass = useRef(false);                // the open Type test was passed
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);
  useEffect(() => { player.setToaster(toast); }, [toast]);

  // ---------- account and sync ----------
  // Signed in, your collections, progress, practice days and settings are kept in your account
  // too (src/sync.js): changes go up a moment after they happen and whenever the app comes back.
  const account = useAccount();
  useEffect(() => { loadAccount(); }, []);
  const uid = account.user && account.user.username ? account.user.id : null;
  // What sync sees: the latest of everything, updated straight away when sync changes it.
  const live = useRef(null);
  useEffect(() => {
    live.current = { folders, progress, days, settings: { translation, reader, rate } };
  }, [folders, progress, days, translation, reader, rate]);
  if (!live.current) live.current = { folders, progress, days, settings: { translation, reader, rate } };   // eslint-disable-line react-hooks/refs
  const levelSeenRef = useRef(levelSeen);
  useEffect(() => { levelSeenRef.current = levelSeen; }, [levelSeen]);
  // Changes from your account (or this phone's data being brought in or swapped).
  const syncApply = useCallback((ch) => {
    const cur = live.current;
    const next = { ...cur };
    if (ch.folders) {
      next.folders = ch.folders;
      setFolders(ch.folders); storage.set('folders', ch.folders);
      // Keep the open collection open if it's still there.
      setFi((i) => {
        if (i === null) return i;
        const j = ch.folders.findIndex((f) => cur.folders[i] && f.id === cur.folders[i].id);
        if (j < 0) { player.stop(); setOpen(null); return null; }
        return j;
      });
    }
    if (ch.progress) {
      if (ch.fromServer) {
        // Achievements and levels reached on your other phones were celebrated there.
        const before = summarize(cur.progress), after = summarize(ch.progress);
        const had = new Set(before.achievements.filter((b) => b.earned).map((b) => b.id));
        const arrived = after.achievements.filter((b) => b.earned && !had.has(b.id)).map((b) => b.id);
        if (arrived.length) markSeen(arrived);
        const was = levelOf(before.points).n, now = levelOf(after.points).n;
        if (now > was && levelSeenRef.current >= was) { setLevelSeen(now); storage.set('level', now); }
      }
      next.progress = ch.progress;
      progressRef.current = ch.progress; setProgressState(ch.progress); storage.set('progress', ch.progress);
    }
    if (ch.days) { next.days = ch.days; setDays(ch.days); storage.set('days', ch.days); }
    if (ch.settings) {
      const t = ch.settings;
      next.settings = t;
      if (t.translation && TRANSLATIONS[t.translation]) { setTranslation(t.translation); storage.set('translation', t.translation); }
      if (t.reader) { setReader(t.reader); storage.set('reader', t.reader); }
      if (t.rate) { setRate(t.rate); storage.set('rate', t.rate); }
    }
    live.current = next;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const syncCtx = useMemo(() => ({ uid, local: () => live.current, apply: syncApply }), [uid, syncApply]);
  useEffect(() => {
    if (!uid) return undefined;
    const t = setTimeout(() => sync.syncNow(syncCtx), 1500);
    return () => clearTimeout(t);
  }, [syncCtx, uid, folders, progress, days, translation, reader, rate]);
  useEffect(() => {
    if (!uid) return undefined;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') sync.syncNow(syncCtx); });
    return () => sub.remove();
  }, [syncCtx, uid]);
  // Back to an empty phone: one empty collection, no progress, nothing waiting to sync.
  const clearPhone = () => {
    sync.forgetLocal();
    player.stop(); setOpen(null); setFi(null);
    syncApply({ folders: [{ id: 'f' + Date.now(), name: 'First verses', verses: [], mode: 'one', selected: 0 }], progress: {}, days: [] });
  };
  // Signing out: send what's left, then clear the phone. Everything lives in the account, so
  // signing in again (here or on another phone) brings it all back. If anything couldn't be sent,
  // you stay signed in, so nothing is lost.
  const signOutHere = async () => {
    await sync.beforeSignOut(syncCtx);
    if (!sync.allSent(live.current)) {
      toast("Couldn't reach Stored Up, so your latest changes aren't in your account yet. Try again when you're online.");
      return false;
    }
    await signOut();
    setProfilePage(null);
    clearPhone();
    toast('Signed out');
    return true;
  };

  // Find the button the tour points at once the screen has settled (screens fade for ~420ms).
  useEffect(() => {
    if (tour === null) return undefined;
    const id = TOUR[tour].id;
    const measure = () => {
      const t = targets.current[id];
      if (t && t.measureInWindow) t.measureInWindow((x, y, w, h) => { if (w && h) setTourRect({ x, y, w, h }); });
    };
    const timers = [120, 480, 900].map((ms) => setTimeout(measure, ms));
    return () => timers.forEach(clearTimeout);
  }, [tour, fi, open, tab, examFor, typing]);

  const play = useSyncExternalStore(player.subscribe, player.getState);

  // Every move between screens fades the old one out, switches, then fades the new one in.
  const screenV = useRef(new Animated.Value(1)).current;
  const nav = useCallback((fn) => {
    Animated.timing(screenV, { toValue: 0, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => {
      fn();
      requestAnimationFrame(() => Animated.timing(screenV, {
        toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start());
    });
  }, [screenV]);
  const folder = fi === null ? null : folders[fi];

  const saveFolders = (next) => { setFolders(next); storage.set('folders', next); };
  const patchFolder = (patch) => {
    const next = folders.map((f, i) => (i === fi ? { ...f, ...patch } : f));
    saveFolders(next);
    return next[fi];
  };
  // Repeat one verse of the open collection until the speaker is turned off.
  const speak = (i) => player.start({
    verses: folder.verses, mode: 'one', selected: i, reader, rate, voice,
    onHeard: (v, nums) => setProgress(addListen(progressRef.current, v, nums)),   // each verse as it's heard
  });
  // The headphones read a verse aloud on the reference page; its text button opens the
  // words without reading.
  const openVerse = (i, view) => {
    haptic.tap();
    patchFolder({ selected: i });
    setOpen({ i, view });
    if (view === 'ref') speak(i); else player.stop();
  };
  const closeVerse = () => { player.stop(); setOpen(null); tourDid('closeVerse'); };
  // Ask the player itself whether it's playing, not the last thing drawn on screen.
  // Both do nothing once the page is closing: a tap can still land while it fades out.
  const toggleSpeaker = () => { if (!open) return; haptic.tap(); if (player.getState().playing) player.stop(); else speak(open.i); };
  const toggleWords = () => { if (!open) return; haptic.tap(); setOpen((o) => (o ? { ...o, view: o.view === 'text' ? 'ref' : 'text' } : o)); tourDid('words'); };

  const openFolder = (i) => { player.stop(); nav(() => { setFi(i); setOpen(null); }); tourDid('folder'); };
  const goHome = () => { player.stop(); setOpen(null); nav(() => setFi(null)); tourDid('home'); };

  // Android's back button: leave a collection or the Bible screen instead of closing the app.
  // (Sheets and pop-ups handle it themselves.)
  const backRef = useRef(null);
  backRef.current = () => {
    if (intro !== null) return false;
    if (tour !== null) return true;
    if (open) { closeVerse(); return true; }
    if (fi !== null) { goHome(); return true; }
    if (tab === 'bible') { nav(() => setTab('stats')); return true; }
    return false;
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => backRef.current());
    return () => sub.remove();
  }, []);

  const toggleMemorized = (ids, on) => setProgress(setMemorized(progressRef.current, ids, on), on);
  // Verses in a collection are put in order by holding one and dragging it (see Reorder.js).
  const [dragging, setDragging] = useState(false);
  const listScroll = useRef(null);
  const listY = useRef(0), listViewH = useRef(0), listContentH = useRef(0);
  const winH = useWindowDimensions().height;
  const moveVerse = (from, to) => {
    if (from === to || !folder || to < 0 || to >= folder.verses.length) return;
    if (player.getState().playing) player.stop();
    const verses = [...folder.verses];
    const [v] = verses.splice(from, 1);
    verses.splice(to, 0, v);
    const was = folder.verses[folder.selected || 0];
    patchFolder({ verses, selected: Math.max(0, verses.indexOf(was)) });
  };
  const removeVerse = (i) => {
    player.stop();
    const verses = folder.verses.filter((_, k) => k !== i);
    let selected = folder.selected || 0;
    if (selected >= i && selected > 0) selected--;
    patchFolder({ verses, selected });
    setMenuFor(null); toast('Removed');
  };
  const addVerse = (v) => {
    if (verseCount(folders) + (v.to - v.from + 1) > 500) { toast('That would be over 500 saved verses, the ESV limit.'); return; }
    if (folder.verses.some((x) => x.ref === v.ref)) { toast('Already in this collection'); return; }
    const verses = [...folder.verses, v];
    patchFolder({ verses, selected: verses.length - 1 });
    setAdding(false); toast('Added ' + v.ref);
  };
  // Add a ready-made collection from the Collections tab: fetch its text with the user's key,
  // save it as a new collection in Verses, and open it. Returns true when added, false when the
  // sheet should just close (a toast explains), or an error message to show in the sheet.
  const addLibrary = async (item) => {
    const count = item.sections.reduce((a, x) => a + x.to - x.from + 1, 0);
    if (verseCount(folders) + count > 500) { toast('That would be over 500 saved verses, the ESV limit.'); return false; }
    try {
      const verses = [];
      for (const x of item.sections) {
        const v = { ...x, ref: refText(x), tr: translation };
        v.text = await TRANSLATIONS[translation].fetchText(v);
        verses.push(v);
      }
      const next = [...folders, { id: 'f' + Date.now(), lib: item.id, by: item.by, name: item.title, verses, mode: 'one', selected: 0 }];
      saveFolders(next);
      haptic.success();
      toast(`Added ${item.title}`);
      nav(() => { setTab('verses'); setFi(next.length - 1); });
      return true;
    } catch (e) {
      // Shown inside the sheet, which stays open so you can try again.
      return e.message === 'key' ? 'The ESV service did not accept the app\'s key. Please try again later.'
        : e.message === 'nokey' ? 'Adding verses is not set up in this copy of the app yet.'
          : e.message === 'busy' ? 'The ESV service is busy right now. Please try again in a few minutes.'
            : 'Could not reach the ESV service. Check your connection and try again.';
    }
  };
  const saveName = (name, pub, featured) => {
    if (naming.folder === null && naming.carry) {
      // A new collection made from a verse's options: it starts with that verse, and you stay put.
      if (verseCount(folders) + (naming.carry.to - naming.carry.from + 1) > 500) { toast('That would be over 500 saved verses, the ESV limit.'); return; }
      saveFolders([...folders, { id: 'f' + Date.now(), name, verses: [naming.carry], mode: 'one', selected: 0, public: pub, featured }]);
      setNaming(null); haptic.success(); toast('Added to ' + name);
    } else if (naming.folder === null) {
      const next = [...folders, { id: 'f' + Date.now(), name, verses: [], mode: 'one', selected: 0, public: pub, featured }];
      saveFolders(next); setNaming(null); openFolder(next.length - 1);
    } else {
      patchFolder({ name, public: pub, featured }); setNaming(null); toast('Saved');
    }
  };
  const dropFolder = (k, msg) => {
    player.stop();
    const next = folders.filter((_, i) => i !== k);
    setFi(null); setNaming(null); saveFolders(next); toast(msg);
  };
  const deleteFolder = () => dropFolder(naming.folder, 'Collection deleted');
  // Put a copy of a verse into another of your own collections and stay where you are.
  const addToFolder = (k, v) => {
    const to = folders[k];
    if (to.verses.some((x) => x.ref === v.ref)) { toast('Already in ' + to.name); return; }
    if (verseCount(folders) + (v.to - v.from + 1) > 500) { toast('That would be over 500 saved verses, the ESV limit.'); return; }
    saveFolders(folders.map((f, i) => (i === k ? { ...f, verses: [...f.verses, v] } : f)));
    haptic.success(); setMenuFor(null); toast('Added to ' + to.name);
  };
  // The ways to recite a verse from memory, shown in a sheet; close() hides that sheet.
  const reciteOptions = (v, close) => (
    <View style={{ gap: SPACE.m }}>
      {canSpeak() ? (
        <Button c={c} kind="secondary" icon="mic" title="Speak" style={{ minHeight: 60 }}
          onPress={() => {
            // The verse can't be read aloud while the microphone listens.
            player.stop();
            const t = { v, was: sectionMemorized(progress, v), speak: true };
            close();
            setTimeout(() => setTyping(t), 400);
          }} />
      ) : null}
      <Button c={c} kind="secondary" icon="pencil" title="Type" style={{ minHeight: 60 }}
        onPress={() => {
          // iOS can't open a full-screen page while the sheet is still closing, so wait for it.
          const t = { v, was: sectionMemorized(progress, v) };
          close();
          tourDid('exam');
          setTimeout(() => setTyping(t), 400);
        }} />
    </View>
  );
  // Someone else's collection can't be renamed, changed or made public, only removed.
  const copy = !!(folder && folder.lib), by = folderAuthor(folder);
  const [removeArmed, setRemoveArmed] = useState(false);
  useEffect(() => setRemoveArmed(false), [fi]);
  const openAuthor = () => { haptic.tap(); setProfilePage({ person: by.id || '@' + by.username }); };

  const verses = folder ? folder.verses : [];
  const openV = open && verses[open.i] ? verses[open.i] : null;
  const playing = play.playing && !!folder;   // celebrations wait while a verse is being read
  const tabPad = 96 + insets.bottom;

  // ---------- introduction and tour ----------
  // Start puts Psalm 119:11 in the first collection; the tour then walks through the real app.
  const startTour = () => {
    storage.set('onboarded', true);
    if (!folders.some((f) => f.verses.some((v) => v.ref === FIRST_VERSE.ref))) {
      saveFolders(folders.length
        ? folders.map((f, i) => (i === 0 ? { ...f, verses: [...f.verses, FIRST_VERSE] } : f))
        : [{ id: 'f' + Date.now(), name: 'First verses', verses: [FIRST_VERSE], mode: 'one', selected: 0 }]);
    }
    setFi(null); setOpen(null); setTab('verses'); setIntro(null); setTour(0);
  };
  const endTour = () => { setTour(null); setTourRect(null); };
  const goTour = (n) => { setTourRect(null); if (n >= TOUR.length) endTour(); else setTour(n); };
  // The real buttons call this; it moves the tour on when the button is the one it points at.
  function tourDid(id) { if (tour !== null && TOUR[tour].id === id) goTour(tour + 1); }
  // The tour moves on from the Type test only once the verse is memorized; otherwise it goes
  // back to the step that points at the test so they can try again.
  // A recited verse (typed or said) that's all right becomes memorized.
  const recited = (r) => { if (r.pass) typedPass.current = true; if (r.pass && typing && !typing.was) toggleMemorized(idsOf(typing.v), true); };
  const closeTyping = () => {
    const ok = typedPass.current || !!(typing && typing.was);
    typedPass.current = false;
    setTyping(null);
    if (tour !== null && TOUR[tour].id === 'typing') goTour(ok ? tour + 1 : tour - 1);
  };
  const tourFolder = folders.findIndex((f) => f.verses.some((v) => v.ref === FIRST_VERSE.ref));

  // Everyone needs an account: without one the app opens on creating it, and the introduction
  // comes after. A saved session counts even offline, before the server has answered.
  if (!account.ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!account.token || (account.user && !account.user.username)) return <AccountGate c={c} />;

  if (intro === 'onboarding') {
    return (
      <Onboarding c={c} onStart={startTour}
        onSkip={() => { storage.set('onboarded', true); setIntro(null); }} />
    );
  }
  const footer = (
    <Text style={st.foot}>
      Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway,
      a publishing ministry of Good News Publishers. Used by permission. All rights reserved.{' '}
      <Text style={st.footLink} onPress={() => Linking.openURL('https://www.esv.org')}>www.esv.org</Text>
    </Text>
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Animated.View style={{ flex: 1, opacity: screenV }}>
      {!folder && tab === 'stats' ? (
        <StatsScreen onSettings={() => setSettings(true)} progress={progress} summary={summary} daySet={daySet} streak={streak} badgeList={badgeList}
          c={c} bottomPad={tabPad} onPractice={() => nav(() => setTab('verses'))}
          onOpenBook={(i) => { openBibleAt(i); nav(() => setTab('bible')); }}
          onAllBooks={() => { openBibleAt(); nav(() => setTab('bible')); }} onProfilePage={setProfilePage} />
      ) : !folder && tab === 'library' ? (
        <CollectionsScreen onSettings={() => setSettings(true)} folders={folders} progress={progress} onAdd={addLibrary} onOpen={(i) => nav(() => { setTab('verses'); setFi(i); })}
          onSignIn={() => setProfilePage('signin')} onPerson={(who) => setProfilePage({ person: who })} show={shown.item} key={shown.n}
          c={c} bottomPad={tabPad} />
      ) : !folder && tab === 'bible' ? (
        <BibleScreen progress={progress} summary={summary} c={c} st={st}
          bottomPad={SPACE.xl + insets.bottom}
          onBack={() => nav(() => setTab('stats'))} />
      ) : !folder ? (
        <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: tabPad }]}>
          <View style={st.header}>
            <Text style={[st.h1, { flex: 1 }]}>My Verses</Text>
            <Press style={st.points} onPress={() => nav(() => setTab('stats'))} accessibilityLabel={`${summary.points} points. Open Profile`}>
              <Icon name="coin" color={c.goldFill} size={12} />
              <Text style={st.pointsText}>{summary.points.toLocaleString('en-US')}</Text>
            </Press>
            <SettingsButton c={c} onPress={() => setSettings(true)} />
          </View>
          <SectionHeader c={c} title="Collections" count={folders.length} style={{ marginTop: 0 }} />
          {folders.length ? folders.map((f, i) => (
            <FolderCard key={f.id} cardRef={i === tourFolder ? tref('folder') : null} f={f} progress={progress} onPress={() => openFolder(i)} c={c} st={st} />
          )) : (
            <View style={st.emptyCard}>
              <Text style={st.emptyTitle}>No collections yet</Text>
            </View>
          )}
          <Button c={c} kind="secondary" icon="plus" title="New collection" onPress={() => setNaming({ folder: null })}
            style={{ marginTop: SPACE.xs }} />
          {footer}
        </ScrollView>
      ) : (
        <>
          <ScrollView ref={listScroll} contentContainerStyle={[st.wrap, { paddingBottom: 130 + insets.bottom }]} scrollEnabled={!dragging}
            scrollEventThrottle={16} onScroll={(e) => { listY.current = e.nativeEvent.contentOffset.y; }}
            onLayout={(e) => { listViewH.current = e.nativeEvent.layout.height; }} onContentSizeChange={(w, h) => { listContentH.current = h; }}>
            <View style={st.header}>
              <Press ref={tref('home')} style={[st.iconbtn, { marginLeft: -12 }]} onPress={goHome} accessibilityLabel="All collections">
                <Icon name="back" color={c.ink} />
              </Press>
              <Text style={[st.h1, { flex: 1, ...TYPE.title, fontSize: 28, lineHeight: 34 }]} numberOfLines={1}>{folder.name}</Text>
              {copy ? (by ? (
                <Press style={[st.iconbtn, { marginRight: -6 }]} onPress={openAuthor} accessibilityRole="link"
                  accessibilityLabel={`By ${by.name}. Opens their profile.`}>
                  <Avatar c={c} user={by} size={34} />
                </Press>
              ) : null) : (
                <Press style={[st.iconbtn, { marginRight: -10 }]} onPress={() => setNaming({ folder: fi })} accessibilityLabel="Rename collection">
                  <Icon name="pencil" color={c.ink} />
                </Press>
              )}
            </View>
            {verses.length ? (
              <ReorderList items={verses} keyOf={(v) => v.ref} enabled={!copy && !openV} gap={0} onMove={moveVerse} onDrag={setDragging}
                scroll={{
                  get: () => ({ y: listY.current, viewH: listViewH.current, contentH: listContentH.current }),
                  to: (y) => { listY.current = y; if (listScroll.current) listScroll.current.scrollTo({ y, animated: false }); },
                }}
                edges={{ top: insets.top + 96, bottom: winH - insets.bottom - 96 }}
                renderRow={(v, i, hold) => {
              const done = sectionMemorized(progress, v);
              const first = v.ref === FIRST_VERSE.ref;
              const moves = copy ? [] : [...(i > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
                ...(i < verses.length - 1 ? [{ name: 'moveDown', label: 'Move down' }] : [])];
              return (
                <View style={st.verse}>
                <Press ref={first ? tref('textBtn') : null} style={st.verseMain} onPress={() => openVerse(i, 'text')} {...(copy ? {} : hold)}
                  accessibilityRole="button" accessibilityLabel={`${v.ref}${done ? ', memorized' : ''}. Read it`}
                  accessibilityActions={moves}
                  onAccessibilityAction={(e) => moveVerse(i, e.nativeEvent.actionName === 'moveUp' ? i - 1 : i + 1)}>
                  <View style={{ flexShrink: 1 }}>
                    <Text style={st.verseRef} numberOfLines={1}>{v.ref}</Text>
                    {done ? <Text style={st.verseMem}>Memorized</Text> : null}
                  </View>
                </Press>
                  <Press ref={first ? tref('verse') : null} hitSlop={8} style={st.paraBtn} onPress={() => { openVerse(i, 'ref'); tourDid('verse'); }}
                    accessibilityRole="button" accessibilityLabel={`Hear ${v.ref}`}>
                    <Icon name="headphones" color={c.ink} size={18} />
                  </Press>
                  <Press hitSlop={8} style={st.paraBtn} onPress={() => { haptic.tap(); setMenuPick(null); setMenuFor(i); }}
                    accessibilityRole="button" accessibilityLabel={`Options for ${v.ref}`}>
                    <Icon name="dots" color={c.ink} size={18} />
                  </Press>
                </View>
              );
                }} />
            ) : (
              <View style={st.emptyCard}>
                <Text style={st.emptyTitle}>No verses yet</Text>
              </View>
            )}
            {copy ? (
              <Press style={[st.danger, { marginTop: SPACE.m }]} onPress={() => (removeArmed ? dropFolder(fi, 'Collection removed') : (haptic.tap(), setRemoveArmed(true)))}
                accessibilityRole="button">
                <Text style={st.dangerText}>{removeArmed ? 'Tap again to remove' : 'Remove this collection'}</Text>
              </Press>
            ) : (
              <Button c={c} kind="secondary" icon="plus" title="Add a verse" style={{ marginTop: SPACE.xs }} onPress={() => setAdding(true)} />
            )}
            {footer}
          </ScrollView>

          <Fade show={!!openV} style={[st.now, { paddingTop: SPACE.xs, paddingBottom: insets.bottom + SPACE.m }]}>
            {openV ? (<>
              <View style={st.header}>
                <Press ref={tref('closeVerse')} style={[st.iconbtn, { marginLeft: -12 }]} onPress={closeVerse} accessibilityLabel={`Back to ${folder.name}`}>
                  <Icon name="back" color={c.ink} />
                </Press>
              </View>
              {open.view === 'ref' ? (
                <FadeIn key={'r' + open.i} style={{ flex: 1 }} rise={0} duration={420}>
                  <BigRef lines={refLines(openV)} c={c} />
                </FadeIn>
              ) : (
                <FadeIn key={'t' + open.i} style={{ flex: 1 }}>
                  <ScrollView contentContainerStyle={st.nowText}>
                    <View style={st.bigref}>
                      <Text style={st.bigrefBook}>{refLines(openV)[0]}</Text>
                      <Text style={st.bigrefVerses}>{refLines(openV, ' – ')[1]}</Text>
                    </View>
                    <VerseText text={openV.text} style={st.bigtxt} c={c} />
                  </ScrollView>
                </FadeIn>
              )}
              <View style={st.nowBar}>
                <Press ref={tref('speaker')} style={[st.round, play.playing && st.roundOn]} onPress={toggleSpeaker}
                  accessibilityRole="switch" accessibilityState={{ checked: play.playing }} accessibilityLabel="Read aloud">
                  <Icon name="speaker" filled={play.playing} color={play.playing ? c.accentInk : c.ink} size={24} />
                </Press>
                <Press ref={tref('exam')} style={st.recite} onPress={() => { haptic.tap(); player.stop(); setExamFor(open.i); }}
                  accessibilityRole="button" accessibilityLabel={`Recite ${openV.ref}`}>
                  <Icon name="exam" color={c.ink} size={20} />
                  <Text style={st.reciteText}>Recite</Text>
                </Press>
                <Press ref={tref('words')} style={[st.round, open.view === 'text' && st.roundOn]} onPress={toggleWords}
                  accessibilityRole="switch" accessibilityState={{ checked: open.view === 'text' }} accessibilityLabel="Show the words">
                  <Icon name="text" filled={open.view === 'text'} color={open.view === 'text' ? c.accentInk : c.ink} size={24} />
                </Press>
              </View>
            </>) : null}
          </Fade>
        </>
      )}
      </Animated.View>

      {!folder && tab !== 'bible' ? (
        <View style={[st.tabbar, { paddingBottom: 6 + insets.bottom }]}>
          <BlurView intensity={40} tint={c.scheme === 'dark' ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: Platform.OS === 'ios' ? 0.72 : 0.9 }]} />
          {[['verses', 'My Verses', 'cards'], ['library', 'Collections', 'layers'], ['stats', 'Profile', 'person']].map(([k, label, icon]) => {
            const on = tab === k;
            return (
              <Press key={k} ref={tref(k)} style={st.tab} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
                onPress={() => { if (on) return; haptic.tap(); nav(() => setTab(k)); }}>
                <View style={[st.tabPill, on && { backgroundColor: c.accentSoft }]}>
                  <Icon name={icon} filled={on} color={on ? c.accent : c.muted} size={23} />
                </View>
                <Text style={[st.tabText, on && { color: c.accent, fontFamily: HEAVY }]}>{label}</Text>
              </Press>
            );
          })}
        </View>
      ) : null}

      {tour !== null && examFor === null && !typing ? (
        <TourOverlay step={tour} rect={tourRect} onNext={() => goTour(tour + 1)} onSkip={endTour} c={c} insets={insets} />
      ) : null}

      <AddSheet visible={adding} onClose={() => setAdding(false)} onAdd={addVerse} translation={translation}
        folderName={folder ? folder.name : ''} c={c} st={st} toastMsg={toastMsg} />
      {/* iOS can't show the collection sheet while the profile page is still closing. */}
      <ProfileScreen page={profilePage} onClose={() => setProfilePage(null)} c={c}
        onSignOut={signOutHere} onAccountDeleted={() => { setProfilePage(null); clearPhone(); }}
        onOpenCollection={(item) => { setProfilePage(null); setTimeout(() => { player.stop(); setOpen(null); setFi(null); setTab('library'); setShown((x) => ({ n: x.n + 1, item })); }, 450); }} />
      <SettingsSheet visible={settings} onClose={() => setSettings(false)} c={c} st={st} toastMsg={toastMsg}
        reader={reader} rate={rate} voice={voice} translation={translation}
        onTranslation={(t) => { setTranslation(t); storage.set('translation', t); }}
        onReader={(v) => { setReader(v); storage.set('reader', v); }}
        onRate={(v) => { setRate(v); storage.set('rate', v); }}
        onVoice={(v) => { setVoice(v); storage.set('voice', v); }}
        onReplay={() => { setSettings(false); player.stop(); endTour(); setFi(null); setOpen(null); setTab('verses'); setIntro('onboarding'); }} />
      <NameModal naming={naming} folders={folders} onCancel={() => setNaming(null)} onSave={saveName} canShare={!!uid} canFeature={!!(uid && account.user.trusted)}
        onDelete={deleteFolder} toast={toast} c={c} st={st} toastMsg={toastMsg} />
      <Sheet c={c} show={menuFor !== null && !!folder && !!verses[menuFor]} onClose={() => setMenuFor(null)}
        onHidden={() => { const n = afterMenu.current; afterMenu.current = null; if (n) setNaming(n); }}>
        {menuFor !== null && verses[menuFor] ? (() => {
          const v = verses[menuFor];
          // Only your own collections can take the verse; someone else's can't be changed.
          const mine = folders.map((f, k) => ({ f, k })).filter(({ f, k }) => k !== fi && !f.lib);
          return menuPick === 'recite' ? reciteOptions(v, () => setMenuFor(null)) : menuPick === 'folders' ? (
            <View style={{ gap: SPACE.xs }}>
              <Text style={[st.emptyTitle, { marginBottom: SPACE.xs }]}>{v.ref}</Text>
              {mine.map(({ f, k }) => (
                <Button key={f.id} c={c} kind="secondary" icon="folder" title={f.name} onPress={() => addToFolder(k, v)} />
              ))}
              <Button c={c} kind="secondary" icon="plus" title="New collection"
                onPress={() => { afterMenu.current = { folder: null, carry: v }; setMenuFor(null); }} />
            </View>
          ) : (
            <View style={{ gap: SPACE.xs }}>
              <Text style={[st.emptyTitle, { marginBottom: SPACE.xs }]}>{v.ref}</Text>
              <Button c={c} kind="secondary" icon="exam" title="Recite" onPress={() => { haptic.tap(); player.stop(); setMenuPick('recite'); }} />
              <Button c={c} kind="secondary" icon="plus" title="Add to another collection" onPress={() => { haptic.tap(); setMenuPick('folders'); }} />
              {copy ? null : <Button c={c} kind="secondary" icon="x" title="Remove from collection" onPress={() => removeVerse(menuFor)} />}
            </View>
          );
        })() : null}
      </Sheet>
      <Sheet c={c} show={examFor !== null && !!folder && !!verses[examFor]} onClose={() => setExamFor(null)}>
        {examFor !== null && verses[examFor] ? reciteOptions(verses[examFor], () => setExamFor(null)) : null}
      </Sheet>
      <Sheet c={c} show={!!fresh && !playing && !typing && intro === null && tour === null && !between} onClose={nextBadge}>
        {fresh ? (<>
          <Celebration key={fresh.id} c={c} badge={fresh} index={shownRun + 1} total={shownRun + freshList.length}
            onShare={() => Share.share({ message: `I just earned “${fresh.name.replace(/\u00A0/g, ' ')}” in Stored Up. “I have stored up your word in my heart.” Psalm 119:11` }).catch(() => {})}
            onContinue={nextBadge} />
          <Confetti key={'c' + fresh.id} c={c} />
        </>) : null}
      </Sheet>
      <LevelUp c={c} level={level} points={summary.points}
        show={!fresh && level.n > levelSeen && !playing && !typing && intro === null && tour === null && !between} onClose={closeLevel}
        onShare={() => Share.share({ message: `I just reached Level ${level.n}, ${level.name}, in Stored Up. “I have stored up your word in my heart.” Psalm 119:11` }).catch(() => {})} />
      <TypeScreen c={c} verse={typing && !typing.speak ? typing.v : null} memorized={!!(typing && typing.was)} onClose={closeTyping}
        onFinish={recited} />
      <SpeakScreen c={c} verse={typing && typing.speak ? typing.v : null} onClose={closeTyping} onFinish={recited} />
      <Toast msg={toastMsg} st={st} />
    </View>
  );
}

// ---------- small pieces ----------
function FolderCard({ f, progress, onPress, c, st, cardRef }) {
  // Sections can overlap (John 3:16 and John 3:16-18); each verse counts once.
  const ids = [...new Set(f.verses.filter((v) => v.book).flatMap(idsOf))];
  const n = ids.length;
  const mem = ids.filter((id) => progress[id] && progress[id][1]).length;
  const heard = ids.filter((id) => progress[id] && progress[id][0]).length;
  const by = folderAuthor(f);
  return (
    <Press ref={cardRef} style={st.folder} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={`${f.name}${by ? `, by ${by.name}` : ''}. ${n ? `${n} ${n === 1 ? 'verse' : 'verses'}, ${mem} memorized, ${heard} heard` : 'No verses yet'}`}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.folderName} numberOfLines={1}>{f.name}</Text>
        <Text style={st.folderCount}>
          {n ? (<>
            {`${n}\u00A0${n === 1 ? 'verse' : 'verses'}`} · <Text style={mem ? { color: c.success } : null}>{`${mem}\u00A0memorized`}</Text> · <Text style={heard ? { color: c.gold } : null}>{`${heard}\u00A0heard`}</Text>
          </>) : 'No verses yet'}
        </Text>
        {n ? <View style={{ marginTop: SPACE.xs, maxWidth: 240 }}><Bar c={c} frac={mem / n} color={c.successFill} height={6} /></View> : null}
      </View>
      {by ? (
        <View style={{ alignItems: 'center', width: 72 }}>
          <Avatar c={c} user={by} size={40} />
          <Text style={[TYPE.caption, { color: c.muted, fontSize: 12, marginTop: 4 }]} numberOfLines={1}>{by.name}</Text>
        </View>
      ) : <Icon name="chev" color={c.faint} size={18} />}
    </Press>
  );
}

function Toast({ msg, st }) {
  return (
    <Fade show={!!msg} style={st.toastWrap} pointerEvents="none">
      <View style={st.toast}><Text style={st.toastText}>{msg}</Text></View>
    </Fade>
  );
}

function Seg({ value, onChange, options, st, style }) {
  return (
    <View style={[st.seg, style]}>
      {options.map(([k, label]) => (
        <Press key={k} style={[st.segBtn, value === k && st.segOn]} onPress={() => { haptic.tap(); onChange(k); }}
          accessibilityRole="button" accessibilityState={{ selected: value === k }}>
          <Text style={[st.segText, value === k && st.segTextOn]}>{label}</Text>
        </Press>
      ))}
    </View>
  );
}

// Verse text with small gold verse numbers.
function VerseText({ text, style, c }) {
  return (
    <Text style={style}>
      {parts(text).map((p, i) => (p.num
        ? <Text key={i} style={{ color: c.gold, fontFamily: BODY }}>{superscript(p.num)}{' '}</Text>
        : p.text))}
    </Text>
  );
}

// The full-screen gold reference. Sized so it looks the same from verse to verse:
// the verse numbers are sized as if they were a typical range ("88–88"), so a single
// verse isn't blown up, and the book line stays a bit smaller than the numbers.
const SAMPLE = '88–88';
function BigRef({ lines, c }) {
  const [l1, l2] = lines;
  const [box, setBox] = useState(null);
  const [widths, setWidths] = useState({});
  const need = [...new Set([l1, l2, SAMPLE])];
  let s1 = 0, s2 = 0;
  if (box && need.every((t) => widths[t])) {
    const W = box.width - 8, H = box.height - 8;
    const fit = (t) => (100 * W) / widths[t];
    s2 = Math.min(fit(SAMPLE), fit(l2));
    s1 = Math.min(fit(l1), s2 * 0.72);
    const total = (s1 + s2) * 1.12;
    if (total > H) { const k = H / total; s1 *= k; s2 *= k; }
    s1 = Math.floor(s1); s2 = Math.floor(s2);
  }
  const big = (size) => ({
    fontFamily: SERIF_M, color: c.gold, fontSize: size, lineHeight: size * 1.12, letterSpacing: -0.01 * size,
    textAlign: 'center', fontVariant: ['lining-nums'],
  });
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}
      onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 9000, opacity: 0 }} pointerEvents="none">
        {need.map((t) => (
          <Text key={t} numberOfLines={1} style={[big(100), { alignSelf: 'flex-start' }]}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              setWidths((p) => (p[t] === w ? p : { ...p, [t]: w }));
            }}>{t}</Text>
        ))}
      </View>
      {s1 > 0 ? (<>
        <Text numberOfLines={1} style={big(s1)}>{l1}</Text>
        <Text numberOfLines={1} style={big(s2)}>{l2}</Text>
      </>) : null}
    </View>
  );
}

function SheetTop({ title, onLeft, icon, c, st }) {
  return (
    <View style={st.sheetTop}>
      <Press style={st.iconbtn} onPress={onLeft} accessibilityLabel={icon === 'x' ? 'Close' : 'Back'}>
        <Icon name={icon} color={c.ink} />
      </Press>
      <Text style={st.sheetTitle} numberOfLines={1}>{title}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
}

// ---------- add a verse: book list, then chapter / verse picker ----------
function AddSheet({ visible, onClose, onAdd, translation, folderName, c, st, toastMsg }) {
  const insets = useSafeAreaInsets();
  const [book, setBook] = useState(null);     // index into BOOKS, or null while choosing a book
  const [chap, setChap] = useState(1);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [choosing, setChoosing] = useState(null);   // null | 'chap' | 'from' | 'to'
  const [preview, setPreview] = useState({ state: 'idle' });
  const reqId = useRef(0);

  useEffect(() => { if (visible) { setBook(null); setChoosing(null); } }, [visible]);

  const pick = book === null ? null
    : (() => { const v = { book: BOOKS[book][0], chap, from, to }; v.ref = refText(v); return v; })();
  const ref = pick ? pick.ref : '';

  useEffect(() => {
    if (!visible || book === null) return;
    const id = ++reqId.current;
    const v = { book: BOOKS[book][0], chap, from, to };
    v.ref = refText(v);
    setPreview({ state: 'loading' });
    v.tr = translation;
    TRANSLATIONS[translation].fetchText(v).then(
      (text) => { if (id === reqId.current) setPreview({ state: 'ok', verse: { ...v, text } }); },
      (e) => {
        if (id !== reqId.current) return;
        setPreview({
          state: 'err',
          msg: e.message === 'key' ? 'The ESV service did not accept the app\'s key. Please try again later.'
            : e.message === 'nokey' ? 'Adding verses is not set up in this copy of the app yet.'
            : e.message === 'busy' ? 'The ESV service is busy right now. Please try again in a few minutes.'
            : e.message === 'empty' ? 'No text came back for this passage.'
              : 'Could not reach the ESV service. Check your internet connection and try again.',
        });
      });
  }, [visible, book, chap, from, to, translation]);

  const chooseBook = (i) => { setBook(i); setChap(1); setFrom(1); setTo(1); };
  const max = book === null ? 0
    : choosing === 'chap' ? BOOKS[book][1].length : BOOKS[book][1][chap - 1];
  const choose = (n) => {
    if (choosing === 'chap') { setChap(n); setFrom(1); setTo(1); }
    else if (choosing === 'from') { setFrom(n); if (to < n) setTo(n); }
    else { setTo(n); if (from > n) setFrom(n); }
    setChoosing(null);
  };
  const field = (label, value, which) => (
    <View style={{ flex: 1 }}>
      <Text style={st.label}>{label}</Text>
      <Press style={st.select} onPress={() => setChoosing(which)}>
        <Text style={st.selectText}>{value}</Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chev" color={c.muted} size={16} /></View>
      </Press>
    </View>
  );

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[st.sheet, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {book === null ? (<>
          <SheetTop title="Books" icon="x" onLeft={onClose} c={c} st={st} />
          <ScrollView contentContainerStyle={st.sheetBody}>
            {[['Old Testament', BOOKS.slice(0, NT_START), 0], ['New Testament', BOOKS.slice(NT_START), NT_START]].map(([title, list, off]) => (
              <View key={title}>
                <Text style={st.testament}>{title}</Text>
                <View style={st.group}>
                  {list.map((b, k) => (
                    <Press key={b[0]} style={[st.book, k === list.length - 1 && { borderBottomWidth: 0 }]} onPress={() => chooseBook(off + k)}>
                      <Text style={st.bookName}>{b[0]}</Text>
                      <Text style={st.bookCount}>{b[1].length} {b[1].length === 1 ? 'chapter' : 'chapters'}</Text>
                    </Press>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </>) : (<>
          <SheetTop title={BOOKS[book][0]} icon="back" onLeft={() => setBook(null)} c={c} st={st} />
          <ScrollView contentContainerStyle={st.sheetBody}>
            {field('Chapter', chap, 'chap')}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
              {field('Verse', from, 'from')}
              <Text style={st.toWord}>to</Text>
              {field('Through', to, 'to')}
            </View>
            <View style={st.preview}>
              <Text style={st.previewRef}>{ref}</Text>
              {preview.state === 'ok' ? <VerseText text={preview.verse.text} style={st.previewTxt} c={c} />
                : preview.state === 'err' ? <Text style={st.previewErr}>{preview.msg}</Text>
                  : <Text style={st.previewMsg}>Loading…</Text>}
            </View>
            <Press disabled={preview.state !== 'ok'} style={[st.primary, preview.state !== 'ok' && { opacity: 0.4 }]}
              onPress={() => onAdd(preview.verse)}>
              <Text style={st.primaryText} numberOfLines={1}>Add to {folderName}</Text>
            </Press>
          </ScrollView>
          {choosing ? (
            <View style={[st.chooser, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              <SheetTop icon="x" onLeft={() => setChoosing(null)} c={c} st={st}
                title={choosing === 'chap' ? 'Chapter' : choosing === 'from' ? 'Verse' : 'Through verse'} />
              <ScrollView contentContainerStyle={[st.sheetBody, st.grid]}>
                {Array.from({ length: max }, (_, k) => k + 1).map((n) => {
                  const on = n === (choosing === 'chap' ? chap : choosing === 'from' ? from : to);
                  return (
                    <Press key={n} style={[st.cell, on && { backgroundColor: c.accent, borderColor: c.accent }]}
                      onPress={() => choose(n)}>
                      <Text style={[st.cellText, on && { color: c.accentInk }]}>{n}</Text>
                    </Press>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </>)}
        <Toast msg={toastMsg} st={st} />
      </View>
    </Modal>
  );
}

// ---------- settings ----------
function SettingsSheet({ visible, onClose, c, st, toastMsg, reader, rate, voice, onReader, onRate, onVoice, onReplay, translation, onTranslation }) {
  const insets = useSafeAreaInsets();
  const [voices, setVoices] = useState([]);
  const [showVoices, setShowVoices] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setShowVoices(false);
    Promise.resolve(Speech.getAvailableVoicesAsync()).then((all) => {
      setVoices((all || []).filter((v) => /^en/i.test(v.language)).sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(() => {});
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = voices.find((v) => v.identifier === voice);
  const voiceLabel = (v) => `${v.name} (${v.language}${v.quality === 'Enhanced' ? ', enhanced' : ''})`;
  const voiceRow = (id, label) => (
    <Press key={id || 'default'} style={st.book} onPress={() => { onVoice(id); setShowVoices(false); }}>
      <Text style={[st.voiceName, id === voice && { color: c.accent, fontFamily: HEAVY }]}>{label}</Text>
    </Press>
  );
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[st.sheet, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <SheetTop title="Settings" icon="x" onLeft={onClose} c={c} st={st} />
        <ScrollView contentContainerStyle={st.sheetBody} keyboardShouldPersistTaps="handled">
          <Text style={st.label}>Translation</Text>
          <View style={st.group}>
          {translationList.map((t, k) => (
            <Press key={t.id} style={[st.book, k === translationList.length - 1 && { borderBottomWidth: 0 }]} onPress={() => onTranslation(t.id)}>
              <Text style={[st.voiceName, t.id === translation && { color: c.accent, fontFamily: HEAVY }]}>
                {t.name} ({t.id})
              </Text>
              {t.id === translation ? <Icon name="check" color={c.accent} size={18} /> : null}
            </Press>
          ))}
          </View>

          <Text style={st.label}>Who reads the verses</Text>
          <Seg st={st} value={reader} onChange={onReader} options={[['esv', 'ESV recording'], ['tts', 'Phone voice']]} style={{ marginBottom: 0 }} />

          <Text style={st.label}>Phone voice speed</Text>
          <Seg st={st} value={rate} onChange={onRate} options={[['0.75', 'Slow'], ['0.9', 'Normal'], ['1.05', 'Faster']]} style={{ marginBottom: 0 }} />

          <Text style={st.label}>Voice</Text>
          <Press style={st.select} onPress={() => setShowVoices(!showVoices)}>
            <Text style={st.selectText} numberOfLines={1}>{current ? voiceLabel(current) : 'Phone default'}</Text>
            <View style={{ transform: [{ rotate: showVoices ? '-90deg' : '90deg' }] }}>
              <Icon name="chev" color={c.muted} size={16} />
            </View>
          </Press>
          {showVoices ? (
            <View style={[st.group, { marginTop: SPACE.xs }]}>
              {voiceRow('', 'Phone default')}
              {voices.map((v) => voiceRow(v.identifier, voiceLabel(v)))}
            </View>
          ) : null}
          <Press style={[st.ghost, { marginTop: SPACE.xxl }]} onPress={onReplay}>
            <Text style={st.ghostText}>Replay the introduction</Text>
          </Press>
        </ScrollView>
        <Toast msg={toastMsg} st={st} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- name / rename / delete a folder ----------
function NameModal({ naming, folders, onCancel, onSave, onDelete, toast, canShare, canFeature, c, st, toastMsg }) {
  const target = naming && naming.folder !== null ? folders[naming.folder] : null;
  const [name, setName] = useState('');
  const [armed, setArmed] = useState(false);
  const [pub, setPub] = useState(false);
  const [feat, setFeat] = useState(false);
  useEffect(() => {
    if (!naming) return;
    setName(target ? target.name : ''); setPub(!!(target && target.public)); setFeat(!!(target && target.public && target.featured)); setArmed(false);
  }, [naming]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    const n = name.trim();
    if (!n) { toast('Type a name for the collection'); return; }
    const p = canShare ? pub : !!(target && target.public);
    // Only a trusted account can feature; anyone else keeps whatever it was.
    onSave(n, p, p && (canFeature ? feat : !!(target && target.featured)));
  };
  const n = target ? target.verses.length : 0;
  return (
    <Modal visible={!!naming} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.modal}>
        <Press style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={st.modalBox}>
          <Text style={st.modalTitle}>{!target ? 'New collection' : canShare ? 'Edit collection' : 'Rename collection'}</Text>
          <TextInput style={st.input} value={name} onChangeText={setName} maxLength={40} autoFocus
            placeholder="Collection name" placeholderTextColor={c.muted} returnKeyType="done" onSubmitEditing={save} />
          {canShare ? (
            <View style={st.switchRow}>
              <Text style={[st.switchText, { flex: 1 }]}>Public</Text>
              <Switch value={pub} onValueChange={(v) => { haptic.tap(); setPub(v); if (!v) setFeat(false); }} accessibilityLabel="Public"
                trackColor={{ true: c.accent }} style={st.switch} />
            </View>
          ) : null}
          {canShare && canFeature && pub ? (
            <View style={st.switchRow}>
              <Text style={[st.switchText, { flex: 1 }]}>Featured</Text>
              <Switch value={feat} onValueChange={(v) => { haptic.tap(); setFeat(v); }} accessibilityLabel="Featured"
                trackColor={{ true: c.accent }} style={st.switch} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Press style={[st.ghost, { flex: 1 }]} onPress={onCancel}><Text style={st.ghostText}>Cancel</Text></Press>
            <Press style={[st.primary, { flex: 1, marginTop: 0 }]} onPress={save}><Text style={st.primaryText}>Save</Text></Press>
          </View>
          {target ? (
            <Press style={st.danger} onPress={() => (armed ? onDelete() : setArmed(true))}>
              <Text style={st.dangerText}>
                {!armed ? 'Delete this collection'
                  : n ? `Tap again to delete it and its ${n} ${n === 1 ? 'section' : 'sections'}` : 'Tap again to delete'}
              </Text>
            </Press>
          ) : null}
        </View>
        <Toast msg={toastMsg} st={st} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- styles ----------
// Everything here comes from the theme tokens (see DESIGN.md).
const WIDE = { width: '100%', maxWidth: 560, alignSelf: 'center' };

function makeStyles(c) {
  const card = cardStyle(c);
  const field = { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: RADII.inner, minHeight: 52 };
  return StyleSheet.create({
    wrap: { ...WIDE, paddingHorizontal: MARGIN },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: SPACE.m, paddingBottom: SPACE.l, gap: SPACE.xs },
    h1: { ...TYPE.display, color: c.ink },
    iconbtn: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
    points: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: SPACE.s, borderRadius: RADII.pill, backgroundColor: c.goldSoft },
    pointsText: { ...TYPE.label, ...TYPE.num, color: c.gold },
    sectionTitle: { ...TYPE.section, color: c.ink, marginBottom: SPACE.s },

    seg: { flexDirection: 'row', backgroundColor: c.soft, borderRadius: RADII.inner, padding: 4, marginBottom: SPACE.l },
    segBtn: { flex: 1, minHeight: 40, borderRadius: RADII.inner - 3, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xs },
    segOn: { backgroundColor: c.scheme === 'dark' ? c.line : c.surface, ...shadow(c) },
    segText: { ...TYPE.label, color: c.muted },
    segTextOn: { color: c.ink, fontFamily: HEAVY },
    hint: { ...TYPE.body, color: c.muted, marginBottom: SPACE.s },

    folder: { ...card, flexDirection: 'row', alignItems: 'center', gap: SPACE.m, padding: SPACE.l, marginBottom: SPACE.s },
    folderName: { ...TYPE.title, color: c.ink },
    folderCount: { ...TYPE.label, ...TYPE.num, color: c.muted },

    verse: { ...card, marginBottom: SPACE.s, flexDirection: 'row', alignItems: 'center', paddingRight: SPACE.xs },
    verseMain: { flex: 1, minHeight: 64, paddingVertical: SPACE.xs, paddingLeft: SPACE.l, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
    verseRef: { fontFamily: SERIF_M, fontSize: 22, lineHeight: 28, color: c.ink, flexShrink: 1 },
    verseMem: { ...TYPE.label, color: c.success, marginTop: 1 },
    paraBtn: { width: 38, height: 38, borderRadius: 19, marginRight: SPACE.s, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.border },
    empty: { ...TYPE.body, color: c.muted, textAlign: 'center' },
    emptyCard: { ...card, alignItems: 'center', paddingVertical: SPACE.xxl, paddingHorizontal: SPACE.xl, marginBottom: SPACE.s, gap: SPACE.xs },
    emptyTitle: { ...TYPE.title, color: c.ink, textAlign: 'center' },
    foot: { ...TYPE.caption, fontSize: 11.5, lineHeight: 17, color: c.muted, marginTop: SPACE.xxl },
    footLink: { textDecorationLine: 'underline' },

    tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', overflow: 'hidden', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingTop: 6 },
    tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 52, justifyContent: 'center' },
    tabPill: { width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    tabText: { fontFamily: BOLD, fontSize: 11.5, color: c.muted },


    now: { ...StyleSheet.absoluteFill, backgroundColor: c.bg, paddingTop: SPACE.l, paddingHorizontal: SPACE.xl },
    nowText: { ...WIDE, flexGrow: 1, justifyContent: 'center', paddingVertical: SPACE.l },
    bigref: { marginBottom: SPACE.xl, paddingBottom: SPACE.m, borderBottomWidth: 1, borderBottomColor: c.line },
    bigrefBook: { fontFamily: SERIF_M, fontSize: 40, lineHeight: 46, color: c.ink },
    bigrefVerses: { fontFamily: SERIF_M, fontSize: 40, lineHeight: 46, color: c.gold, fontVariant: ['lining-nums'] },
    bigtxt: { fontFamily: SERIF, fontSize: 25, lineHeight: 37, color: c.ink },
    nowBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: SPACE.s, marginHorizontal: MARGIN - SPACE.xl },
    round: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
    roundOn: { backgroundColor: c.accent, borderColor: c.accent },
    recite: { flex: 1, maxWidth: 160, height: 56, borderRadius: 28, marginHorizontal: SPACE.m, flexDirection: 'row', gap: SPACE.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
    reciteText: { ...TYPE.bodyStrong, fontSize: 17, color: c.ink },

    sheet: { flex: 1, backgroundColor: c.bg },
    sheetTop: { ...WIDE, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SPACE.s, paddingTop: SPACE.s, paddingBottom: SPACE.xs },
    sheetTitle: { flex: 1, ...TYPE.title, color: c.ink, textAlign: 'center' },
    sheetBody: { ...WIDE, paddingHorizontal: MARGIN, paddingBottom: SPACE.xxl },
    group: { ...card, paddingHorizontal: SPACE.m, paddingVertical: SPACE.xxs },
    testament: { ...TYPE.label, color: c.muted, marginTop: SPACE.xl, marginBottom: SPACE.xs },
    book: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line, minHeight: 52, paddingVertical: SPACE.s, gap: SPACE.s },
    bookName: { fontFamily: SERIF, fontSize: 20, color: c.ink },
    bookCount: { ...TYPE.caption, ...TYPE.num, color: c.muted },
    voiceName: { ...TYPE.body, color: c.ink, flex: 1 },
    label: { ...TYPE.label, color: c.muted, marginTop: SPACE.xl, marginBottom: SPACE.xs },
    select: { ...field, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.xs, paddingHorizontal: SPACE.m },
    selectText: { ...TYPE.body, ...TYPE.num, fontSize: 17, color: c.ink, flex: 1 },
    input: { ...field, ...TYPE.body, fontSize: 17, paddingHorizontal: SPACE.m, color: c.ink },
    switchRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginTop: SPACE.s },
    // iOS 26 draws the switch higher than the box it reports, so it is nudged down to line up with its label.
    switch: Platform.OS === 'ios' ? { marginTop: 10 } : null,
    switchText: { ...TYPE.body, fontSize: 17, lineHeight: 22, color: c.ink },
    toWord: { ...TYPE.body, color: c.muted, paddingBottom: 15 },
    preview: { ...card, padding: SPACE.l, marginTop: SPACE.xl, minHeight: 90 },
    previewRef: { ...TYPE.label, color: c.muted, marginBottom: 6 },
    previewTxt: { fontFamily: SERIF, fontSize: 21, lineHeight: 31, color: c.ink },
    previewMsg: { ...TYPE.body, color: c.muted },
    previewErr: { ...TYPE.body, color: c.danger },
    primary: { backgroundColor: c.accent, borderRadius: RADII.inner, minHeight: 52, paddingHorizontal: SPACE.l, marginTop: SPACE.m, alignItems: 'center', justifyContent: 'center' },
    primaryText: { ...TYPE.bodyStrong, fontSize: 16, color: c.accentInk },
    note: { ...TYPE.body, color: c.muted },
    chooser: { ...StyleSheet.absoluteFill, backgroundColor: c.bg },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, paddingTop: SPACE.xs },
    cell: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: RADII.inner, width: '18%', flexGrow: 1, maxWidth: '18.5%', minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    cellText: { fontFamily: SERIF, fontSize: 19, color: c.ink, fontVariant: ['lining-nums', 'tabular-nums'] },

    modal: { flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: SPACE.xl },
    modalBox: { ...card, padding: SPACE.xl, width: '100%', maxWidth: 380, shadowOpacity: c.scheme === 'dark' ? 0.5 : 0.16, shadowRadius: 30, elevation: 10 },
    modalTitle: { ...TYPE.title, color: c.ink, marginBottom: SPACE.m },
    ghost: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: RADII.inner, minHeight: 52, paddingHorizontal: SPACE.l, alignItems: 'center', justifyContent: 'center' },
    ghostText: { ...TYPE.bodyStrong, fontSize: 16, color: c.ink },
    danger: { marginTop: SPACE.s, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
    dangerText: { ...TYPE.bodyStrong, fontSize: 14.5, color: c.danger, textAlign: 'center' },
    toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', paddingHorizontal: MARGIN },
    toast: { backgroundColor: c.ink, paddingVertical: SPACE.s, paddingHorizontal: SPACE.l, borderRadius: RADII.pill, ...shadow(c) },
    toastText: { ...TYPE.label, color: c.bg, textAlign: 'center' },
  });
}
