// The guided introduction. It runs over the real app: first it helps someone memorize Psalm 119:11
// on the verse page, then it celebrates with them, then it shows them around briefly.
//
// Each step rings one real button (`at`, or the step's own id) and explains it in a card:
//   tap   the user presses the real button; the app calls tourDid(id) from its handler to move on
//   next  moves on with the card's button; the ringed button, if there is one, can be tried freely
//   wait  shows nothing while a real screen does the talking (typing, achievements, adding a verse)
// `clear` steps don't dim the screen, because there's something on it to read.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { FadeIn, RADII, SPACE, TYPE } from './theme';
import { Button } from './ui';

export const TOUR = [
  { id: 'speaker', act: 'tap', clear: true, title: 'Your first verse',
    text: 'Read it slowly, once or twice. Then tap the speaker to hear it read to you.' },
  { id: 'listen', at: 'speaker', act: 'next', clear: true, button: 'I’m ready', title: 'Say it along',
    text: 'It repeats until you turn it off. Read along out loud, as many times as you like.' },
  { id: 'words', act: 'tap', clear: true, title: 'Now without the words',
    text: 'You know more of it than you think. Tap here to hide the words.' },
  { id: 'say', at: 'words', act: 'next', clear: true, button: 'I know it', title: 'Say it from memory',
    text: 'Say the whole verse out loud. If you get stuck, tap here to peek.',
    again: { title: 'So close', text: 'Every try stores it a little deeper. Tap here to see the words again, and take your time.' } },
  { id: 'exam', act: 'tap', clear: true, title: 'Recite it',
    text: 'This is how a verse becomes memorized. Tap Recite, then choose Type.' },
  { id: 'typing', act: 'wait' },
  { id: 'praise', act: 'next', clear: true, button: 'See what I earned', title: 'You did it',
    text: 'You said the whole verse from memory. It’s yours now, wherever you go.' },
  { id: 'earned', act: 'wait' },
  { id: 'add', act: 'tap', title: 'Choose your next verse',
    text: 'Is there a verse you’ve always wanted to know by heart? Tap here to add it.' },
  { id: 'adding', act: 'wait' },
  { id: 'library', act: 'tap', title: 'Your verses live here',
    text: 'Come back any time to listen and recite. Now tap Collections, for whenever you want more to learn.' },
  { id: 'stats', act: 'tap', clear: true, title: 'Learn with others',
    text: 'Sets of verses other people share, including your friends, show up here to add in one tap. Now tap Profile.' },
  { id: 'profile', act: 'next', clear: true, button: 'Start storing up', title: 'See how far you’ve come',
    text: 'Your level, streak and achievements grow with every verse, and you can add friends to learn with. One verse at a time.' },
];
export const stepOf = (id) => TOUR.findIndex((s) => s.id === id);
const STEPS = TOUR.filter((s) => s.act !== 'wait').length;
const PAD = 6;

// An SVG path for a rounded rectangle, drawn the other way round so it cuts a hole.
function rounded({ x, y, w, h }, r) {
  return `M${x + r} ${y}A${r} ${r} 0 0 0 ${x} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}`
    + `H${x + w - r}A${r} ${r} 0 0 0 ${x + w} ${y + h - r}V${y + r}A${r} ${r} 0 0 0 ${x + w - r} ${y}Z`;
}

export function TourOverlay({ step, again, earned, rect, onNext, onSkip, c, insets }) {
  const { width: W, height: H } = useWindowDimensions();
  const s = TOUR[step];
  if (!s || s.act === 'wait') return null;
  const say = again && s.again ? s.again : s;
  const n = TOUR.slice(0, step + 1).filter((x) => x.act !== 'wait').length;
  const dim = c.scheme === 'dark' ? 'rgba(0,0,0,0.66)' : 'rgba(20,26,48,0.55)';
  // Grow the button's box a little, but keep it on screen.
  const hx = rect ? Math.max(4, rect.x - PAD) : 0;
  const hole = rect ? { x: hx, y: rect.y - PAD, w: Math.min(W - 4, rect.x + rect.w + PAD) - hx, h: rect.h + PAD * 2 } : null;
  // The card goes on whichever side of the hole has more room.
  const below = hole ? hole.y + hole.h / 2 < H / 2 : false;
  const cardPos = !hole ? { bottom: insets.bottom + (s.id === 'profile' ? 76 : SPACE.xl) }
    : below ? { top: hole.y + hole.h + SPACE.s } : { bottom: H - hole.y + SPACE.s };
  const last = n === STEPS;
  const r = hole ? Math.min(hole.h / 2, hole.w / 2, hole.w - hole.h < 2 || s.id === 'exam' ? hole.h : RADII.card + PAD) : 0;
  const cardW = Math.min(W - SPACE.m * 2, 520);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* The dimming is drawn with a rounded hole; clear blockers around the hole stop taps
          everywhere except on the highlighted button. */}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path fill={s.clear ? 'transparent' : dim} fillRule="evenodd" d={hole ? `M0 0H${W}V${H}H0Z ${rounded(hole, r)}` : `M0 0H${W}V${H}H0Z`} />
      </Svg>
      {hole ? (<>
        <View style={[st.dim, { left: 0, right: 0, top: 0, height: Math.max(0, hole.y) }]} />
        <View style={[st.dim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
        <View style={[st.dim, { left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.h }]} />
        <View style={[st.dim, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
        <View pointerEvents="none" style={[st.ring, { borderColor: c.goldFill, borderRadius: r, left: hole.x, top: hole.y, width: hole.w, height: hole.h }]} />
      </>) : <View style={StyleSheet.absoluteFill} />}
      <FadeIn key={step} style={[st.card, { backgroundColor: c.surface, shadowColor: c.shadow, width: cardW, left: (W - cardW) / 2 }, cardPos]}
        accessibilityViewIsModal={!hole} accessibilityLiveRegion="polite">
        <View style={st.dots} accessible accessibilityLabel={`Step ${n} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[st.dot, { backgroundColor: i < n ? c.goldFill : c.line }]} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: SPACE.xxs, marginBottom: -SPACE.xxs }}>
          <Text style={[TYPE.title, { color: c.ink, flex: 1 }]}>{say.title}</Text>
          {last ? null : <Button c={c} small kind="link" title="Skip" onPress={onSkip} textStyle={{ color: c.muted }} style={{ marginRight: -SPACE.xs }} />}
        </View>
        <Text style={[TYPE.body, { color: c.ink, marginTop: SPACE.xxs }]}>{say.text}</Text>
        {s.act === 'next' ? <Button c={c} title={s.id === 'praise' && !earned ? 'Continue' : s.button} onPress={onNext} style={{ marginTop: SPACE.m }} /> : null}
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
