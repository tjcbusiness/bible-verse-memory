import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { SourceSerif4_400Regular } from '@expo-google-fonts/source-serif-4/400Regular';
import { SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4/600SemiBold';
import { useFonts } from 'expo-font';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  useColorScheme, View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import BibleScreen from './src/BibleScreen';
import { BOOKS, NT_START } from './src/books';
import { parts, refLines, refText, superscript, verseCount } from './src/esv';
import Onboarding, { FIRST_VERSE } from './src/Onboarding';
import * as player from './src/player';
import { addListen, idsOf, sectionMemorized, setMemorized, summarize } from './src/progress';
import StatsScreen from './src/StatsScreen';
import * as storage from './src/storage';
import { TRANSLATIONS, translationList, DEFAULT_TRANSLATION } from './src/translations';
import { DARK, Icon, LIGHT, SANS, SANS_B, SANS_M, SERIF, SERIF_B } from './src/theme';

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, SourceSerif4_400Regular, SourceSerif4_600SemiBold,
  });
  const [data, setData] = useState(null);
  useEffect(() => { storage.loadAll().then(setData); }, []);
  const c = useColorScheme() === 'dark' ? DARK : LIGHT;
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
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [reader, setReader] = useState(initial.reader);
  const [rate, setRate] = useState(initial.rate);
  const [voice, setVoice] = useState(initial.voice);
  const [translation, setTranslation] = useState(TRANSLATIONS[initial.translation] ? initial.translation : DEFAULT_TRANSLATION);
  const [fi, setFi] = useState(null);            // index of the open folder, or null on the folder list
  const [tab, setTab] = useState('verses');      // 'verses' | 'bible' | 'stats'
  const [progress, setProgressState] = useState(initial.progress);
  const progressRef = useRef(initial.progress);
  const setProgress = (next) => { progressRef.current = next; setProgressState(next); storage.set('progress', next); };
  const summary = useMemo(() => summarize(progress), [progress]);
  const [intro, setIntro] = useState(initial.onboarded ? null : 'onboarding');   // 'onboarding' | tour step number | null
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);
  const [naming, setNaming] = useState(null);    // null | { folder: index or null for a new one }
  const [nowView, setNowView] = useState('ref');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);
  const delTimer = useRef(null);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);
  useEffect(() => { player.setToaster(toast); }, [toast]);

  const play = useSyncExternalStore(player.subscribe, player.getState);
  const folder = fi === null ? null : folders[fi];

  const saveFolders = (next) => { setFolders(next); storage.set('folders', next); };
  const patchFolder = (patch) => {
    const next = folders.map((f, i) => (i === fi ? { ...f, ...patch } : f));
    saveFolders(next);
    return next[fi];
  };
  const startPlaying = (f) => {
    setNowView('ref');
    player.start({
      verses: f.verses, mode: f.mode || 'one', selected: f.selected || 0, reader, rate, voice,
      onHeard: (v) => setProgress(addListen(progressRef.current, v)),   // count each full reading
    });
  };

  const openFolder = (i) => { player.stop(); setFi(i); setPendingDelete(null); };
  const goHome = () => { player.stop(); setFi(null); };

  const setMode = (m) => {
    if (folder.mode === m) return;
    const was = play.playing;
    player.stop();
    const f = patchFolder({ mode: m });
    if (was) startPlaying(f);
  };
  const tapSection = (i) => {
    const was = play.playing;
    const f = patchFolder({ mode: 'one', selected: i });
    if (was) { player.stop(); startPlaying(f); }
  };
  const toggleMemorized = (ids, on) => setProgress(setMemorized(progressRef.current, ids, on));
  const tapDelete = (i) => {
    clearTimeout(delTimer.current);
    if (pendingDelete === i) {
      player.stop();
      const verses = folder.verses.filter((_, k) => k !== i);
      let selected = folder.selected || 0;
      if (selected >= i && selected > 0) selected--;
      patchFolder({ verses, selected });
      setPendingDelete(null); toast('Removed');
    } else {
      setPendingDelete(i); toast('Tap × again to remove');
      delTimer.current = setTimeout(() => setPendingDelete(null), 3000);
    }
  };
  const addVerse = (v) => {
    if (verseCount(folders) + (v.to - v.from + 1) > 500) { toast('That would be over 500 saved verses, the ESV limit.'); return; }
    if (folder.verses.some((x) => x.ref === v.ref)) { toast('Already in this folder'); return; }
    const verses = [...folder.verses, v];
    patchFolder({ verses, selected: verses.length - 1 });
    setAdding(false); toast('Added ' + v.ref);
  };
  const saveName = (name) => {
    if (naming.folder === null) {
      const next = [...folders, { id: 'f' + Date.now(), name, verses: [], mode: 'one', selected: 0 }];
      saveFolders(next); setNaming(null); openFolder(next.length - 1);
    } else {
      patchFolder({ name }); setNaming(null); toast('Renamed');
    }
  };
  const deleteFolder = () => {
    player.stop();
    const next = folders.filter((_, i) => i !== naming.folder);
    setFi(null); setNaming(null); saveFolders(next); toast('Folder deleted');
  };

  const verses = folder ? folder.verses : [];
  const mode = folder ? folder.mode || 'one' : 'one';
  const selected = folder && (folder.selected || 0) < verses.length ? folder.selected || 0 : 0;
  const nowVerse = play.playing && folder ? verses[play.nowIdx] : null;
  const tabPad = (typeof intro === 'number' ? 250 : 96) + insets.bottom;

  // ---------- introduction and tour ----------
  const heardFirst = (v) => setProgress(addListen(progressRef.current, v));
  const playFirst = () => player.start({
    verses: [FIRST_VERSE], mode: 'one', selected: 0, reader, rate, voice, onHeard: heardFirst,
  });
  const firstMemorized = () => {
    toggleMemorized(idsOf(FIRST_VERSE), true);
    if (folders.some((f) => f.verses.some((v) => v.ref === FIRST_VERSE.ref))) return;
    saveFolders(folders.length
      ? folders.map((f, i) => (i === 0 ? { ...f, verses: [...f.verses, FIRST_VERSE] } : f))
      : [{ id: 'f' + Date.now(), name: 'First verses', verses: [FIRST_VERSE], mode: 'one', selected: 0 }]);
  };
  const endIntro = () => { player.stop(); storage.set('onboarded', true); };
  const firstFolder = (folders.find((f) => f.verses.some((v) => v.ref === FIRST_VERSE.ref)) || folders[0] || {}).name;
  const TOUR = [
    { tab: 'stats', title: 'Your progress', text: 'Psalm 119:11 already counts here: 1 verse memorized and your first points. Scroll down to see how many times you\'ve heard it.' },
    { tab: 'bible', title: 'The whole Bible', text: 'Every verse is here. Verse 11 is gold because you memorized it, and the small number is how many times you\'ve heard it.' },
    { tab: 'verses', title: 'Your verses', text: `Verses live in folders. Psalm 119:11 is in “${firstFolder}.” Open a folder and press Play to hear a passage on repeat.` },
    { tab: 'verses', title: 'Adding more', text: 'To add more verses you need a free ESV key. Tap the gear at the top right and paste it into Settings.' },
  ];
  const tourGo = (n) => {
    if (n >= TOUR.length) { setIntro(null); setTab('verses'); return; }
    setFi(null); setTab(TOUR[n].tab); setIntro(n);
  };

  if (intro === 'onboarding') {
    return (
      <Onboarding progress={progress} c={c} onPlay={playFirst} onMemorized={firstMemorized}
        onFinish={() => { endIntro(); tourGo(0); }}
        onSkip={() => { endIntro(); setIntro(null); }} />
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
      {!folder && tab === 'stats' ? (
        <StatsScreen progress={progress} summary={summary} c={c} st={st} Seg={Seg} bottomPad={tabPad} />
      ) : !folder && tab === 'bible' ? (
        <BibleScreen key={intro === 1 ? 'tour' : 'bible'} initialBook={intro === 1 ? 18 : null} initialChap={intro === 1 ? 119 : null}
          progress={progress} summary={summary} onToggle={toggleMemorized} c={c} st={st} bottomPad={tabPad} />
      ) : !folder ? (
        <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: tabPad }]}>
          <View style={st.header}>
            <Text style={[st.h1, { flex: 1 }]}>Stored Up</Text>
            <Pressable style={st.pointsPill} onPress={() => setTab('stats')} accessibilityLabel="Points">
              <Text style={st.pointsPillText}>{summary.points.toLocaleString('en-US')} pts</Text>
            </Pressable>
            <Pressable style={st.iconbtn} onPress={() => setSettings(true)} accessibilityLabel="Settings">
              <Icon name="gear" color={c.ink} />
            </Pressable>
          </View>
          {folders.length ? folders.map((f, i) => (
            <Pressable key={f.id} style={st.folder} onPress={() => openFolder(i)}>
              <View style={st.folderIc}><Icon name="folder" color={c.accent} size={22} /></View>
              <View style={{ flex: 1 }}>
                <Text style={st.folderName} numberOfLines={1}>{f.name}</Text>
                <Text style={st.folderCount}>{f.verses.length} {f.verses.length === 1 ? 'section' : 'sections'}</Text>
              </View>
              <Icon name="chev" color={c.muted} size={18} />
            </Pressable>
          )) : <Text style={st.empty}>No folders yet.</Text>}
          <Pressable style={st.addbtn} onPress={() => setNaming({ folder: null })}>
            <Text style={st.addbtnText}>+ New folder</Text>
          </Pressable>
          {footer}
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: 130 + insets.bottom }]}>
            <View style={st.header}>
              <Pressable style={[st.iconbtn, { marginLeft: -8 }]} onPress={goHome} accessibilityLabel="All folders">
                <Icon name="back" color={c.ink} />
              </Pressable>
              <Text style={[st.h1, { flex: 1, fontSize: 24 }]} numberOfLines={1}>{folder.name}</Text>
              <Pressable style={st.iconbtn} onPress={() => setNaming({ folder: fi })} accessibilityLabel="Rename folder">
                <Icon name="pencil" color={c.ink} />
              </Pressable>
            </View>
            <Seg c={c} st={st} value={mode} onChange={setMode}
              options={[['one', 'Repeat one'], ['all', 'Go through all']]} />
            {verses.length ? (
              <Text style={st.hint}>
                {mode === 'one' ? 'Tap a section to choose it. It will repeat until you stop.'
                  : 'Reads every section in this folder in order, then starts over.'}
              </Text>
            ) : null}
            {verses.length ? verses.map((v, i) => (
              <Pressable key={v.ref} onPress={() => tapSection(i)}
                style={[st.verse, mode === 'one' && i === selected && { borderColor: c.accent }]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.verseRef}>{v.ref}</Text>
                  <VerseText text={v.text} style={st.verseTxt} c={c} />
                  {(() => {
                    const done = sectionMemorized(progress, v);
                    return (
                      <Pressable hitSlop={6} style={[st.memPill, done && st.memPillOn]}
                        onPress={() => toggleMemorized(idsOf(v), !done)}>
                        <Text style={[st.memPillText, done && st.memPillTextOn]}>{done ? '✓ Memorized' : 'Mark memorized'}</Text>
                      </Pressable>
                    );
                  })()}
                </View>
                <Pressable style={st.iconbtn} hitSlop={6} onPress={() => tapDelete(i)} accessibilityLabel={'Remove ' + v.ref}>
                  <Icon name="x" color={pendingDelete === i ? c.danger : c.muted} />
                </Pressable>
              </Pressable>
            )) : (
              <Text style={st.empty}>This folder is empty.{'\n'}Add the first verses you want to memorize.</Text>
            )}
            <Pressable style={st.addbtn} onPress={() => {
              if (!apiKey) { toast('First, add your ESV key in Settings'); setSettings(true); return; }
              setAdding(true);
            }}>
              <Text style={st.addbtnText}>+ Add a verse</Text>
            </Pressable>
            {footer}
          </ScrollView>

          {nowVerse ? (
            <View style={[st.now, { paddingBottom: 110 + insets.bottom }]}>
              {nowView === 'ref' ? (
                <BigRef lines={refLines(nowVerse)} c={c} />
              ) : (
                <ScrollView contentContainerStyle={st.nowText}>
                  <View style={st.bigref}>
                    <Text style={st.bigrefBook}>{refLines(nowVerse)[0]}</Text>
                    <Text style={st.bigrefVerses}>{refLines(nowVerse, ' – ')[1]}</Text>
                  </View>
                  <VerseText text={nowVerse.text} style={st.bigtxt} c={c} />
                  <Text style={st.count}>
                    {mode === 'all' ? `Section ${play.nowIdx + 1} of ${verses.length}` : `Reading #${play.reps}`}
                  </Text>
                </ScrollView>
              )}
              <Pressable style={[st.viewbtn, { bottom: 98 + insets.bottom }]}
                onPress={() => setNowView(nowView === 'ref' ? 'text' : 'ref')}>
                <Icon name={nowView === 'ref' ? 'text' : 'book'} color={c.ink} size={16} />
                <Text style={st.viewbtnText}>{nowView === 'ref' ? 'Text' : 'Reference'}</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={[st.player, { paddingBottom: 18 + insets.bottom }]}>
            <Pressable disabled={!verses.length} style={[st.play, !verses.length && { opacity: 0.4 }]}
              onPress={() => (play.playing ? player.stop() : startPlaying({ ...folder, selected }))}>
              <Icon name={play.playing ? 'stop' : 'play'} color={c.accentInk} size={22} />
              <Text style={st.playText}>{play.playing ? 'Stop' : 'Play'}</Text>
            </Pressable>
          </View>
        </>
      )}

      {!folder ? (
        <View style={[st.tabbar, { paddingBottom: 8 + insets.bottom }]}>
          {[['verses', 'Verses', 'folder'], ['bible', 'Bible', 'book'], ['stats', 'Progress', 'text']].map(([k, label, icon]) => (
            <Pressable key={k} style={st.tab} onPress={() => setTab(k)} accessibilityLabel={label}>
              <Icon name={icon} color={tab === k ? c.accent : c.muted} size={22} />
              <Text style={[st.tabText, tab === k && { color: c.accent }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {typeof intro === 'number' && !folder ? (
        <View style={[st.coach, { bottom: 72 + insets.bottom }]}>
          <Text style={st.coachStep}>{intro + 1} of {TOUR.length}</Text>
          <Text style={st.coachTitle}>{TOUR[intro].title}</Text>
          <Text style={st.coachText}>{TOUR[intro].text}</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
            <Pressable style={[st.ghost, { flex: 1, padding: 11 }]} onPress={() => tourGo(TOUR.length)}>
              <Text style={st.ghostText}>Skip</Text>
            </Pressable>
            <Pressable style={[st.primary, { flex: 1, marginTop: 0, padding: 11 }]} onPress={() => tourGo(intro + 1)}>
              <Text style={st.primaryText}>{intro + 1 === TOUR.length ? 'Done' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <AddSheet visible={adding} onClose={() => setAdding(false)} onAdd={addVerse} apiKey={apiKey} translation={translation}
        folderName={folder ? folder.name : ''} c={c} st={st} toastMsg={toastMsg} />
      <SettingsSheet visible={settings} onClose={() => setSettings(false)} c={c} st={st} toastMsg={toastMsg}
        apiKey={apiKey} reader={reader} rate={rate} voice={voice} translation={translation}
        onTranslation={(t) => { setTranslation(t); storage.set('translation', t); }}
        onKey={(k) => { setApiKey(k); storage.setKey(k); toast(k ? 'Key saved' : 'Key cleared'); }}
        onReader={(v) => { setReader(v); storage.set('reader', v); }}
        onRate={(v) => { setRate(v); storage.set('rate', v); }}
        onVoice={(v) => { setVoice(v); storage.set('voice', v); }}
        onReplay={() => { setSettings(false); player.stop(); setFi(null); setTab('verses'); setIntro('onboarding'); }} />
      <NameModal naming={naming} folders={folders} onCancel={() => setNaming(null)} onSave={saveName}
        onDelete={deleteFolder} toast={toast} c={c} st={st} toastMsg={toastMsg} />
      <Toast msg={toastMsg} st={st} />
    </View>
  );
}

// ---------- small pieces ----------
function Toast({ msg, st }) {
  if (!msg) return null;
  return (
    <View style={st.toastWrap} pointerEvents="none">
      <View style={st.toast}><Text style={st.toastText}>{msg}</Text></View>
    </View>
  );
}

function Seg({ value, onChange, options, st }) {
  return (
    <View style={st.seg}>
      {options.map(([k, label]) => (
        <Pressable key={k} style={[st.segBtn, value === k && st.segOn]} onPress={() => onChange(k)}>
          <Text style={[st.segText, value === k && st.segTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Verse text with small gold verse numbers.
function VerseText({ text, style, c }) {
  return (
    <Text style={style}>
      {parts(text).map((p, i) => (p.num
        ? <Text key={i} style={{ color: c.accent, fontFamily: SANS_B }}>{superscript(p.num)}{' '}</Text>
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
    const total = (s1 + s2) * 1.08;
    if (total > H) { const k = H / total; s1 *= k; s2 *= k; }
    s1 = Math.floor(s1); s2 = Math.floor(s2);
  }
  const big = (size) => ({
    fontFamily: SERIF_B, color: c.accent, fontSize: size, lineHeight: size * 1.08, letterSpacing: -0.015 * size,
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
      <Pressable style={st.iconbtn} onPress={onLeft} accessibilityLabel={icon === 'x' ? 'Close' : 'Back'}>
        <Icon name={icon} color={c.ink} />
      </Pressable>
      <Text style={st.sheetTitle} numberOfLines={1}>{title}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
}

// ---------- add a verse: book list, then chapter / verse picker ----------
function AddSheet({ visible, onClose, onAdd, apiKey, translation, folderName, c, st, toastMsg }) {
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
    TRANSLATIONS[translation].fetchText(v, apiKey).then(
      (text) => { if (id === reqId.current) setPreview({ state: 'ok', verse: { ...v, text } }); },
      (e) => {
        if (id !== reqId.current) return;
        setPreview({
          state: 'err',
          msg: e.message === 'key' ? 'Your ESV key was not accepted. Check it in Settings.'
            : e.message === 'empty' ? 'No text came back for this passage.'
              : 'Could not reach the ESV service. Check your internet connection and try again.',
        });
      });
  }, [visible, book, chap, from, to, apiKey, translation]);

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
      <Pressable style={st.select} onPress={() => setChoosing(which)}>
        <Text style={st.selectText}>{value}</Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chev" color={c.muted} size={16} /></View>
      </Pressable>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[st.sheet, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        {book === null ? (<>
          <SheetTop title="Books" icon="x" onLeft={onClose} c={c} st={st} />
          <ScrollView contentContainerStyle={st.sheetBody}>
            {BOOKS.map((b, i) => (
              <View key={b[0]}>
                {i === 0 ? <Text style={st.testament}>Old Testament</Text> : null}
                {i === NT_START ? <Text style={st.testament}>New Testament</Text> : null}
                <Pressable style={st.book} onPress={() => chooseBook(i)}>
                  <Text style={st.bookName}>{b[0]}</Text>
                  <Text style={st.bookCount}>{b[1].length} {b[1].length === 1 ? 'chapter' : 'chapters'}</Text>
                </Pressable>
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
            <Pressable disabled={preview.state !== 'ok'} style={[st.primary, preview.state !== 'ok' && { opacity: 0.4 }]}
              onPress={() => onAdd(preview.verse)}>
              <Text style={st.primaryText} numberOfLines={1}>Add to {folderName}</Text>
            </Pressable>
          </ScrollView>
          {choosing ? (
            <View style={[st.chooser, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              <SheetTop icon="x" onLeft={() => setChoosing(null)} c={c} st={st}
                title={choosing === 'chap' ? 'Chapter' : choosing === 'from' ? 'Verse' : 'Through verse'} />
              <ScrollView contentContainerStyle={[st.sheetBody, st.grid]}>
                {Array.from({ length: max }, (_, k) => k + 1).map((n) => {
                  const on = n === (choosing === 'chap' ? chap : choosing === 'from' ? from : to);
                  return (
                    <Pressable key={n} style={[st.cell, on && { backgroundColor: c.accent, borderColor: c.accent }]}
                      onPress={() => choose(n)}>
                      <Text style={[st.cellText, on && { color: c.accentInk }]}>{n}</Text>
                    </Pressable>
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
function SettingsSheet({ visible, onClose, c, st, toastMsg, apiKey, reader, rate, voice, onKey, onReader, onRate, onVoice, onReplay, translation, onTranslation }) {
  const insets = useSafeAreaInsets();
  const [key, setKey] = useState(apiKey);
  const [voices, setVoices] = useState([]);
  const [showVoices, setShowVoices] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setKey(apiKey); setShowVoices(false);
    Promise.resolve(Speech.getAvailableVoicesAsync()).then((all) => {
      setVoices((all || []).filter((v) => /^en/i.test(v.language)).sort((a, b) => a.name.localeCompare(b.name)));
    }).catch(() => {});
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = voices.find((v) => v.identifier === voice);
  const voiceLabel = (v) => `${v.name} (${v.language}${v.quality === 'Enhanced' ? ', enhanced' : ''})`;
  const voiceRow = (id, label) => (
    <Pressable key={id || 'default'} style={st.book} onPress={() => { onVoice(id); setShowVoices(false); }}>
      <Text style={[st.voiceName, id === voice && { color: c.accent, fontFamily: SANS_B }]}>{label}</Text>
    </Pressable>
  );
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[st.sheet, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <SheetTop title="Settings" icon="x" onLeft={onClose} c={c} st={st} />
        <ScrollView contentContainerStyle={st.sheetBody} keyboardShouldPersistTaps="handled">
          <Text style={st.label}>ESV API key</Text>
          <TextInput style={st.input} value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none"
            autoCorrect={false} spellCheck={false} placeholder="Paste your key here" placeholderTextColor={c.muted} />
          <Pressable style={st.primary} onPress={() => onKey(key.trim())}>
            <Text style={st.primaryText}>Save key</Text>
          </Pressable>
          <Text style={[st.note, { marginTop: 16 }]}>
            Your key and your verse list are saved only on this phone. Get a free key at{' '}
            <Text style={{ color: c.accent }} onPress={() => Linking.openURL('https://api.esv.org')}>api.esv.org</Text>.
          </Text>

          <Text style={st.label}>Translation</Text>
          {translationList.map((t) => (
            <Pressable key={t.id} style={st.book} onPress={() => onTranslation(t.id)}>
              <Text style={[st.voiceName, t.id === translation && { color: c.accent, fontFamily: SANS_B }]}>
                {t.id} · {t.name}
              </Text>
              {t.id === translation ? <Text style={{ color: c.accent, fontFamily: SANS_B, fontSize: 16 }}>✓</Text> : null}
            </Pressable>
          ))}
          <Text style={[st.note, { marginTop: 10 }]}>
            New verses are added in this translation. More translations will appear here. What you've memorized
            counts in every translation.
          </Text>

          <Text style={st.label}>Who reads the verses</Text>
          <Seg st={st} value={reader} onChange={onReader} options={[['esv', 'ESV recording'], ['tts', 'Phone voice']]} />
          <Text style={st.note}>
            With the ESV recording, the reference is shown on screen while the narrator reads. With the phone voice,
            the reference is read aloud first. If the ESV recording can't load, the phone voice reads the verses instead.
          </Text>

          <Text style={st.label}>Phone voice speed</Text>
          <Seg st={st} value={rate} onChange={onRate} options={[['0.75', 'Slow'], ['0.9', 'Normal'], ['1.05', 'Faster']]} />

          <Text style={st.label}>Voice</Text>
          <Pressable style={st.select} onPress={() => setShowVoices(!showVoices)}>
            <Text style={st.selectText} numberOfLines={1}>{current ? voiceLabel(current) : 'Phone default'}</Text>
            <View style={{ transform: [{ rotate: showVoices ? '-90deg' : '90deg' }] }}>
              <Icon name="chev" color={c.muted} size={16} />
            </View>
          </Pressable>
          {showVoices ? (
            <View style={{ marginTop: 4 }}>
              {voiceRow('', 'Phone default')}
              {voices.map((v) => voiceRow(v.identifier, voiceLabel(v)))}
            </View>
          ) : null}
          <Text style={[st.note, { marginTop: 10 }]}>
            For a nicer phone voice on iPhone: Settings → Accessibility → Spoken Content → Voices → English, download
            a voice marked “Premium” or “Enhanced,” then pick it above.
          </Text>
          <Text style={[st.note, { marginTop: 16 }]}>
            Tip: the ESV recording keeps repeating when the screen is locked. The phone voice needs the app open,
            so the app keeps your screen on while it plays.
          </Text>
          <Pressable style={[st.ghost, { marginTop: 22 }]} onPress={onReplay}>
            <Text style={st.ghostText}>Replay the introduction</Text>
          </Pressable>
        </ScrollView>
        <Toast msg={toastMsg} st={st} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- name / rename / delete a folder ----------
function NameModal({ naming, folders, onCancel, onSave, onDelete, toast, c, st, toastMsg }) {
  const target = naming && naming.folder !== null ? folders[naming.folder] : null;
  const [name, setName] = useState('');
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (naming) { setName(target ? target.name : ''); setArmed(false); } }, [naming]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    const n = name.trim();
    if (!n) { toast('Type a name for the folder'); return; }
    onSave(n);
  };
  const n = target ? target.verses.length : 0;
  return (
    <Modal visible={!!naming} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.modal}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={st.modalBox}>
          <Text style={st.modalTitle}>{target ? 'Rename folder' : 'New folder'}</Text>
          <TextInput style={st.input} value={name} onChangeText={setName} maxLength={40} autoFocus
            placeholder="Folder name" placeholderTextColor={c.muted} returnKeyType="done" onSubmitEditing={save} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Pressable style={[st.ghost, { flex: 1 }]} onPress={onCancel}><Text style={st.ghostText}>Cancel</Text></Pressable>
            <Pressable style={[st.primary, { flex: 1, marginTop: 0 }]} onPress={save}><Text style={st.primaryText}>Save</Text></Pressable>
          </View>
          {target ? (
            <Pressable style={st.danger} onPress={() => (armed ? onDelete() : setArmed(true))}>
              <Text style={st.dangerText}>
                {!armed ? 'Delete this folder'
                  : n ? `Tap again to delete it and its ${n} ${n === 1 ? 'section' : 'sections'}` : 'Tap again to delete'}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <Toast msg={toastMsg} st={st} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- styles ----------
const WIDE = { width: '100%', maxWidth: 560, alignSelf: 'center' };
function makeStyles(c) {
  return StyleSheet.create({
    wrap: { ...WIDE, paddingHorizontal: 18 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 14, paddingBottom: 10, gap: 4 },
    h1: { fontFamily: SERIF_B, fontSize: 28, color: c.ink },
    iconbtn: { padding: 8, borderRadius: 10 },
    seg: { flexDirection: 'row', backgroundColor: c.soft, borderRadius: 12, padding: 4, marginTop: 6, marginBottom: 16 },
    segBtn: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 9, alignItems: 'center' },
    segOn: { backgroundColor: c.card, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
    segText: { fontFamily: SANS_M, fontSize: 14, color: c.muted },
    segTextOn: { color: c.ink },
    hint: { fontFamily: SANS, color: c.muted, fontSize: 13, marginTop: -4, marginBottom: 12 },
    verse: { backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, paddingVertical: 14, paddingLeft: 16, paddingRight: 8, marginBottom: 10, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
    verseRef: { fontFamily: SANS_B, fontSize: 15, color: c.ink, marginBottom: 4 },
    verseTxt: { fontFamily: SERIF, fontSize: 17, lineHeight: 25.5, color: c.ink },
    empty: { textAlign: 'center', color: c.muted, paddingVertical: 40, paddingHorizontal: 10, fontFamily: SERIF, fontSize: 18, lineHeight: 27 },
    addbtn: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, padding: 14, borderRadius: 14, marginTop: 4, alignItems: 'center' },
    addbtnText: { fontFamily: SANS_B, fontSize: 15, color: c.accent },
    foot: { fontFamily: SANS, color: c.muted, fontSize: 11.5, lineHeight: 16.5, marginTop: 28 },
    footLink: { textDecorationLine: 'underline' },
    folder: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 16, marginBottom: 10 },
    folderIc: { width: 40, height: 40, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' },
    folderName: { fontFamily: SERIF_B, fontSize: 18, color: c.ink },
    folderCount: { fontFamily: SANS, fontSize: 13, color: c.muted, marginTop: 2 },

    pointsPill: { backgroundColor: c.soft, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12 },
    pointsPillText: { fontFamily: SANS_B, fontSize: 13, color: c.accent },
    memPill: { alignSelf: 'flex-start', marginTop: 10, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, paddingVertical: 5, paddingHorizontal: 10 },
    memPillOn: { backgroundColor: c.accent, borderColor: c.accent },
    memPillText: { fontFamily: SANS_M, fontSize: 12.5, color: c.muted },
    memPillTextOn: { color: c.accentInk },
    coach: { position: 'absolute', left: 12, right: 12, maxWidth: 536, alignSelf: 'center', backgroundColor: c.card, borderWidth: 1.5, borderColor: c.accent, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
    coachStep: { fontFamily: SANS_B, fontSize: 11.5, letterSpacing: 1, textTransform: 'uppercase', color: c.accent },
    coachTitle: { fontFamily: SERIF_B, fontSize: 20, color: c.ink, marginTop: 4 },
    coachText: { fontFamily: SANS, fontSize: 14.5, lineHeight: 21, color: c.ink, marginTop: 6 },
    tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
    tab: { flex: 1, alignItems: 'center', gap: 3 },
    tabText: { fontFamily: SANS_M, fontSize: 11.5, color: c.muted },

    player: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 18, backgroundColor: c.bg },
    play: { ...WIDE, backgroundColor: c.accent, padding: 17, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    playText: { fontFamily: SANS_B, fontSize: 17, color: c.accentInk },

    now: { ...StyleSheet.absoluteFillObject, backgroundColor: c.bg, paddingTop: 20, paddingHorizontal: 26 },
    nowText: { ...WIDE, flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
    bigref: { alignItems: 'center', marginBottom: 26, paddingBottom: 22, borderBottomWidth: 2, borderBottomColor: c.line },
    bigrefBook: { fontFamily: SERIF_B, fontSize: 48, lineHeight: 52, color: c.ink, textAlign: 'center', letterSpacing: -0.5 },
    bigrefVerses: { fontFamily: SERIF_B, fontSize: 44, lineHeight: 50, color: c.accent, marginTop: 6, textAlign: 'center', fontVariant: ['lining-nums'] },
    bigtxt: { fontFamily: SERIF, fontSize: 21, lineHeight: 32.5, color: c.ink },
    count: { fontFamily: SANS_M, fontSize: 13, color: c.muted, marginTop: 22, textAlign: 'center' },
    viewbtn: { position: 'absolute', right: 18, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
    viewbtnText: { fontFamily: SANS_B, fontSize: 14, color: c.ink },

    sheet: { flex: 1, backgroundColor: c.bg },
    sheetTop: { ...WIDE, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 },
    sheetTitle: { flex: 1, fontFamily: SANS_B, fontSize: 18, color: c.ink, textAlign: 'center' },
    sheetBody: { ...WIDE, paddingHorizontal: 18, paddingBottom: 30 },
    testament: { fontFamily: SANS_B, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: c.muted, marginTop: 18, marginBottom: 6 },
    book: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.line, paddingVertical: 14, paddingHorizontal: 2 },
    bookName: { fontFamily: SERIF, fontSize: 17, color: c.ink },
    bookCount: { fontFamily: SANS, fontSize: 13, color: c.muted },
    voiceName: { fontFamily: SANS, fontSize: 15, color: c.ink, flex: 1 },
    label: { fontFamily: SANS_M, fontSize: 13, color: c.muted, marginTop: 14, marginBottom: 6 },
    select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 13, paddingHorizontal: 12, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, backgroundColor: c.card },
    selectText: { fontFamily: SANS, fontSize: 17, color: c.ink, flex: 1 },
    input: { fontFamily: SANS, fontSize: 17, paddingVertical: 13, paddingHorizontal: 12, borderWidth: 1.5, borderColor: c.line, borderRadius: 12, backgroundColor: c.card, color: c.ink },
    toWord: { fontFamily: SANS, color: c.muted, paddingBottom: 14 },
    preview: { backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 16, marginTop: 18, minHeight: 80 },
    previewRef: { fontFamily: SANS_B, fontSize: 16, color: c.ink, marginBottom: 6 },
    previewTxt: { fontFamily: SERIF, fontSize: 18, lineHeight: 28, color: c.ink },
    previewMsg: { fontFamily: SANS, color: c.muted, fontSize: 14 },
    previewErr: { fontFamily: SANS, color: c.danger, fontSize: 14, lineHeight: 19.5 },
    primary: { backgroundColor: c.accent, padding: 15, borderRadius: 14, marginTop: 16, alignItems: 'center' },
    primaryText: { fontFamily: SANS_B, fontSize: 16, color: c.accentInk },
    note: { fontFamily: SANS, color: c.muted, fontSize: 13.5, lineHeight: 20 },
    chooser: { ...StyleSheet.absoluteFillObject, backgroundColor: c.bg },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 8 },
    cell: { width: '18%', flexGrow: 1, maxWidth: '18.5%', paddingVertical: 14, borderRadius: 12, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, alignItems: 'center' },
    cellText: { fontFamily: SANS_M, fontSize: 17, color: c.ink },

    modal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 },
    modalBox: { backgroundColor: c.bg, borderRadius: 18, padding: 20, width: '100%', maxWidth: 380 },
    modalTitle: { fontFamily: SANS_B, fontSize: 18, color: c.ink, marginBottom: 14 },
    ghost: { borderWidth: 1.5, borderColor: c.line, padding: 14, borderRadius: 14, alignItems: 'center' },
    ghostText: { fontFamily: SANS_B, fontSize: 16, color: c.ink },
    danger: { marginTop: 12, padding: 10, alignItems: 'center' },
    dangerText: { fontFamily: SANS_B, fontSize: 15, color: c.danger, textAlign: 'center' },
    toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', paddingHorizontal: 20 },
    toast: { backgroundColor: c.ink, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20 },
    toastText: { fontFamily: SANS, fontSize: 14, color: c.bg, textAlign: 'center' },
  });
}
