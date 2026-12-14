// A list whose rows can be put in a new order: press and hold a row until it lifts, then drag it
// up or down; the other rows make room, and letting go drops it there. Built on React Native's
// own touch handling (no native module), so it ships in an update.
//
// renderRow(item, index, hold) draws a row; spread hold ({ onLongPress, onPressOut,
// delayLongPress }) onto the row's main Pressable.
// scroll = { get: () => ({ y, viewH, contentH }), to: (y) => scroll there }, for the ScrollView it
// sits in; edges = { top, bottom } in screen coordinates, past which it scrolls.
// onDrag(true/false) says when to stop the ScrollView scrolling by itself.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { haptic, useReducedMotion } from './ui';

const HOLD_MS = 350;

// One row, with its own offset for moving out of the way (or following the finger).
function Row({ k, up, onValue, onLayout, children }) {
  const [v] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => onValue(k, v), [k, v, onValue]);
  return (
    <Animated.View onLayout={onLayout}
      style={{ zIndex: up ? 10 : 0, transform: [{ translateY: v }, { scale: up ? 1.03 : 1 }],
        shadowColor: '#000', shadowOpacity: up ? 0.18 : 0, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: up ? 8 : 0 }}>
      {children}
    </Animated.View>
  );
}

export default function ReorderList({ items, keyOf, enabled = true, gap, onMove, onDrag, scroll, edges, renderRow }) {
  const reduce = useReducedMotion();
  const layout = useRef({});                  // key -> { y, h }
  const values = useRef({});                  // key -> Animated.Value for translateY
  const drag = useRef(null);                  // the drag in progress
  const timer = useRef(null);
  const [lifted, setLifted] = useState(null); // key of the lifted row
  const resetAfterMove = useRef(false);

  const onValue = useCallback((k, v) => { values.current[k] = v; }, []);
  const valueOf = (k) => values.current[k] || new Animated.Value(0);
  const keys = items.map(keyOf);

  // After a drop the list is drawn in its new order; only then do rows go back to no offset, so
  // nothing flickers back to its old place for a frame.
  useLayoutEffect(() => {
    if (!resetAfterMove.current) return;
    resetAfterMove.current = false;
    Object.values(values.current).forEach((v) => v.setValue(0));
  });

  const slot = (k) => (layout.current[k] ? layout.current[k].h + gap : 0);
  // Where the lifted row would go, from how far it has moved.
  const targetOf = (d, dy) => {
    const me = layout.current[keys[d.from]];
    if (!me) return d.from;
    const center = me.y + me.h / 2 + dy;
    let t = 0;
    keys.forEach((k, j) => {
      if (j === d.from || !layout.current[k]) return;
      const o = layout.current[k];
      if (o.y + o.h / 2 < center) t++;
    });
    return t;
  };
  const shiftOthers = (d, t) => {
    const room = slot(keys[d.from]);
    keys.forEach((k, j) => {
      if (j === d.from) return;
      const to = d.from < t && j > d.from && j <= t ? -room : t < d.from && j >= t && j < d.from ? room : 0;
      if (d.shifts[k] === to) return;
      d.shifts[k] = to;
      if (reduce) valueOf(k).setValue(to);
      else Animated.timing(valueOf(k), { toValue: to, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    });
  };

  const update = () => {
    const d = drag.current;
    if (!d) return;
    const dy = d.pageY - d.startPageY + (scroll.get().y - d.startScroll);
    valueOf(keys[d.from]).setValue(dy);
    const t = targetOf(d, dy);
    if (t !== d.to) { d.to = t; haptic.tap(); shiftOthers(d, t); }
  };

  // Scrolls while the row is held near the top or bottom of the screen.
  const tick = () => {
    const d = drag.current;
    if (!d) return;
    const over = d.pageY < edges.top ? d.pageY - edges.top : d.pageY > edges.bottom ? d.pageY - edges.bottom : 0;
    if (over) {
      const now = scroll.get();
      const most = Math.max(0, now.contentH - now.viewH);
      const step = Math.sign(over) * Math.min(14, 2 + Math.abs(over) / 5);
      const y = Math.min(most, Math.max(0, now.y + step));
      if (y !== now.y) { scroll.to(y); update(); }
    }
    timer.current = requestAnimationFrame(tick);
  };

  const start = (i, e) => {
    if (!enabled || drag.current || items.length < 2) return;
    const pageY = e.nativeEvent.pageY;
    drag.current = { from: i, to: i, startPageY: pageY, pageY, startScroll: scroll.get().y, moved: false, shifts: {} };
    haptic.tap();
    setLifted(keys[i]);
    onDrag(true);
    timer.current = requestAnimationFrame(tick);
  };

  const drop = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    cancelAnimationFrame(timer.current);
    const k = keys[d.from], me = layout.current[k];
    const t = d.to;
    let end = 0;
    if (me && t !== d.from) {
      const o = layout.current[keys[t]];
      end = t > d.from ? o.y + o.h - (me.y + me.h) : o.y - me.y;
    }
    const finish = () => {
      setLifted(null);
      onDrag(false);
      if (t !== d.from) { resetAfterMove.current = true; onMove(d.from, t); } else Object.values(values.current).forEach((v) => v.setValue(0));
    };
    if (reduce) finish();
    else Animated.timing(valueOf(k), { toValue: end, duration: 140, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(finish);
  };

  // Once a row is held, the list takes over the touch so it can follow the finger.
  const responder = {
    onMoveShouldSetResponderCapture: () => { if (!drag.current) return false; drag.current.moved = true; return true; },
    onResponderTerminationRequest: () => false,
    onResponderMove: (e) => { if (drag.current) { drag.current.pageY = e.nativeEvent.pageY; update(); } },
    onResponderRelease: drop,
    onResponderTerminate: drop,
  };

  return (
    <View {...responder}>
      {/* The handlers below read the drag only when touched, never while drawing. */}
      {/* eslint-disable-next-line react-hooks/refs */}
      {items.map((item, i) => {
        const k = keys[i], up = lifted === k;
        const hold = {
          delayLongPress: HOLD_MS,
          onLongPress: (e) => start(i, e),
          // Let go without moving: put it back.
          onPressOut: () => { if (drag.current && !drag.current.moved) drop(); },
        };
        return (
          <Row key={k} k={k} up={up} onValue={onValue}
            onLayout={(e) => { const { y, height } = e.nativeEvent.layout; layout.current[k] = { y, h: height }; }}>
            {renderRow(item, i, hold)}
          </Row>
        );
      })}
    </View>
  );
}
