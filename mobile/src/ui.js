// Reusable components for the design system. Every color, font, size and radius comes from
// theme.js tokens, so these can be used on any screen. All motion respects Reduce Motion.
import * as Haptics from 'expo-haptics';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { BookSymbol } from './bookSymbols';

import { cardStyle, Icon, MARGIN, RADII, SPACE, TOUCH, TYPE } from './theme';

const ease = Easing.out(Easing.cubic);
export const fmt = (n) => Number(n).toLocaleString('en-US');

// ---------- Reduce Motion and haptics ----------
let reduceMotion = false;
const subs = new Set();
const setReduce = (r) => { reduceMotion = !!r; subs.forEach((f) => f()); };
AccessibilityInfo.isReduceMotionEnabled?.().then(setReduce).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce);
export function useReducedMotion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => reduceMotion);
}

export const haptic = {
  tap: () => { if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {}); },
  success: () => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  error: () => { if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {}); },
};

// Animates from 0 to `to` when it mounts or `to` changes.
function useGrow(to, duration = 900, delay = 120) {
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: to, duration: reduce ? 0 : duration, delay: reduce ? 0 : delay, easing: ease, useNativeDriver: false }).start();
  }, [v, to, duration, delay, reduce]);
  return v;
}

// ---------- Building blocks ----------
export function Card({ c, style, children, ...rest }) {
  return <View style={[cardStyle(c), { padding: SPACE.l }, style]} {...rest}>{children}</View>;
}

// A number that counts up to `value`.
export function CountUp({ value, style, format = fmt, duration = 900, ...rest }) {
  const v = useGrow(value, duration);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = v.addListener(({ value: x }) => setShown(Math.round(x)));
    return () => v.removeListener(id);
  }, [v]);
  return <Text style={[TYPE.num, style]} {...rest}>{format(shown)}</Text>;
}

const ACircle = Animated.createAnimatedComponent(Circle);
// A progress ring. Put the label in `children`; give VoiceOver the meaning in `label`.
export function Ring({ c, frac, size = 72, width = 7, color, track, label, children }) {
  const r = (size - width) / 2, C = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  const v = useGrow(f);
  const offset = v.interpolate({ inputRange: [0, 1], outputRange: [C, 0] });
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(f * 100) }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track || c.soft} strokeWidth={width} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color || c.goldFill} strokeWidth={width} fill="none"
          strokeLinecap="round" strokeDasharray={`${C} ${C}`} strokeDashoffset={offset} strokeOpacity={f > 0 ? 1 : 0} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}

// A progress bar. A started bar always shows a visible sliver.
export function Bar({ c, frac, color, track, height = 8, label }) {
  const f = frac > 0 ? Math.max(0.025, Math.min(1, frac)) : 0;
  const v = useGrow(f);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(frac * 100) }}
      style={{ height, borderRadius: height, backgroundColor: track || c.soft, overflow: 'hidden' }}>
      <Animated.View style={{ height, borderRadius: height, backgroundColor: color || c.goldFill,
        width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
    </View>
  );
}

export function Button({ c, title, onPress, kind = 'primary', icon, style, textStyle, small, ...rest }) {
  const primary = kind === 'primary', link = kind === 'link';
  const fg = primary ? c.accentInk : link ? c.ink : c.ink;
  return (
    <Pressable accessibilityRole="button" onPress={() => { haptic.tap(); onPress && onPress(); }} {...rest}
      style={({ pressed }) => [{
        minHeight: TOUCH, paddingHorizontal: link ? SPACE.xs : small ? SPACE.m : SPACE.l, borderRadius: RADII.inner,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs,
        backgroundColor: primary ? c.accent : link ? 'transparent' : c.surface,
        borderWidth: kind === 'secondary' ? 1 : 0, borderColor: c.line,
      }, pressed && { opacity: 0.6, transform: [{ scale: 0.98 }] }, style]}>
      {icon ? <Icon name={icon} color={fg} size={18} /> : null}
      <Text style={[TYPE.bodyStrong, { color: fg }, small && { fontSize: 14 }, textStyle]}>{title}</Text>
    </Pressable>
  );
}

export function SectionHeader({ c, title, count, action, onAction, style }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginTop: SPACE.xxl, marginBottom: SPACE.s }, style]}>
      <Text style={[TYPE.section, { color: c.ink }]} accessibilityRole="header">{title}</Text>
      {count != null ? (
        <View style={{ marginLeft: SPACE.xs, paddingHorizontal: SPACE.xs, height: 22, minWidth: 22, borderRadius: 11,
          backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[TYPE.label, TYPE.num, { color: c.muted }]}>{fmt(count)}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {action ? <Button c={c} kind="link" title={action} onPress={onAction} style={{ marginRight: -SPACE.xs }} /> : null}
    </View>
  );
}

// ---------- Streak chip ----------
export function StreakChip({ c, days, onPress }) {
  const on = days > 0;
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      accessibilityLabel={on ? `${days}-day streak` : 'No streak yet. Practice today to start one.'}
      style={({ pressed }) => [{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: SPACE.s + 2, borderRadius: RADII.pill,
        backgroundColor: on ? c.emberSoft : c.soft }, pressed && { opacity: 0.6 }]}>
      <Icon name="flame" filled={on} color={on ? c.emberFill : c.faint} size={20} />
      <Text style={[TYPE.bodyStrong, TYPE.num, { color: on ? c.ember : c.muted, fontSize: 16 }]}>{fmt(days)}</Text>
    </Pressable>
  );
}

// The gear at the top right of each tab.
export function SettingsButton({ c, onPress, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={4}
      style={({ pressed }) => [{ width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center',
        marginRight: -10 }, pressed && { opacity: 0.6 }, style]}>
      <Icon name="gear" color={c.ink} />
    </Pressable>
  );
}

// ---------- Hero card (points, level, progress to next level) ----------
export function HeroCard({ c, points, level }) {
  const reduce = useReducedMotion();
  const gid = 'hero' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [w, setW] = useState(0);
  const [shine] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce || !w) return;
    Animated.timing(shine, { toValue: 1, duration: 1500, delay: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [shine, reduce, w]);
  const next = level.next;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[cardStyle(c), { borderColor: c.goldSoft, padding: SPACE.xl, overflow: 'hidden' }]}
      accessible accessibilityLabel={`Level ${level.n}, ${level.name}. ${points} points.${next ? ` ${next.need} points to level ${next.n}, ${next.name}.` : ''}`}>
      {/* The plain layer gives the drawing the card's full size; on iOS "100%" would leave out the padding. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c.goldGrad[0]} />
              <Stop offset="1" stopColor={c.goldGrad[1]} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid})`} />
        </Svg>
      </View>
      {w ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -40, bottom: -40, width: 70,
          backgroundColor: '#FFFFFF', opacity: c.scheme === 'dark' ? 0.06 : 0.35,
          transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-120, w + 60] }) }, { rotate: '18deg' }] }} />
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[TYPE.label, { color: c.gold, flex: 1 }]}>Level {level.n} · {level.name}</Text>
        <Medallion c={c} size={36} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs, marginTop: SPACE.xs }}>
        <CountUp value={points} style={[TYPE.statHero, { color: c.ink }]} />
        <Text style={[TYPE.body, { color: c.muted }]}>points</Text>
      </View>
      <View style={{ marginTop: SPACE.m }}>
        <Bar c={c} frac={level.frac} color={c.goldFill} track={c.scheme === 'dark' ? 'rgba(243,236,221,0.10)' : 'rgba(27,36,64,0.08)'} height={8}
          label={`Level progress, ${Math.round(level.frac * 100)} percent`} />
      </View>
      <Text style={[TYPE.caption, TYPE.num, { color: c.muted, marginTop: SPACE.xs }]}>
        {next ? `${fmt(next.need)} points to Level ${next.n} · ${next.name}` : 'Highest level reached'}
      </Text>
    </View>
  );
}

// The small gold lozenge that marks points.
export function Medallion({ c, size = 36 }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.goldFill,
      alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="coin" color={c.goldDeep} size={size * 0.5} />
    </View>
  );
}

// ---------- Daily goal ----------
export function DailyGoal({ c, done, goal, onPractice, hideButton }) {
  const met = done >= goal;
  return (
    <Card c={c} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.m }}>
      <Ring c={c} frac={done / goal} size={76} width={8} color={met ? c.successFill : c.goldFill}
        label={`Daily goal, ${Math.min(done, goal)} of ${goal} verses`}>
        {met ? <Icon name="check" color={c.success} size={26} />
          : <Text style={[TYPE.title, TYPE.num, { color: c.ink }]}>{done}<Text style={{ color: c.faint, fontSize: 17 }}>/{goal}</Text></Text>}
      </Ring>
      <View style={{ flex: 1 }}>
        <Text style={[TYPE.bodyStrong, TYPE.num, { color: c.ink }]}>{Math.min(done, goal)} of {goal} verses today</Text>
        {hideButton ? null : <Button c={c} small title={met ? 'Keep going' : 'Practice'} kind={met ? 'secondary' : 'primary'}
          onPress={onPractice} style={{ alignSelf: 'flex-start', marginTop: SPACE.s }} />}
      </View>
    </Card>
  );
}

// ---------- Week strip ----------
export function WeekStrip({ c, days, practiced }) {
  return (
    <Card c={c}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', marginBottom: SPACE.m }}>
        <Text style={[TYPE.bodyStrong, { color: c.ink, flex: 1 }]}>This week</Text>
        <Text style={[TYPE.caption, TYPE.num, { color: c.muted }]}>{practiced} of 7 days</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {days.map((d, i) => <Day key={d.key} c={c} d={d} i={i} />)}
      </View>
    </Card>
  );
}
function Day({ c, d, i }) {
  const done = d.state === 'done';
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay: reduce ? 0 : 150 + i * 55, friction: 6, tension: 120, useNativeDriver: true }).start();
  }, [v, i, reduce]);
  const size = 38;
  const label = `${d.name}${d.isToday ? ', today' : ''}: ${done ? 'practiced' : d.state === 'future' ? 'upcoming' : 'not practiced'}`;
  return (
    <View style={{ alignItems: 'center', gap: 6 }} accessible accessibilityLabel={label}>
      <Text style={[TYPE.label, { color: d.isToday ? c.ink : c.muted, fontFamily: d.isToday ? TYPE.bodyStrong.fontFamily : TYPE.label.fontFamily }]}>{d.letter}</Text>
      <Animated.View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: done ? c.emberFill : d.state === 'future' ? 'transparent' : c.soft,
        borderWidth: d.isToday ? 2 : d.state === 'future' ? 1 : 0,
        borderColor: d.isToday ? (done ? c.ember : c.accent) : c.line,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: v }}>
        {done ? <Icon name="flame" filled color="#FFFFFF" size={18} /> : null}
      </Animated.View>
    </View>
  );
}

// ---------- Stat tile ----------
export function StatTile({ c, icon, tint, tintSoft, value, label, delta, unit, style }) {
  return (
    <Card c={c} style={[{ flex: 1, padding: SPACE.m, minHeight: 140 }, style]}
      accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}${delta ? `, ${delta}` : ''}`}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: tintSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} color={tint} size={19} filled={icon === 'flame'} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: SPACE.s }}>
        <CountUp value={value} style={[TYPE.stat, { color: c.ink }]} />
        {unit ? <Text style={[TYPE.caption, { color: c.muted }]}>{unit}</Text> : null}
      </View>
      <Text style={[TYPE.caption, { color: c.muted }]} numberOfLines={1}>{label}</Text>
      {delta ? <Text style={[TYPE.label, TYPE.num, { color: c.success, marginTop: SPACE.xxs, fontSize: 12 }]}>{delta}</Text> : null}
    </Card>
  );
}

// ---------- Book tile ----------
export function BookTile({ c, name, mem, frac, chapters, dim, onPress }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress && onPress(); }} accessibilityRole="button"
      accessibilityLabel={dim ? `${name}, not started. Open in Bible` : `${name}, ${mem} verses memorized. Continue`}
      style={({ pressed }) => [cardStyle(c), { flex: 1, padding: SPACE.m, minHeight: 128, opacity: dim ? 0.55 : 1 },
        dim && { shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent' }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Text style={[TYPE.title, { color: c.ink, fontSize: 21, flex: 1 }]} numberOfLines={1}>{name}</Text>
        <Ring c={c} frac={frac} size={32} width={4} color={c.successFill} />
      </View>
      <Text style={[TYPE.bodyStrong, TYPE.num, { color: dim ? c.muted : c.ink, marginTop: SPACE.xs }]}>
        {dim ? 'Not started' : `${fmt(mem)} ${mem === 1 ? 'verse' : 'verses'}`}
      </Text>
      {chapters ? <Text style={[TYPE.caption, { color: c.muted }]} numberOfLines={1}>{chapters}</Text> : null}
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: SPACE.s }}>
        <Text style={[TYPE.label, { color: dim ? c.muted : c.ink }]}>{dim ? 'Start' : 'Continue'}</Text>
        <Icon name="chev" color={dim ? c.muted : c.ink} size={16} />
      </View>
    </Pressable>
  );
}

// ---------- Badges ----------
// Earned badges are gold medallions; unearned ones are quiet outlines (with a lock-free hint and progress).
// A book's achievements all show that book's symbol (pass book), told apart by marks on the rim
// (marks: 1, 2, 3...) or a laurel for the Finisher. Other achievements show an icon.
export function BadgeArt({ c, icon, earned, size = 56, book, marks, laurel }) {
  const gid = 'badge' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const r = size / 2;
  const ink = earned ? c.goldDeep : c.faint;
  const rim = r * 0.87, pip = Math.max(1.2, size * 0.026);
  const at = (deg) => [r + rim * Math.cos((deg * Math.PI) / 180), r + rim * Math.sin((deg * Math.PI) / 180)];
  const hasBook = typeof book === 'number';
  const sym = size * 0.52;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.scheme === 'dark' ? '#EDD08C' : '#E8C46E'} />
            <Stop offset="1" stopColor={c.goldFill} />
          </LinearGradient>
        </Defs>
        {earned ? (<>
          <Circle cx={r} cy={r} r={r - 1} fill={`url(#${gid})`} />
          <Circle cx={r} cy={r} r={r * 0.76} fill="none" stroke={c.goldDeep} strokeOpacity={0.35} strokeWidth={1.2} />
        </>) : (
          <Circle cx={r} cy={r} r={r - 1.5} fill={c.soft} stroke={c.faint} strokeOpacity={0.6} strokeWidth={1.4} strokeDasharray="3 4" />
        )}
        {marks ? Array.from({ length: marks }, (_, i) => {
          const [x, y] = at(-90 + (i - (marks - 1) / 2) * 22);
          return <Circle key={i} cx={x} cy={y} r={pip} fill={ink} />;
        }) : null}
        {laurel ? Array.from({ length: 18 }, (_, i) => {
          const deg = i < 9 ? 120 + i * 14 : 60 - (i - 9) * 14;
          const [x, y] = at(deg);
          return <Ellipse key={i} cx={x} cy={y} rx={size * 0.022} ry={size * 0.041} fill={ink}
            transform={`rotate(${deg + 90} ${x} ${y})`} />;
        }) : null}
        {hasBook ? <BookSymbol book={book} color={ink} x={r - sym / 2} y={r - sym / 2} size={sym} /> : null}
      </Svg>
      {hasBook ? null : (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <Icon name={icon} color={ink} size={size * 0.46} />
        </View>
      )}
    </View>
  );
}

// The art for an achievement object.
export const badgeArtProps = (b) => (b.kind === 'book' ? { book: b.book, marks: b.marks, laurel: b.laurel } : { icon: b.icon });

export function BadgeTile({ c, badge, width = 116, onPress, label }) {
  const { name, earned, cur, goal } = badge;
  return (
    <Pressable onPress={onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${name}, ${badge.points || 0} points, ${earned ? 'earned' : `not earned yet, ${cur} of ${goal}. ${badge.hint}`}`}
      style={[cardStyle(c), { width, padding: SPACE.s, paddingTop: SPACE.m, alignItems: 'center', minHeight: 150 },
        !earned && { shadowOpacity: 0, elevation: 0 }]}>
      <BadgeArt c={c} {...badgeArtProps(badge)} earned={earned} />
      <Text style={[TYPE.label, { color: earned ? c.ink : c.muted, textAlign: 'center', marginTop: SPACE.xs }]} numberOfLines={2}>{label || name}</Text>
      <Text style={[TYPE.caption, TYPE.num, { color: earned ? c.gold : c.faint, fontSize: 12, marginTop: 2 }]}>{fmt(badge.points || 0)} points</Text>
      <View style={{ flex: 1 }} />
      {earned ? (
        <Text style={[TYPE.caption, { color: c.gold, fontSize: 12, marginTop: SPACE.xxs }]}>Earned</Text>
      ) : (
        <View style={{ alignSelf: 'stretch', marginTop: SPACE.xs }}>
          <Bar c={c} frac={cur / goal} height={4} color={c.goldFill} />
          <Text style={[TYPE.caption, TYPE.num, { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 4 }]}>{fmt(cur)} / {fmt(goal)}</Text>
        </View>
      )}
    </Pressable>
  );
}

// ---------- Bottom sheet ----------
// Slides up over a dimmed screen. Keeps drawing its last content while it slides away.
// onHidden runs once the sheet has fully gone, when iOS can show another pop-up.
export function Sheet({ c, show, onClose, onHidden, children }) {
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(show);
  const [kept, setKept] = useState(children);
  if (show && kept !== children) setKept(children);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    if (!mounted) return;
    Animated.timing(v, { toValue: show ? 1 : 0, duration: reduce ? 0 : 340, easing: ease, useNativeDriver: true })
      .start(({ finished }) => { if (finished && !show) setMounted(false); });
  }, [show, v, mounted, reduce]);
  const was = useRef(mounted);
  useEffect(() => {
    if (was.current && !mounted && onHidden) setTimeout(onHidden, 50);
    was.current = mounted;
  }, [mounted]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!mounted) return null;
  return (
    <Modal transparent visible onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim, opacity: v }]}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center',
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [500, 0] }) }] }}>
        <View style={{ width: '100%', maxWidth: 560, backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
          paddingHorizontal: MARGIN + 4, paddingTop: SPACE.s, paddingBottom: SPACE.xxl + 8, overflow: 'hidden' }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginBottom: SPACE.m }} />
          {show ? children : kept}
        </View>
      </Animated.View>
    </Modal>
  );
}

// A short burst of gold, sage and ember paper. Nothing at all with Reduce Motion on.
export function Confetti({ c, count = 40, width = 360 }) {
  const reduce = useReducedMotion();
  const [pieces] = useState(() => Array.from({ length: count }, (_, i) => ({
    v: new Animated.Value(0),
    x: width / 2 + (Math.random() - 0.5) * 60, dx: (Math.random() - 0.5) * width * 1.1, up: 80 + Math.random() * 120,
    turn: (Math.random() - 0.5) * 900, color: i % 4, w: 5 + Math.random() * 4, delay: Math.random() * 140,
  })));
  useEffect(() => {
    if (reduce) return;
    Animated.stagger(4, pieces.map((p) => Animated.timing(p.v, { toValue: 1, duration: 2300, delay: 320 + p.delay, easing: Easing.out(Easing.quad), useNativeDriver: true }))).start();
  }, [pieces, reduce]);
  if (reduce) return null;
  const colors = [c.goldFill, c.successFill, c.emberFill, c.gold];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 360 }}>
      {pieces.map((p, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: p.x, top: 120, width: p.w, height: p.w * 1.6, borderRadius: 1.5,
          backgroundColor: colors[p.color],
          opacity: p.v.interpolate({ inputRange: [0, 0.04, 0.8, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
            { translateY: p.v.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, -p.up, 160] }) },
            { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.turn}deg`] }) },
          ] }} />
      ))}
    </View>
  );
}

// The empty-state illustration: an oil lamp (Psalm 119:105, "a lamp to my feet").
export function LampArt({ c, width = 150 }) {
  const h = width * 0.66;
  return (
    <Svg width={width} height={h} viewBox="0 0 150 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Circle cx="112" cy="30" r="30" fill={c.goldFill} opacity={0.12} />
      <Circle cx="112" cy="31" r="17" fill={c.goldFill} opacity={0.2} />
      <Path fill={c.goldFill} d="M112 12c4.5 7 9.5 11.5 9.5 18.5a9.5 9.5 0 0 1-19 0c0-7 5-11.5 9.5-18.5z" />
      <Path fill={c.surface} opacity={0.85} d="M112 24c2 3.6 4 5.8 4 8.6a4 4 0 0 1-8 0c0-2.8 2-5 4-8.6z" />
      <Path fill={c.accent} d="M24 58h70l14-12c2.4-2 5.6.6 4.2 3.2L101 67c-5 12-18 18-38 18S29 79 24 58z" />
      <Path fill="none" stroke={c.accent} strokeWidth={4} strokeLinecap="round" d="M28 62c-12-1-14-15-3-16" />
      <Rect x="46" y="86" width="34" height="6" rx="3" fill={c.accent} />
      <Path fill="none" stroke={c.goldFill} strokeWidth={2} strokeLinecap="round" opacity={0.8} d="M44 66h36" />
    </Svg>
  );
}
