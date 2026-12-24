// Say a verse from memory into the microphone (see speaking.js for how what's heard is matched).
// Full screen like Type: the verse fills in word by word as it's said, and it starts listening
// as soon as it opens. Finish (or saying the last word) ends it and shows how it went.
// Speaking passes at 90% of the words right (SAY_PASS), since recognition can mishear;
// typing still has to be exact.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Linking, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { heardWords, hints, match, scoreSaid } from './speaking';
import { Icon, SPACE, TYPE } from './theme';
import { BOX_H, BOX_W, LINE, Result, s, SPACE_W, Word } from './TypeScreen';
import { shownWords, tokenize, wordsOf } from './typing';
import { Button, haptic, useReducedMotion } from './ui';

// Speech recognition is a native module: it's missing in Expo Go and in builds made before it
// was added, and then Speak isn't offered.
let Rec = null;
try { Rec = require('expo-speech-recognition').ExpoSpeechRecognitionModule; } catch { Rec = null; }
export const canSpeak = () => {
  try { return !!Rec && Rec.isRecognitionAvailable(); } catch { return false; }
};

// The microphone button: it breathes while listening.
function Mic({ c, on, onPress, reduce }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on || reduce) { v.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, reduce, v]);
  return (
    <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
      {on ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: c.goldFill,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.55] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }} />
      ) : null}
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={on ? 'Listening' : 'Start listening'}
        accessibilityState={{ selected: on }}
        style={({ pressed }) => [{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center',
          backgroundColor: on ? c.ink : c.surface, borderWidth: on ? 0 : 1, borderColor: c.border }, pressed && { opacity: 0.7 }]}>
        <Icon name="mic" color={on ? c.bg : c.ink} size={28} />
      </Pressable>
    </View>
  );
}

export default function SpeakScreen({ c, coach, verse, onFinish, onClose }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const tokens = useMemo(() => (verse ? tokenize(verse.text) : []), [verse]);
  const words = useMemo(() => wordsOf(tokens), [tokens]);
  const shown = useMemo(() => shownWords(tokens), [tokens]);
  const [heard, setHeard] = useState('');       // everything heard so far
  const [listening, setListening] = useState(false);
  const [result, setResult] = useState(null);   // set when they finish
  const [problem, setProblem] = useState(null); // 'denied' | 'failed'
  // Earlier recognition sessions' text; Android hands over each stretch of speech once final.
  const kept = useRef('');
  const live = useRef('');
  const stopping = useRef(false);
  const finished = useRef(false);

  const now = useMemo(() => match(words, heardWords(heard), !!result), [words, heard, result]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    stopping.current = true;
    try { Rec.abort(); } catch { /* already stopped */ }
    const text = (kept.current + ' ' + live.current).trim();
    const r = scoreSaid(words, match(words, heardWords(text), true).results);
    setHeard(text); setListening(false); setResult(r);
    if (r.pass) haptic.success();
    onFinish(r);
  };
  const finishRef = useRef(finish);
  useEffect(() => { finishRef.current = finish; });

  const listen = async () => {
    setProblem(null);
    try {
      const p = await Rec.requestPermissionsAsync();
      if (!p.granted) { setProblem('denied'); return; }
      stopping.current = false;
      Rec.start({
        lang: 'en-US', interimResults: true, continuous: true, addsPunctuation: false,
        contextualStrings: hints(words), iosTaskHint: 'dictation',
        iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'measurement' },
      });
    } catch { setProblem('failed'); }
  };

  // Recognition events, for as long as a verse is open.
  useEffect(() => {
    if (!verse || !Rec) return undefined;
    const subs = [
      Rec.addListener('start', () => setListening(true)),
      Rec.addListener('result', (e) => {
        const t = (e.results && e.results[0] && e.results[0].transcript) || '';
        if (Platform.OS === 'android' && e.isFinal) { kept.current += ' ' + t; live.current = ''; } else live.current = t;
        setHeard((kept.current + ' ' + live.current).trim());
      }),
      Rec.addListener('error', (e) => {
        if (e.error === 'not-allowed') setProblem('denied');
        else if (e.error !== 'aborted' && e.error !== 'no-speech' && !stopping.current) setProblem('failed');
      }),
      // A session can end by itself (a time limit, a call). What was heard is kept, and the
      // microphone button carries on from there.
      Rec.addListener('end', () => {
        kept.current = (kept.current + ' ' + live.current).trim();
        live.current = '';
        setListening(false);
      }),
    ];
    return () => { subs.forEach((x) => x.remove()); try { Rec.abort(); } catch { /* not running */ } };
  }, [verse]);

  // Start fresh, and listening, each time a verse opens.
  const [shownFor, setShownFor] = useState(null);
  if (verse && shownFor !== verse) {
    setShownFor(verse);
    setHeard(''); setResult(null); setProblem(null);
  }
  if (!verse && shownFor) setShownFor(null);   // closed: the same verse starts over next time
  const reset = () => { kept.current = ''; live.current = ''; finished.current = false; };
  useEffect(() => {
    if (!verse) return undefined;
    reset();
    const t = setTimeout(listen, 350);   // after the screen has slid in
    return () => clearTimeout(t);
  }, [verse]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saying the last word finishes it.
  useEffect(() => { if (!result && words.length && now.next >= words.length) finishRef.current(); }, [now.next, words.length, result]);

  const again = () => { reset(); setHeard(''); setResult(null); listen(); };
  const close = () => { stopping.current = true; try { Rec.abort(); } catch { /* not running */ } onClose(); };

  if (!verse) return null;
  const results = now.results;
  const current = result || now.next >= words.length ? -1 : words[now.next].i;
  const autoShown = (w) => words[w.i].auto && (current < 0 || w.i < current);
  const saidCount = words.filter((w) => !w.auto && results[w.i]).length;

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={s.top}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6}
            style={({ pressed }) => [s.iconbtn, pressed && { opacity: 0.6 }]}>
            <Icon name="x" color={c.ink} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[TYPE.bodyStrong, { color: c.ink }]} numberOfLines={1}>{verse.ref}</Text>
          </View>
          <View style={s.iconbtn} />
        </View>

        {/* Only during the introduction. */}
        {coach && !result ? (
          <Text style={[TYPE.bodyStrong, { color: c.gold, textAlign: 'center', paddingHorizontal: SPACE.xl, marginTop: SPACE.xs }]}>
            Say the verse out loud, at your own pace. Tap Finish if it doesn’t end by itself.
          </Text>
        ) : null}
        <ScrollView contentContainerStyle={s.verseWrap}>
          <View style={s.verse} accessible
            accessibilityLabel={result ? verse.text.replace(/\[\d+\]\s*/g, '') : `${saidCount} ${saidCount === 1 ? 'word' : 'words'} said`}>
            {shown.map((w, k) => (results[w.i] || autoShown(w) ? (
              <Word key={w.i} c={c} w={w} gap={shown[k + 1] && shown[k + 1].joined ? 0 : SPACE_W}
                missed={results[w.i] === 'missed'} reduce={reduce} />
            ) : null))}
            {current >= 0 ? (
              <View style={{ height: LINE, justifyContent: 'center' }}>
                <View style={{ width: BOX_W, height: BOX_H, borderRadius: 4, backgroundColor: c.goldFill + '73' }} />
              </View>
            ) : null}
          </View>
        </ScrollView>

        {result ? (
          <Result c={c} result={result} line="words right" onAgain={again} onDone={close} />
        ) : (
          <View style={[s.result, { borderTopColor: c.line, alignItems: 'center', gap: SPACE.m }]}>
            {problem ? (
              <Text style={[TYPE.body, { color: c.muted, textAlign: 'center' }]} accessibilityLiveRegion="polite">
                {problem === 'denied'
                  ? 'Speak needs the microphone and speech recognition. Turn them on in Settings.'
                  : 'Speech recognition isn’t working right now. Try again.'}
              </Text>
            ) : null}
            {problem === 'denied' ? (
              <Button c={c} kind="secondary" title="Open Settings" onPress={() => Linking.openSettings()} />
            ) : (
              <Mic c={c} on={listening} reduce={reduce} onPress={() => { haptic.tap(); if (!listening) listen(); }} />
            )}
            <Button c={c} title="Finish" onPress={finish} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
      </View>
    </Modal>
  );
}
