// The guided introduction. It runs over the real app: first it helps someone memorize Psalm 119:11
// on the verse page, then it celebrates with them, then it shows them around briefly.
//
// Each step rings the real buttons it's about (`at`, or the step's own id) and explains them in a card:
//   tap   the user presses the real button; the app calls tourDid(id) from its handler to move on
//   next  they stay as long as they like, using the ringed buttons freely, and move on with Next
// A tap step with a `button` can be passed over with it too.
//   wait  shows nothing while a real screen does the talking (typing, achievements, adding a verse)
// A `sheet` step is drawn over the Recite sheet, and `points` are explained one by one.
// `clear` steps don't dim the screen, because there's something on it to read.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { FadeIn, RADII, SPACE, TYPE } from './theme';
import { Button } from './ui';

export const TOUR = [
  { id: 'read', at: ['speaker'], act: 'next', clear: true, button: 'Next', title: 'Read it or hear it',
    text: 'Read it as many times as you like, or tap the speaker to hear it. It repeats until you turn it off. Do one or both.' },
  { id: 'words', act: 'tap', clear: true, title: 'Hide the words',
    text: 'You know more of it than you think. Tap this button to hide the words. It brings them back, too.' },
  { id: 'practice', at: ['speaker', 'words'], act: 'next', clear: true, button: 'Next', title: 'Practice your way',
    text: 'Say it from memory, keep listening, or bring the words back to read. Take as long as you like.',
    again: { title: 'So close', text: 'Every try stores it a little deeper. Read it, hear it or say it again, as long as you like.' } },
  { id: 'exam', act: 'tap', clear: true, title: 'When you know it, recite it',
    text: 'This is how a verse becomes memorized. Tap Recite to choose how.' },
  { id: 'choose', at: ['speakIt', 'typeIt'], act: 'tap', clear: true, sheet: true, title: 'Two ways to recite', points: [
    ['Speak', 'Say the verse out loud. The app listens and fills in each word as you say it. Your phone will ask to use the microphone.'],
    ['Type', 'Tap the first letter of each word, and the word fills in. Good for when you need to be quiet.']],
    text: 'Tap the one you’d like to use.' },
  { id: 'typing', act: 'wait' },
  { id: 'praise', act: 'next', clear: true, button: 'See what I earned', title: 'You did it',
    text: 'You said the whole verse from memory. It’s yours now, wherever you go.' },
  { id: 'earned', act: 'wait' },
  { id: 'add', act: 'tap', button: 'Next', title: 'Choose your next verse',
    text: 'Is there a verse you’ve always wanted to know by heart? Tap Add a verse to add it now, or Next to do it later.' },
  { id: 'adding', act: 'wait' },
  { id: 'verses', act: 'next', button: 'Next', title: 'Your verses live here',
    text: 'My Verses keeps every verse you add. Come back any time to listen, practice and recite.' },
  { id: 'library', act: 'tap', title: 'Learn with others',
    text: 'Collections has sets of verses other people share, including your friends. Tap it to take a look.' },
  { id: 'stats', act: 'tap', clear: true, title: 'Your progress',
    text: 'Profile keeps your level, streak and achievements. Tap it to see yours.' },
  { id: 'profile', act: 'next', clear: true, button: 'Start storing up', title: 'See how far you’ve come',
    text: 'It all grows with every verse, and you can add friends to learn with. One verse at a time.' },
];
export const stepOf = (id) => TOUR.findIndex((s) => s.id === id);
const STEPS = TOUR.filter((s) => s.act !== 'wait').length;
const PAD = 6;

// An SVG path for a rounded rectangle, drawn the other way round so it cuts a hole.
function rounded({ x, y, w, h }, r) {
  return `M${x + r} ${y}A${r} ${r} 0 0 0 ${x} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}`
    + `H${x + w - r}A${r} ${r} 0 0 0 ${x + w} ${y + h - r}V${y + r}A${r} ${r} 0 0 0 ${x + w - r} ${y}Z`;
}

export function TourOverlay({ step, again, speak, earned, rects, onNext, onSkip, c, insets }) {
  const { width: W, height: H } = useWindowDimensions();
  const s = TOUR[step];
  if (!s || s.act === 'wait') return null;
  const say = again && s.again ? s.again : s;
  const points = (s.points || []).filter(([name]) => speak || name !== 'Speak');   // Speak isn't on every phone
  const one = points.length === 1;
  const n = TOUR.slice(0, step + 1).filter((x) => x.act !== 'wait').length;
  const dim = c.scheme === 'dark' ? 'rgba(0,0,0,0.66)' : 'rgba(20,26,48,0.55)';
  // Grow each button's box a little, but keep it on screen. Buttons ringed together share a row,
  // except in a sheet, where they're stacked.
  const holes = rects.map((b) => {
    const x = Math.max(4, b.x - PAD), w = Math.min(W - 4, b.x + b.w + PAD) - x, h = b.h + PAD * 2;
    return { x, y: b.y - PAD, w, h, r: Math.min(h / 2, w / 2, w - h < 2 || s.id === 'exam' ? h : RADII.card + PAD) };
  }).sort((a, b) => a.x - b.x || a.y - b.y);
  const hole = holes[0] || null;
  // The card goes on whichever side of the hole has more room.
  const below = hole ? hole.y + hole.h / 2 < H / 2 : false;
  const cardPos = !hole ? { bottom: insets.bottom + (s.id === 'profile' ? 76 : SPACE.xl) }
    : below ? { top: hole.y + hole.h + SPACE.s } : { bottom: H - hole.y + SPACE.s };
  const last = n === STEPS;
  const cardW = Math.min(W - SPACE.m * 2, 520);
  if (s.sheet && !hole) return null;   // until the sheet is up
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* The dimming is drawn with a rounded hole; clear blockers around the hole stop taps
          everywhere except on the highlighted buttons. */}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path fill={s.clear ? 'transparent' : dim} fillRule="evenodd" d={[`M0 0H${W}V${H}H0Z`, ...holes.map((b) => rounded(b, b.r))].join(' ')} />
      </Svg>
      {s.sheet ? null : hole ? (<>
        <View style={[st.dim, { left: 0, right: 0, top: 0, height: Math.max(0, hole.y) }]} />
        <View style={[st.dim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
        {holes.map((b, i) => {
          const left = i ? holes[i - 1].x + holes[i - 1].w : 0;
          return <View key={i} style={[st.dim, { left, width: Math.max(0, b.x - left), top: hole.y, height: hole.h }]} />;
        })}
        <View style={[st.dim, { left: holes[holes.length - 1].x + holes[holes.length - 1].w, right: 0, top: hole.y, height: hole.h }]} />
      </>) : <View style={StyleSheet.absoluteFill} />}
      {holes.map((b, i) => (
        <View key={'r' + i} pointerEvents="none" style={[st.ring, { borderColor: c.goldFill, borderRadius: b.r, left: b.x, top: b.y, width: b.w, height: b.h }]} />
      ))}
      <FadeIn key={step} style={[st.card, { backgroundColor: c.surface, shadowColor: c.shadow, width: cardW, left: (W - cardW) / 2 }, cardPos]}
        accessibilityViewIsModal={!hole} accessibilityLiveRegion="polite">
        <View style={st.dots} accessible accessibilityLabel={`Step ${n} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[st.dot, { backgroundColor: i < n ? c.goldFill : c.line }]} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: SPACE.xxs, marginBottom: -SPACE.xxs }}>
          <Text style={[TYPE.title, { color: c.ink, flex: 1 }]}>{one ? 'How to recite' : say.title}</Text>
          {last ? null : <Button c={c} small kind="link" title="Skip" onPress={onSkip} textStyle={{ color: c.muted }} style={{ marginRight: -SPACE.xs }} />}
        </View>
        {points.map(([name, text]) => (
          <View key={name} style={{ marginTop: SPACE.xs, marginBottom: SPACE.xs }}>
            <Text style={[TYPE.bodyStrong, { color: c.gold }]}>{name}</Text>
            <Text style={[TYPE.body, { color: c.ink }]}>{text}</Text>
          </View>
        ))}
        <Text style={[TYPE.body, { color: c.ink, marginTop: SPACE.xxs }]}>{one ? 'Tap Type to begin.' : say.text}</Text>
        {s.button ? <Button c={c} title={s.id === 'praise' && !earned ? 'Continue' : s.button} onPress={onNext} style={{ marginTop: SPACE.m }} /> : null}
      </FadeIn>
    </View>
  );
}

const st = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 4, borderRadius: 2 },
  card: { position: 'absolute', borderRadius: RADII.card, padding: SPACE.l,
    shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
});
