import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable } from 'react-native';

// ---------- Design tokens ----------
// Warm ivory pages, white cards, deep navy ink. Gold is for points and rewards: goldFill for
// shapes, gold (darker) for text so it passes WCAG AA on ivory. Sage green means memorized,
// ember orange means streaks. Old keys (card, line, soft, green...) stay so every screen keeps working.
export const LIGHT = {
  scheme: 'light',
  bg: '#FAF7F0', surface: '#FFFFFF', card: '#FFFFFF', border: 'rgba(27,36,64,0.07)', shadow: '#1B2440',
  ink: '#1B2440', muted: '#5B6478', faint: '#8C93A3', line: '#E8E2D4', soft: '#F1ECE1',
  accent: '#1B2440', accentInk: '#FAF7F0', accentSoft: '#E8EBF3',
  gold: '#7A5A14', goldFill: '#D4A94A', goldDeep: '#5E4410', goldInk: '#FFFFFF', goldSoft: '#F6EBCF', goldGrad: ['#FFF9EA', '#F4E2B6'],
  heard: '#E4E8F1',
  green: '#5E9C76', success: '#3B6E51', successFill: '#5E9C76', successSoft: '#E3EFE6',
  ember: '#9A4513', emberFill: '#E0702E', emberSoft: '#FBE7D9',
  danger: '#A63A2F', scrim: 'rgba(14,20,36,0.45)',
  // Bible tab verse boxes: kept exactly as they were.
  boxEmpty: '#EEEEE9', boxHeardFaint: '#F6E2A6', boxHeard: '#DDB45E', boxMem: '#86BD95',
};
export const DARK = {
  scheme: 'dark',
  // Soft charcoal, close to iPhone's own dark mode, with the same warm ivory text and gold.
  bg: '#1C1C1E', surface: '#2A2A2D', card: '#2A2A2D', border: 'rgba(242,240,234,0.08)', shadow: '#000000',
  ink: '#F2F0EA', muted: '#A6A6AB', faint: '#8E8E94', line: '#3A3A3E', soft: '#333336',
  accent: '#F2F0EA', accentInk: '#1C1C1E', accentSoft: '#3A3A3E',
  gold: '#E3C27A', goldFill: '#D9B45E', goldDeep: '#3D2C08', goldInk: '#1B1403', goldSoft: '#3D3526', goldGrad: ['#3A3222', '#2A2A2D'],
  heard: '#3A3A3E',
  green: '#6FB48A', success: '#8CCBA4', successFill: '#6FB48A', successSoft: '#243A2D',
  ember: '#F5A06A', emberFill: '#F08A4B', emberSoft: '#3E2D23',
  danger: '#F08A78', scrim: 'rgba(0,0,0,0.55)',
  boxEmpty: '#2E2E31', boxHeardFaint: '#605644', boxHeard: '#E6C06A', boxMem: '#5E9C70',
};

// Fonts: EB Garamond (the classic Bible face) for titles and big numbers, Inter for everything else.
export const SERIF = 'EBGaramond_400Regular';
export const SERIF_M = 'EBGaramond_500Medium';
export const SERIF_I = 'EBGaramond_400Regular_Italic';
export const BODY = 'Inter_400Regular';
export const BOLD = 'Inter_500Medium';
export const HEAVY = 'Inter_600SemiBold';

const NUM = { fontVariant: ['lining-nums', 'tabular-nums'] };
// Type scale. Spread these into styles and add a color.
export const TYPE = {
  display: { fontFamily: SERIF_M, fontSize: 36, lineHeight: 42, letterSpacing: -0.4 },
  title: { fontFamily: SERIF_M, fontSize: 24, lineHeight: 30 },
  section: { fontFamily: SERIF_M, fontSize: 21, lineHeight: 26 },
  stat: { fontFamily: SERIF_M, fontSize: 30, lineHeight: 34, ...NUM },
  statHero: { fontFamily: SERIF_M, fontSize: 44, lineHeight: 48, letterSpacing: -0.5, ...NUM },
  body: { fontFamily: BODY, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: HEAVY, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: BOLD, fontSize: 13, lineHeight: 17 },
  caption: { fontFamily: BODY, fontSize: 13, lineHeight: 17 },
  num: NUM,
};
// 8pt grid. MARGIN is the screen edge.
export const SPACE = { xxs: 4, xs: 8, s: 12, m: 16, l: 20, xl: 24, xxl: 32, xxxl: 40 };
export const MARGIN = 20;
export const RADII = { card: 20, inner: 12, pill: 999 };
export const TOUCH = 44;
export const shadow = (c) => ({
  shadowColor: c.shadow, shadowOpacity: c.scheme === 'dark' ? 0.35 : 0.06,
  shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2,
});
export const cardStyle = (c) => ({
  backgroundColor: c.surface, borderRadius: RADII.card, borderWidth: 1, borderColor: c.border, ...shadow(c),
});

export const FADE_MS = 260;
const ease = Easing.out(Easing.cubic);

// A Pressable that dims softly while pressed.
export function Press({ style, ...rest }) {
  return <Pressable style={({ pressed }) => [style, pressed && { opacity: 0.55 }]} {...rest} />;
}

// Fades its children in when it mounts (give it a key to fade in again on change).
export function FadeIn({ style, children, rise = 6, duration = FADE_MS, ...rest }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration, easing: ease, useNativeDriver: true }).start();
  }, [v, duration]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY }] }]} {...rest}>{children}</Animated.View>;
}

// Shows its children while `show` is true, fading in and out. While fading out it keeps
// drawing the last children it was shown with, so the content doesn't vanish mid-fade.
export function Fade({ show, style, children, duration = FADE_MS, pointerEvents }) {
  const [v] = useState(() => new Animated.Value(show ? 1 : 0));
  const [mounted, setMounted] = useState(show);
  const [kept, setKept] = useState(children);
  if (show && kept !== children) setKept(children);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    Animated.timing(v, { toValue: show ? 1 : 0, duration, easing: ease, useNativeDriver: true })
      .start(({ finished }) => { if (finished && !show) setMounted(false); });
  }, [show, v, duration]);
  if (!mounted) return null;
  return (
    <Animated.View style={[style, { opacity: v }]} pointerEvents={show ? pointerEvents : 'none'}>
      {show ? children : kept}
    </Animated.View>
  );
}

const stroke = (color, w = 2) => ({
  fill: 'none', stroke: color, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round',
});

// One rounded line set (2px strokes on a 24 grid). `filled` gives the solid variant used for the active tab.
export function Icon({ name, color, size = 24, filled = false }) {
  const s = stroke(color);
  const thin = stroke(color, 1.8);
  let body = null;
  if (name === 'gear') body = (<>
    <Circle cx="12" cy="12" r="3" {...thin} />
    <Path {...thin} d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>);
  else if (name === 'back') body = <Path {...s} d="M15 18l-6-6 6-6" />;
  else if (name === 'chev') body = <Path {...s} d="M9 18l6-6-6-6" />;
  else if (name === 'x') body = <Path {...s} d="M18 6L6 18M6 6l12 12" />;
  else if (name === 'pencil') body = (<>
    <Path {...thin} d="M12 20h9" />
    <Path {...thin} d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </>);
  else if (name === 'folder') body = <Path {...thin} d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />;
  else if (name === 'play') body = <Path fill={color} d="M8 5v14l11-7z" />;
  else if (name === 'dots') body = (<>
    <Circle cx="5" cy="12" r="1.9" fill={color} />
    <Circle cx="12" cy="12" r="1.9" fill={color} />
    <Circle cx="19" cy="12" r="1.9" fill={color} />
  </>);
  else if (name === 'stop') body = <Rect x="6" y="6" width="12" height="12" rx="1.5" fill={color} />;
  // Three lines of text, the last one shorter; filled (on) the lines are heavier.
  else if (name === 'text') body = <Path {...stroke(color, filled ? 3.2 : 2)} d="M4 6h16M4 12h16M4 18h10" />;
  // An exam: a clipboard with a check on it.
  else if (name === 'exam') body = (<>
    <Rect x="5" y="4.5" width="14" height="16.5" rx="2.2" {...thin} />
    <Rect x="9" y="3" width="6" height="3.2" rx="1" fill={color} />
    <Path {...thin} d="M8.8 13.2l2.3 2.3 4.3-4.6" />
  </>);
  // A microphone.
  else if (name === 'mic') body = (<>
    <Rect x="9" y="3" width="6" height="11" rx="3" {...thin} />
    <Path {...thin} d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </>);
  // A speaker; filled (on) it is solid and gives off sound waves.
  else if (name === 'speaker') body = filled ? (<>
    <Path fill={color} {...stroke(color, 1.8)} d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <Path {...s} d="M15.5 9a4.2 4.2 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </>) : (<>
    <Path {...thin} d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <Path {...thin} d="M16 10l4 4M20 10l-4 4" />
  </>);
  else if (name === 'chart') body = <Path {...s} d="M5 20V11M12 20V4M19 20v-6" />;
  else if (name === 'check') body = <Path {...stroke(color, 3)} d="M5 12.5l4.5 4.5L19 7.5" />;
  else if (name === 'ear') body = (<>
    <Path {...s} d="M4 14v-2a8 8 0 0 1 16 0v2" />
    <Rect x="3" y="13" width="5" height="7" rx="2" fill={color} />
    <Rect x="16" y="13" width="5" height="7" rx="2" fill={color} />
  </>);
  else if (name === 'coin') body = <Path fill={color} d="M12 2l8 10-8 10-8-10z" />;
  else if (name === 'layers' && filled) body = (<>
    <Path fill={color} {...stroke(color, 1.8)} d="M12 3l9 5-9 5-9-5z" />
    <Path {...s} d="M3 13l9 5 9-5" />
    <Path {...s} d="M3 17l9 5 9-5" />
  </>);
  else if (name === 'layers') body = (<>
    <Path {...thin} d="M12 3l9 5-9 5-9-5z" />
    <Path {...thin} d="M3 13l9 5 9-5" />
    <Path {...thin} d="M3 17l9 5 9-5" />
  </>);
  else if (name === 'cards') body = filled ? (<>
    <Rect x="3" y="8" width="14" height="13" rx="2.6" fill={color} />
    <Path {...s} d="M7.5 4.5h10a3 3 0 0 1 3 3v9.5" />
  </>) : (<>
    <Rect x="3" y="8" width="14" height="13" rx="2.6" {...s} />
    <Path {...s} d="M7.5 4.5h10a3 3 0 0 1 3 3v9.5" />
  </>);
  else if (name === 'bookOpen') body = filled ? (<>
    <Path fill={color} {...stroke(color, 1.6)} d="M11.2 6.3C9 4.9 6.3 4.5 3 4.9v13.3c3.3-.4 6 0 8.2 1.4zM12.8 6.3C15 4.9 17.7 4.5 21 4.9v13.3c-3.3-.4-6 0-8.2 1.4z" />
  </>) : (<>
    <Path {...s} d="M12 6.6C9.8 5 6.8 4.5 3 4.9v13.3c3.8-.4 6.8.1 9 1.7 2.2-1.6 5.2-2.1 9-1.7V4.9c-3.8-.4-6.8.1-9 1.7z" />
    <Path {...s} d="M12 6.6v13.3" />
  </>);
  else if (name === 'ring') body = filled ? (<>
    <Circle cx="12" cy="12" r="8.5" {...stroke(color, 3.4)} strokeOpacity={0.3} />
    <Path {...stroke(color, 3.4)} d="M12 3.5a8.5 8.5 0 0 1 8.2 10.7" />
    <Circle cx="12" cy="12" r="2.6" fill={color} />
  </>) : (<>
    <Circle cx="12" cy="12" r="8.5" {...s} strokeOpacity={0.35} />
    <Path {...s} d="M12 3.5a8.5 8.5 0 0 1 8.2 10.7" />
  </>);
  else if (name === 'flame') body = (
    <Path {...(filled ? { fill: color } : s)} d="M12 2.8c1.1 3.4 5.6 5.9 5.6 10.6a5.6 5.6 0 0 1-11.2 0c0-2.5 1.2-4.2 2.6-5.3.1 2 .9 3.2 2.1 3.7.3-3.2-.4-6 .9-9z" />
  );
  else if (name === 'trophy') body = (<>
    <Path {...s} d="M8 4h8v5.5a4 4 0 0 1-8 0z" />
    <Path {...s} d="M8 6.5H5.2a2.6 2.6 0 0 0 3 3.8M16 6.5h2.8a2.6 2.6 0 0 1-3 3.8M12 13.5V17M8.5 20.5h7M9.5 17h5v3.5h-5z" />
  </>);
  else if (name === 'checkCircle') body = (<>
    <Circle cx="12" cy="12" r="9" {...s} />
    <Path {...s} d="M8 12.4l2.8 2.8L16.2 9.6" />
  </>);
  else if (name === 'headphones') body = (<>
    <Path {...s} d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <Path {...s} d="M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z" />
  </>);
  else if (name === 'seed') body = (<>
    <Path {...s} d="M12 20.5V12" />
    <Path {...s} d="M12 12c0-4.2 3-6.6 7.5-6.6 0 4.2-3 6.6-7.5 6.6zM12 14.5c0-3.4-2.5-5.5-6.5-5.5 0 3.4 2.5 5.5 6.5 5.5z" />
  </>);
  else if (name === 'scroll') body = (<>
    <Path {...s} d="M8 4h10.5a2 2 0 0 1 0 4H17v10a2.5 2.5 0 0 1-2.5 2.5H6a2.5 2.5 0 0 1 0-5h2z" />
    <Path {...s} d="M11 9.5h3M11 12.5h3M8 15.5V4" />
  </>);
  else if (name === 'harp') body = (<>
    <Path {...s} d="M8.5 20c-3.2-3-4.2-9.5-1.2-15M15.5 20c3.2-3 4.2-9.5 1.2-15M6.5 7h11M8.5 20h7" />
    <Path {...thin} d="M10.5 7v13M13.5 7v13" />
  </>);
  else if (name === 'share') body = (<>
    <Path {...s} d="M12 3.5v11M8 7.5l4-4 4 4" />
    <Path {...s} d="M5.5 12v6a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-6" />
  </>);
  else if (name === 'plus') body = <Path {...s} d="M12 5v14M5 12h14" />;
  else if (name === 'person') body = (<>
    <Circle {...s} cx="12" cy="8" r="4" />
    <Path {...s} d="M4 21a8 8 0 0 1 16 0" />
  </>);
  else if (name === 'camera') body = (<>
    <Path {...s} d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <Circle {...s} cx="12" cy="13.5" r="3.5" />
  </>);
  else if (name === 'calendar') body = (<>
    <Rect {...s} x="3.5" y="5" width="17" height="15.5" rx="2" />
    <Path {...s} d="M3.5 10h17M8 3v4M16 3v4" />
  </>);
  else if (name === 'personAdd') body = (<>
    <Circle {...s} cx="10" cy="8" r="4" />
    <Path {...s} d="M2.5 21a7.5 7.5 0 0 1 13.5-4.5M19 14v6M16 17h6" />
  </>);
  else if (name === 'search') body = (<>
    <Circle {...s} cx="11" cy="11" r="7" />
    <Path {...s} d="M20 20l-4-4" />
  </>);
  else if (name === 'book') body = <Path {...s} d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" />;
  return <Svg width={size} height={size} viewBox="0 0 24 24">{body}</Svg>;
}
