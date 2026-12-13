// The first-time tour. It runs over the real app: each step dims the screen, leaves a hole
// around one real button, and explains it. On "tap" steps the hole lets the tap through, so the
// user does the real thing (open the collection, play the verse, take the test); the app calls
// tourDid(id) from that button's handler to move on. "next" steps move on with the Next button.
// "wait" steps show nothing while the user is in the exam menu or typing.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { FadeIn, RADII, SPACE, TYPE } from './theme';
import { Button } from './ui';

export const TOUR = [
  { id: 'folder', act: 'tap', title: 'Your collections',
    text: 'A collection holds the verses you are learning. Your first verse is in First verses. Tap it to open it.' },
  { id: 'verse', act: 'tap', title: 'Hear a verse',
    text: 'Tap the headphones to hear the verse read aloud. It repeats until you stop it, so you can listen as long as you like.' },
  { id: 'speaker', act: 'next', title: 'The speaker',
    text: 'Turns the reading off and on. It is filled in while the verse is playing.' },
  { id: 'words', act: 'tap', title: 'The words',
    text: 'Tap to see the whole verse written out. Tap again to go back to the reference.' },
  { id: 'exam', act: 'tap', title: 'Recite it',
    text: 'When you know it, tap Recite and choose Type. Type the first letter of each word from memory. Get every word right and the verse is memorized.' },
  { id: 'typing', act: 'wait' },
  { id: 'closeVerse', act: 'tap', title: 'Back',
    text: 'Tap the arrow to go back to the collection.' },
  { id: 'textBtn', act: 'next', title: 'Read without listening',
    text: 'Tap a verse to see it written out, without reading it aloud. The three dots hold Recite and more.' },
  { id: 'home', act: 'tap', place: 'bottom', title: 'Back to My Verses',
    text: 'Once you recite a verse, it says Memorized. Tap the arrow to see all your collections.' },
  { id: 'library', act: 'next', title: 'Collections',
    text: 'Featured collections chosen by the Stored Up team, and Community collections shared by your friends, to add in one tap. View all searches them by name.' },
  { id: 'stats', act: 'next', title: 'Profile',
    text: 'Your profile and friends, then your points, level and streak, your achievements, and every verse of the Bible you have heard or memorized.' },
];
const STEPS = TOUR.filter((s) => s.act !== 'wait').length;
const PAD = 6;

// An SVG path for a rounded rectangle, drawn the other way round so it cuts a hole.
function rounded({ x, y, w, h }, r) {
  return `M${x + r} ${y}A${r} ${r} 0 0 0 ${x} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}`
    + `H${x + w - r}A${r} ${r} 0 0 0 ${x + w} ${y + h - r}V${y + r}A${r} ${r} 0 0 0 ${x + w - r} ${y}Z`;
}

export function TourOverlay({ step, rect, onNext, onSkip, c, insets }) {
  const { width: W, height: H } = useWindowDimensions();
  const s = TOUR[step];
  if (!s || s.act === 'wait') return null;
  const n = TOUR.slice(0, step + 1).filter((x) => x.act !== 'wait').length;
  const dim = c.scheme === 'dark' ? 'rgba(0,0,0,0.66)' : 'rgba(20,26,48,0.55)';
  // Grow the button's box a little, but keep it on screen.
  const hx = rect ? Math.max(4, rect.x - PAD) : 0;
  const hole = rect ? { x: hx, y: rect.y - PAD, w: Math.min(W - 4, rect.x + rect.w + PAD) - hx, h: rect.h + PAD * 2 } : null;
  // The card goes on whichever side of the hole has more room.
  const below = hole ? hole.y + hole.h / 2 < H / 2 : false;
  const cardPos = !hole || s.place === 'bottom' ? { bottom: insets.bottom + SPACE.xl }
    : below ? { top: hole.y + hole.h + SPACE.s } : { bottom: H - hole.y + SPACE.s };
  const last = n === STEPS;
  const r = hole ? Math.min(hole.h / 2, hole.w / 2, RADII.card + PAD) : 0;
  const cardW = Math.min(W - SPACE.m * 2, 520);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* The dimming is drawn with a rounded hole; clear blockers around the hole stop taps
          everywhere except on the highlighted button. */}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path fill={dim} fillRule="evenodd" d={hole ? `M0 0H${W}V${H}H0Z ${rounded(hole, r)}` : `M0 0H${W}V${H}H0Z`} />
      </Svg>
      {hole ? (<>
        <View style={[st.dim, { left: 0, right: 0, top: 0, height: Math.max(0, hole.y) }]} />
        <View style={[st.dim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
        <View style={[st.dim, { left: 0, width: Math.max(0, hole.x), top: hole.y, height: hole.h }]} />
        <View style={[st.dim, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
        {/* On Next steps the button is only pointed at, not pressed. */}
        {s.act === 'next' ? <View style={[st.dim, { left: hole.x, top: hole.y, width: hole.w, height: hole.h }]} /> : null}
        <View pointerEvents="none" style={[st.ring, { borderColor: c.goldFill, borderRadius: r, left: hole.x, top: hole.y, width: hole.w, height: hole.h }]} />
      </>) : <View style={StyleSheet.absoluteFill} />}
      <FadeIn key={step} style={[st.card, { backgroundColor: c.surface, shadowColor: c.shadow, width: cardW, left: (W - cardW) / 2 }, cardPos]}
        accessibilityViewIsModal accessibilityLiveRegion="polite">
        <Text style={[TYPE.label, { color: c.gold }]}>{n} of {STEPS}</Text>
        <Text style={[TYPE.title, { color: c.ink, marginTop: 2 }]}>{s.title}</Text>
        <Text style={[TYPE.body, { color: c.ink, marginTop: 6 }]}>{s.text}</Text>
        <View style={{ flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.s }}>
          {last ? null : <Button c={c} small kind="secondary" title="Skip tour" onPress={onSkip} style={{ flex: 1 }} />}
          {s.act === 'next' ? <Button c={c} small title={last ? 'Done' : 'Next'} onPress={onNext} style={{ flex: 1 }} /> : null}
        </View>
      </FadeIn>
    </View>
  );
}

const st = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2 },
  card: { position: 'absolute', borderRadius: RADII.card, padding: SPACE.l,
    shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
});
