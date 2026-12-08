// The introduction: the first verse you memorize is the one the app is named after.
// welcome -> listen -> test (put the words in order) -> done
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plain } from './esv';
import * as player from './player';
import { heard, idsOf, POINTS } from './progress';
import { Icon, SANS, SANS_B, SANS_M, SERIF, SERIF_B } from './theme';

// Psalm 119:11 (ESV). Built in so the introduction works before an ESV key is added.
export const FIRST_VERSE = {
  ref: 'Psalm 119:11', tr: 'ESV', book: 'Psalms', chap: 119, from: 11, to: 11,
  text: '[11] I have stored up your word in my heart, that I might not sin against you.',
};
const WORDS = plain(FIRST_VERSE.text).split(' ');
const bare = (w) => w.toLowerCase().replace(/[^a-z]/g, '');

function shuffled(list) {
  const a = list.map((w, i) => ({ w, id: i }));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function Onboarding({ progress, onPlay, onMemorized, onFinish, onSkip, c }) {
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const play = useSyncExternalStore(player.subscribe, player.getState);
  const [step, setStep] = useState('welcome');
  const [chips, setChips] = useState(() => shuffled(WORDS));
  const [placed, setPlaced] = useState(0);       // how many words are in place
  const [wrong, setWrong] = useState(null);      // id of the chip just tapped wrongly
  const times = heard(progress, idsOf(FIRST_VERSE)[0]);

  const goTest = () => { player.stop(); setChips(shuffled(WORDS)); setPlaced(0); setWrong(null); setStep('test'); };
  const tapChip = (chip) => {
    if (bare(chip.w) !== bare(WORDS[placed])) {
      setWrong(chip.id); setTimeout(() => setWrong(null), 500);
      return;
    }
    setChips(chips.filter((x) => x.id !== chip.id));
    const n = placed + 1;
    setPlaced(n);
    if (n === WORDS.length) { onMemorized(); setTimeout(() => setStep('done'), 700); }
  };

  const wrap = { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 };
  const primary = (label, onPress, disabled) => (
    <Pressable style={[s.primary, disabled && { opacity: 0.4 }]} disabled={disabled} onPress={onPress}>
      <Text style={s.primaryText}>{label}</Text>
    </Pressable>
  );

  if (step === 'welcome') {
    return (
      <ScrollView contentContainerStyle={[s.page, wrap]}>
        <View style={s.middle}>
          <Text style={s.title}>Stored Up</Text>
          <View style={s.rule} />
          <Text style={s.verse}>“{plain(FIRST_VERSE.text)}”</Text>
          <Text style={s.ref}>Psalm 119:11 (ESV)</Text>
          <Text style={s.body}>
            This is the verse the app is named after, and it's the first one you'll memorize. It takes about 2 minutes.
          </Text>
        </View>
        {primary('Start', () => setStep('listen'))}
        <Pressable style={s.link} onPress={onSkip}><Text style={s.linkText}>Skip the introduction</Text></Pressable>
      </ScrollView>
    );
  }

  if (step === 'listen') {
    return (
      <ScrollView contentContainerStyle={[s.page, wrap]}>
        <Text style={s.stepLabel}>Step 1 of 2 · Listen</Text>
        <View style={s.middle}>
          <Text style={s.bigRef}>Psalm 119</Text>
          <Text style={[s.bigRef, s.bigVerse]}>11</Text>
          <Text style={[s.verse, { marginTop: 22 }]}>{plain(FIRST_VERSE.text)}</Text>
          <Text style={s.heard}>
            {times === 0 ? 'Press Play and listen. It repeats until you stop it.'
              : `Heard ${times} ${times === 1 ? 'time' : 'times'}`}
          </Text>
        </View>
        <Pressable style={s.play} onPress={() => (play.playing ? player.stop() : onPlay())}>
          <Icon name={play.playing ? 'stop' : 'play'} color={c.accentInk} size={22} />
          <Text style={s.primaryText}>{play.playing ? 'Stop' : 'Play'}</Text>
        </Pressable>
        <Pressable style={[s.ghost, times === 0 && { opacity: 0.4 }]} disabled={times === 0} onPress={goTest}>
          <Text style={s.ghostText}>I'm ready to try it</Text>
        </Pressable>
        {times === 0 ? <Text style={s.small}>Listen all the way through once to continue.</Text> : null}
      </ScrollView>
    );
  }

  if (step === 'test') {
    return (
      <ScrollView contentContainerStyle={[s.page, wrap]}>
        <Text style={s.stepLabel}>Step 2 of 2 · From memory</Text>
        <Text style={s.testTitle}>Tap the words in order</Text>
        <View style={s.answer}>
          <Text style={s.answerText}>
            {WORDS.slice(0, placed).join(' ')}
            {placed < WORDS.length ? <Text style={{ color: c.muted }}>{placed ? ' ' : ''}…</Text> : null}
          </Text>
        </View>
        <View style={s.chips}>
          {chips.map((chip) => (
            <Pressable key={chip.id} onPress={() => tapChip(chip)}
              style={[s.chip, wrong === chip.id && { borderColor: c.danger, backgroundColor: c.soft }]}>
              <Text style={[s.chipText, wrong === chip.id && { color: c.danger }]}>{chip.w.replace(/[.,]/g, '')}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <Pressable style={s.ghost} onPress={() => setStep('listen')}>
          <Text style={s.ghostText}>Listen again</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[s.page, wrap]}>
      <View style={s.middle}>
        <Text style={s.points}>+{POINTS.verse}</Text>
        <Text style={s.pointsLabel}>points</Text>
        <Text style={[s.title, { fontSize: 34, marginTop: 18 }]}>Stored up.</Text>
        <Text style={s.body}>
          You've memorized your first verse. Psalm 119:11 is now marked as memorized, and you've heard
          it {times} {times === 1 ? 'time' : 'times'}.
        </Text>
      </View>
      {primary('Show me around', onFinish)}
    </ScrollView>
  );
}

const styles = (c) => StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 26 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20 },
  title: { fontFamily: SERIF_B, fontSize: 46, color: c.ink, textAlign: 'center', letterSpacing: -0.5 },
  rule: { width: 56, height: 3, borderRadius: 2, backgroundColor: c.accent, marginVertical: 22 },
  verse: { fontFamily: SERIF, fontSize: 22, lineHeight: 33, color: c.ink, textAlign: 'center' },
  ref: { fontFamily: SANS_B, fontSize: 14, color: c.accent, marginTop: 12 },
  body: { fontFamily: SANS, fontSize: 15, lineHeight: 22.5, color: c.muted, textAlign: 'center', marginTop: 22 },
  stepLabel: { fontFamily: SANS_B, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', color: c.muted, textAlign: 'center' },
  bigRef: { fontFamily: SERIF_B, fontSize: 44, lineHeight: 50, color: c.accent, textAlign: 'center', fontVariant: ['lining-nums'] },
  bigVerse: { fontSize: 76, lineHeight: 82 },
  heard: { fontFamily: SANS_M, fontSize: 14, color: c.muted, marginTop: 20, textAlign: 'center' },
  primary: { backgroundColor: c.accent, padding: 17, borderRadius: 16, alignItems: 'center' },
  play: { backgroundColor: c.accent, padding: 17, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primaryText: { fontFamily: SANS_B, fontSize: 17, color: c.accentInk },
  ghost: { borderWidth: 1.5, borderColor: c.line, padding: 15, borderRadius: 16, alignItems: 'center', marginTop: 10 },
  ghostText: { fontFamily: SANS_B, fontSize: 16, color: c.ink },
  small: { fontFamily: SANS, fontSize: 12.5, color: c.muted, textAlign: 'center', marginTop: 10 },
  link: { padding: 14, alignItems: 'center' },
  linkText: { fontFamily: SANS_M, fontSize: 14, color: c.muted },
  testTitle: { fontFamily: SERIF_B, fontSize: 26, color: c.ink, textAlign: 'center', marginTop: 18, marginBottom: 18 },
  answer: { minHeight: 132, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 16, justifyContent: 'center' },
  answerText: { fontFamily: SERIF, fontSize: 21, lineHeight: 32, color: c.ink, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 20, marginBottom: 20 },
  chip: { borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  chipText: { fontFamily: SANS_M, fontSize: 17, color: c.ink },
  points: { fontFamily: SERIF_B, fontSize: 72, lineHeight: 78, color: c.accent, fontVariant: ['lining-nums'] },
  pointsLabel: { fontFamily: SANS_M, fontSize: 15, color: c.ink },
});
