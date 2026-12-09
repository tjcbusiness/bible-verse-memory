// The introduction: the first verse you memorize is the one the app is named after.
// welcome -> listen -> test (put the words in order) -> done
import { useMemo, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plain } from './esv';
import * as player from './player';
import { FIRST_VERSE_POINTS } from './achievements';
import { heard, idsOf } from './progress';
import { cardStyle, FadeIn, Icon, MARGIN, Press, RADII, SERIF, SERIF_I, SERIF_M, shadow, SPACE, TOUCH, TYPE } from './theme';
import { BadgeArt, Bar, Button, Confetti, CountUp, haptic } from './ui';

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

  const lessonBar = (share, label) => (
    <View style={s.barRow} accessibilityLabel={label}>
      <Press style={s.close} onPress={onSkip} accessibilityLabel="Skip the introduction">
        <Icon name="x" color={c.muted} size={24} />
      </Press>
      <View style={{ flex: 1 }}><Bar c={c} frac={Math.max(0.06, share)} color={c.goldFill} height={8} label={label} /></View>
    </View>
  );
  const wrap = { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 };
  const primary = (label, onPress, disabled) => (
    <Button c={c} title={label} onPress={onPress} disabled={disabled} style={[s.big, disabled && { opacity: 0.4 }]} />
  );

  if (step === 'welcome') {
    return (
      <FadeIn key={step} style={{ flex: 1 }} duration={380}><ScrollView contentContainerStyle={[s.page, wrap]}>
        <View style={s.middle}>
          <Text style={s.title}>Stored Up</Text>
          <View style={s.quote}>
            <Text style={s.verse}>{plain(FIRST_VERSE.text)}</Text>
            <Text style={s.ref}>Psalm 119:11, ESV</Text>
          </View>
          <Text style={s.body}>
            Your first verse. About 2 minutes.
          </Text>
        </View>
        {primary('Start', () => setStep('listen'))}
        <Button c={c} kind="link" title="Skip the introduction" onPress={onSkip} style={{ marginTop: SPACE.xs }} />
      </ScrollView></FadeIn>
    );
  }

  if (step === 'listen') {
    return (
      <FadeIn key={step} style={{ flex: 1 }} duration={380}><ScrollView contentContainerStyle={[s.page, wrap]}>
        {lessonBar(times ? 0.4 : 0.15, 'Step 1 of 2: listen')}
        <View style={s.middle}>
          <Text style={s.bigRef}>Psalm 119</Text>
          <Text style={[s.bigRef, s.bigVerse]}>11</Text>
          <Text style={[s.verse, { marginTop: 18 }]}>{plain(FIRST_VERSE.text)}</Text>
          <Text style={[s.heard, times > 0 && { color: c.gold }]}>
            {times === 0 ? ''
              : `Heard ${times} ${times === 1 ? 'time' : 'times'}`}
          </Text>
        </View>
        <Button c={c} icon={play.playing ? 'stop' : 'play'} title={play.playing ? 'Stop' : 'Play'} style={s.big}
          onPress={() => (play.playing ? player.stop() : onPlay())} />
        <Button c={c} kind="secondary" title={"I'm ready to try it"} disabled={times === 0} onPress={goTest}
          style={[s.big, { marginTop: SPACE.s }, times === 0 && { opacity: 0.4 }]} />
      </ScrollView></FadeIn>
    );
  }

  if (step === 'test') {
    return (
      <FadeIn key={step} style={{ flex: 1 }} duration={380}><ScrollView contentContainerStyle={[s.page, wrap]}>
        {lessonBar(0.4 + (0.6 * placed) / WORDS.length, 'Step 2 of 2: from memory')}
        <Text style={s.testTitle}>Tap the words in order</Text>
        <View style={s.answer}>
          <Text style={s.answerText}>
            {WORDS.slice(0, placed).join(' ')}
            {placed < WORDS.length ? <Text style={{ color: c.muted }}>{placed ? ' ' : ''}…</Text> : null}
          </Text>
        </View>
        <View style={s.chips}>
          {chips.map((chip) => (
            <Press key={chip.id} onPress={() => { haptic.tap(); tapChip(chip); }} accessibilityRole="button"
              style={[s.chip, wrong === chip.id && { borderColor: c.danger }]}>
              <Text style={[s.chipText, wrong === chip.id && { color: c.danger }]}>{chip.w.replace(/[.,]/g, '')}</Text>
            </Press>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        <Button c={c} kind="secondary" title="Listen again" onPress={() => setStep('listen')} style={s.big} />
      </ScrollView></FadeIn>
    );
  }

  return (
    <FadeIn key={step} style={{ flex: 1 }} duration={380}><ScrollView contentContainerStyle={[s.page, wrap]}>
      <View style={[s.middle, { alignItems: 'center' }]}>
        <BadgeArt c={c} icon="seed" earned size={104} />
        <Text style={[s.title, { textAlign: 'center', marginTop: SPACE.xl }]}>Stored up.</Text>
        <Text style={[s.body, { textAlign: 'center', marginTop: SPACE.xs }]}>
          Your first verse is memorized. You earned First Verse and Psalms Starter.
        </Text>
        <View style={s.reward} accessible accessibilityLabel={`Plus ${FIRST_VERSE_POINTS} points`}>
          <CountUp value={FIRST_VERSE_POINTS} format={(n) => `+${n}`} style={s.points} />
          <Text style={s.pointsLabel}>points</Text>
        </View>
      </View>
      {primary('Show me around', onFinish)}
      <Confetti c={c} />
    </ScrollView></FadeIn>
  );
}

const styles = (c) => StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: MARGIN + 4 },
  middle: { flex: 1, justifyContent: 'center', paddingVertical: SPACE.l },
  title: { fontFamily: SERIF_M, fontSize: 52, lineHeight: 58, color: c.ink, letterSpacing: -0.8 },
  verse: { fontFamily: SERIF_I, fontSize: 25, lineHeight: 36, color: c.ink },
  quote: { ...cardStyle(c), borderColor: c.goldSoft, backgroundColor: c.goldSoft, marginTop: SPACE.xl, padding: SPACE.xl },
  ref: { ...TYPE.label, color: c.gold, marginTop: SPACE.s },
  body: { ...TYPE.body, fontSize: 16, lineHeight: 24, color: c.muted, marginTop: SPACE.xl },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  close: { width: TOUCH, height: TOUCH, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  bigRef: { fontFamily: SERIF_M, fontSize: 44, lineHeight: 50, color: c.gold, fontVariant: ['lining-nums'] },
  bigVerse: { fontSize: 104, lineHeight: 110 },
  heard: { ...TYPE.label, ...TYPE.num, color: c.muted, marginTop: SPACE.l },
  big: { minHeight: 54 },
  testTitle: { fontFamily: SERIF_M, fontSize: 30, lineHeight: 36, color: c.ink, marginTop: SPACE.xxl, marginBottom: SPACE.m },
  answer: { ...cardStyle(c), minHeight: 150, padding: SPACE.l, justifyContent: 'center' },
  answerText: { fontFamily: SERIF, fontSize: 25, lineHeight: 36, color: c.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, marginTop: SPACE.xl, marginBottom: SPACE.l },
  chip: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: RADII.inner, minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: SPACE.m, ...shadow(c) },
  chipText: { fontFamily: SERIF, fontSize: 20, color: c.ink },
  reward: { alignItems: 'center', marginTop: SPACE.xl },
  points: { fontFamily: SERIF_M, fontSize: 72, lineHeight: 80, color: c.gold },
  pointsLabel: { ...TYPE.label, color: c.muted, textAlign: 'center' },
});
