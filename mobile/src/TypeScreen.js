// Type a verse from memory, one letter per word (see typing.js for the rules).
// Full screen: the verse at the top, filling in word by word, and an A–Z keyboard below.
// The app draws its own keyboard so the phone's autocorrect and word suggestions can't help.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { superscript } from './esv';
import { BODY, HEAVY, Icon, MARGIN, RADII, SERIF, SPACE, TOUCH, TYPE } from './theme';
import { MAX_TRIES, score, shownWords, skipAuto, tokenize, wordsOf } from './typing';
import { Button, haptic, useReducedMotion } from './ui';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export const FONT = 25, LINE = 40;
export const BOX_W = 13, BOX_H = 26;   // the one-letter box for the word being typed
export const SPACE_W = 7;              // the space between words

// A typed word. It appears from the one-letter box, which grows to the word's width and
// then fades into the word.
export function Word({ c, w, gap, missed, reduce }) {
  const [width, setWidth] = useState(0);
  const [v] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (!width || reduce) return;
    Animated.timing(v, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [width, v, reduce]);
  const color = missed ? c.danger : c.ink;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginRight: gap, height: LINE, justifyContent: 'center' }}>
      <Animated.Text style={[s.word, { color, opacity: v.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0, 1] }) }]}>
        {w.num ? <Text style={{ color: c.gold, fontFamily: BODY, fontSize: 15 }}>{superscript(w.num)} </Text> : null}
        {w.lead}{w.word}{w.trail}
      </Animated.Text>
      {width && !reduce ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: (LINE - BOX_H) / 2, height: BOX_H, borderRadius: 4,
          backgroundColor: missed ? c.danger + '59' : c.goldFill + '73',
          width: v.interpolate({ inputRange: [0, 1], outputRange: [BOX_W, width] }),
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }) }} />
      ) : null}
    </View>
  );
}

// How an attempt went, with Try again and Done. Shared with the Speak screen.
export function Result({ c, result, line, onAgain, onDone }) {
  return (
    <View style={[s.result, { borderTopColor: c.line }]} accessibilityLiveRegion="polite">
      <Text style={[TYPE.statHero, { color: c.ink, textAlign: 'center' }]}>
        {result.right}<Text style={{ color: c.faint, fontSize: 28 }}> of {result.total}</Text>
      </Text>
      <Text style={[TYPE.body, { color: c.muted, textAlign: 'center' }]}>{line}</Text>
      {result.pass ? (
        <View style={[s.badge, { backgroundColor: c.successSoft }]}>
          <Icon name="check" color={c.success} size={16} />
          <Text style={[TYPE.bodyStrong, { color: c.success }]}>Memorized</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.l }}>
        <Button c={c} kind="secondary" title="Try again" onPress={onAgain} style={{ flex: 1 }} />
        <Button c={c} title="Done" onPress={onDone} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

// What the introduction says while someone types their first verse.
function coaching(words, idx, missed) {
  if (missed) return 'That’s all right. Finish the verse, then try it again.';
  const done = words.slice(0, idx).filter((w) => !w.auto).length, w = words[idx];
  if (done === 0 && w) return `The first word is “${w.word}”. Tap the letter ${w.key.toUpperCase()}.`;
  if (done === 1) return 'That’s it. Now the first letter of the next word.';
  if (done < 5) return 'Keep going. Each letter fills in its word.';
  return done >= words.filter((x) => !x.auto).length - 4 ? 'Almost there.' : 'You know this.';
}

export default function TypeScreen({ c, coach, verse, memorized, onFinish, onClose }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const tokens = useMemo(() => (verse ? tokenize(verse.text) : []), [verse]);
  const words = useMemo(() => wordsOf(tokens), [tokens]);
  const shown = useMemo(() => shownWords(tokens), [tokens]);
  const [idx, setIdx] = useState(0);            // the word being typed
  const [results, setResults] = useState({});   // word i -> 'right' | 'missed'
  const [tries, setTries] = useState(0);        // wrong letters on the current word
  const [flash, setFlash] = useState(false);    // the current word turns red for a moment
  const [result, setResult] = useState(null);   // set when the verse is finished
  const [shake] = useState(() => new Animated.Value(0));
  const flashTimer = useRef(null);

  // Start fresh each time a verse opens.
  const [shownFor, setShownFor] = useState(null);
  if (verse && shownFor !== verse) {
    setShownFor(verse);
    setIdx(skipAuto(words, 0)); setResults({}); setTries(0); setResult(null); setFlash(false);
  }
  if (!verse && shownFor) setShownFor(null);   // closed: the same verse starts over next time
  const restart = () => { setIdx(skipAuto(words, 0)); setResults({}); setTries(0); setResult(null); setFlash(false); };

  const advance = (mark) => {
    const next = { ...results, [words[idx].i]: mark };
    setResults(next);
    setTries(0);
    const n = skipAuto(words, idx + 1);
    setIdx(n);
    if (n >= words.length) {
      const r = score(words, next);
      setResult(r);
      if (r.pass) haptic.success();
      onFinish(r);
    }
  };

  const press = (letter) => {
    if (result || idx >= words.length) return;
    const w = words[idx];
    if (letter === w.key) {
      haptic.tap();
      advance('right');   // one wrong letter per word is allowed
      return;
    }
    haptic.error();
    clearTimeout(flashTimer.current);
    setFlash(true);
    flashTimer.current = setTimeout(() => setFlash(false), 450);
    if (!reduce) {
      shake.setValue(0);
      Animated.sequence([0, 1, 2, 3].map((k) => Animated.timing(shake, { toValue: k === 3 ? 0 : k % 2 ? -1 : 1, duration: 55, useNativeDriver: true }))).start();
    }
    if (tries + 1 >= MAX_TRIES) advance('missed');
    else setTries(tries + 1);
  };

  // A computer keyboard works too (web preview, iPad keyboards).
  const pressRef = useRef(press);
  useEffect(() => { pressRef.current = press; });
  useEffect(() => {
    if (!verse || Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); pressRef.current(e.key.toLowerCase()); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [verse]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  if (!verse) return null;
  const typedDone = words.filter((w) => !w.auto && results[w.i]).length;
  const current = idx < words.length ? words[idx].i : -1;
  // Numbers fill in by themselves once the words before them are typed.
  const autoShown = (w) => words[w.i].auto && (current < 0 || w.i < current);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={s.top}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6}
            style={({ pressed }) => [s.iconbtn, pressed && { opacity: 0.6 }]}>
            <Icon name="x" color={c.ink} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[TYPE.bodyStrong, { color: c.ink }]} numberOfLines={1}>{verse.ref}</Text>
          </View>
          <View style={s.iconbtn} />
        </View>

        <Text style={[TYPE.body, { color: c.muted, textAlign: 'center', paddingHorizontal: MARGIN }]}>Type the first letter of each word</Text>
        {coach && !result ? (
          <Text style={[TYPE.bodyStrong, { color: c.gold, textAlign: 'center', paddingHorizontal: MARGIN, marginTop: SPACE.m }]} accessibilityLiveRegion="polite">
            {coaching(words, idx, Object.values(results).includes('missed'))}
          </Text>
        ) : null}
        <ScrollView contentContainerStyle={s.verseWrap}>
          <Animated.View style={{ transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] }}>
            <View style={s.verse} accessible
              accessibilityLabel={result ? verse.text.replace(/\[\d+\]\s*/g, '') : `${typedDone} ${typedDone === 1 ? 'word' : 'words'} typed`}>
              {shown.map((w, k) => (results[w.i] || autoShown(w) ? (
                <Word key={w.i} c={c} w={w} gap={shown[k + 1] && shown[k + 1].joined ? 0 : SPACE_W}
                  missed={results[w.i] === 'missed'} reduce={reduce} />
              ) : null))}
              {current >= 0 ? (
                <View style={{ height: LINE, justifyContent: 'center' }}>
                  <View style={{ width: BOX_W, height: BOX_H, borderRadius: 4, backgroundColor: flash ? c.danger + '59' : c.goldFill + '73' }} />
                </View>
              ) : null}
            </View>
          </Animated.View>
        </ScrollView>

        {result ? (
          <Result c={c} result={result} line="words right" onAgain={restart} onDone={onClose} />
        ) : (
          <View style={[s.keys, { borderTopColor: c.line }]}>
            <View style={s.hintRow}>
              <Text style={[TYPE.caption, { color: c.muted, flex: 1 }]}>
                {tries ? 'Not quite. One more try.' : ''}
              </Text>
            </View>
            {ROWS.map((row, r) => (
              <View key={r} style={[s.row, r === 1 && { paddingHorizontal: '5%' }, r === 2 && { paddingHorizontal: '15%' }]}>
                {row.split('').map((ch) => (
                  <Pressable key={ch} onPress={() => press(ch)} accessibilityRole="button" accessibilityLabel={ch.toUpperCase()}
                    style={({ pressed }) => [s.key, { backgroundColor: pressed ? c.accentSoft : c.surface, borderColor: c.border }]}>
                    <Text style={{ fontFamily: HEAVY, fontSize: 19, color: c.ink }}>{ch.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
    </Modal>
  );
}

export const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: MARGIN - 10, paddingVertical: SPACE.xs },
  iconbtn: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  verseWrap: { paddingHorizontal: MARGIN + 4, paddingVertical: SPACE.xl, width: '100%', maxWidth: 640, alignSelf: 'center' },
  verse: { flexDirection: 'row', flexWrap: 'wrap', marginRight: -SPACE_W },
  word: { fontFamily: SERIF, fontSize: FONT, lineHeight: LINE },
  result: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: MARGIN, paddingTop: SPACE.xl, paddingBottom: SPACE.l,
    width: '100%', maxWidth: 640, alignSelf: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'center', marginTop: SPACE.m,
    paddingHorizontal: SPACE.m, paddingVertical: SPACE.xs, borderRadius: RADII.pill },
  keys: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 4, paddingTop: SPACE.s, paddingBottom: SPACE.s,
    width: '100%', maxWidth: 640, alignSelf: 'center' },
  hintRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: MARGIN - 4, marginBottom: SPACE.s, gap: SPACE.s },
  row: { flexDirection: 'row', gap: 5, marginBottom: 8, paddingHorizontal: 2 },
  key: { flex: 1, height: 50, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
