// A row that slides left to delete. A short swipe stops with a red Delete button showing; a long
// one (past LONG of the row's width) deletes when let go. Built on React Native's own touch
// handling (no native module), so it ships in an update.
//
// `open` / onOpen(true|false): whether the Delete button is showing. The list keeps this, so only
// one row is open at a time. onSwiping(true|false) says when to stop the list scrolling.
// `gap` is the space the row leaves under itself, which the red doesn't cover.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { RADII, TYPE } from './theme';
import { haptic, useReducedMotion } from './ui';

const BUTTON = 96;   // how far a short swipe opens
const LONG = 0.55;   // share of the row's width that deletes without a tap
const START = 8;     // points sideways before it counts as a swipe

export default function SwipeRow({ c, enabled, open, onOpen, onSwiping, onDelete, gap = 0, children }) {
  const reduce = useReducedMotion();
  const [x] = useState(() => new Animated.Value(0));
  const [h] = useState(() => new Animated.Value(0));
  const [going, setGoing] = useState(false);       // sliding away after a delete
  const size = useRef({ width: 0, height: 0 });
  const touch = useRef(null);                      // { x, y } where the finger went down
  const swipe = useRef(null);                      // { base, at, past, last, v } while swiping
  const latest = useRef(onDelete);
  useEffect(() => { latest.current = onDelete; });

  const slide = (to, ms = 180) => Animated.timing(x, { toValue: to, duration: reduce ? 0 : ms, easing: Easing.out(Easing.cubic), useNativeDriver: false });
  useEffect(() => {
    if (!going && !swipe.current) slide(open ? -BUTTON : 0).start();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = () => {
    if (going) return;
    h.setValue(size.current.height);
    setGoing(true);
    Animated.sequence([
      slide(-size.current.width - 24),
      Animated.timing(h, { toValue: 0, duration: reduce ? 0 : 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start(() => latest.current());
  };

  const finish = (cancelled) => {
    const s = swipe.current;
    if (!s) return;
    swipe.current = null;
    onSwiping(false);
    if (!cancelled && s.past) { remove(); return; }
    const show = cancelled ? open : s.v < -0.3 ? true : s.v > 0.3 ? false : s.at < -BUTTON / 2;
    slide(show ? -BUTTON : 0).start();
    if (show !== open) onOpen(show);
  };

  const responder = {
    // Only remembers where the finger went down; taps and holds still go to the row.
    onStartShouldSetResponderCapture: (e) => { touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; return false; },
    onMoveShouldSetResponderCapture: (e) => {
      const t = touch.current;
      if (!enabled || going || !t || swipe.current || e.nativeEvent.touches.length > 1) return false;
      const dx = e.nativeEvent.pageX - t.x, dy = e.nativeEvent.pageY - t.y;
      return Math.abs(dx) > START && Math.abs(dx) > Math.abs(dy) * 1.5 && (dx < 0 || open);
    },
    onResponderGrant: (e) => {
      x.stopAnimation();
      const base = open ? -BUTTON : 0;
      swipe.current = { from: e.nativeEvent.pageX, base, at: base, past: false, last: { x: e.nativeEvent.pageX, t: Date.now() }, v: 0 };
      onSwiping(true);
    },
    onResponderMove: (e) => {
      const s = swipe.current;
      if (!s) return;
      const px = e.nativeEvent.pageX, now = Date.now();
      if (now > s.last.t) { s.v = (px - s.last.x) / (now - s.last.t); s.last = { x: px, t: now }; }
      s.at = Math.min(0, s.base + px - s.from);
      x.setValue(s.at);
      const past = size.current.width > 0 && s.at < -size.current.width * LONG;
      if (past !== s.past) { s.past = past; haptic.tap(); }
    },
    onResponderTerminationRequest: () => false,
    onResponderRelease: () => finish(false),
    onResponderTerminate: () => finish(true),
  };

  return (
    <Animated.View style={going ? { height: h, overflow: 'hidden' } : null}
      onLayout={(e) => { if (!going) size.current = e.nativeEvent.layout; }} {...responder}>
      {/* Hidden while closed, so no red shows at the card's rounded corners. */}
      <Animated.View accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        style={[StyleSheet.absoluteFill, { bottom: gap, borderRadius: RADII.card, backgroundColor: c.danger, alignItems: 'flex-end', overflow: 'hidden',
          opacity: x.interpolate({ inputRange: [-2, 0], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
        <Pressable onPress={() => { haptic.tap(); remove(); }} accessibilityRole="button" accessibilityLabel="Delete"
          style={({ pressed }) => [{ width: BUTTON, flex: 1, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
          <Text style={[TYPE.bodyStrong, { color: c.surface, fontSize: 16 }]}>Delete</Text>
        </Pressable>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }}>
        {children}
        {/* While Delete is showing, a tap on the row only closes it. */}
        {open ? (
          <View style={StyleSheet.absoluteFill}>
            <Pressable style={{ flex: 1 }} onPress={() => onOpen(false)} accessibilityRole="button" accessibilityLabel="Cancel" />
          </View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}
