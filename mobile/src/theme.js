import Svg, { Circle, Path, Rect } from 'react-native-svg';

export const LIGHT = {
  bg: '#faf8f4', card: '#ffffff', ink: '#1f1d1a', muted: '#7a746b', line: '#e8e3da',
  accent: '#8a5a2b', accentInk: '#ffffff', soft: '#f3eee6', danger: '#b3412f',
};
export const DARK = {
  bg: '#121110', card: '#1c1a18', ink: '#efeae2', muted: '#9c958b', line: '#2e2b27',
  accent: '#d39a5c', accentInk: '#1a1206', soft: '#25221e', danger: '#e07a66',
};

export const SERIF = 'SourceSerif4_400Regular';
export const SERIF_B = 'SourceSerif4_600SemiBold';
export const SANS = 'Inter_400Regular';
export const SANS_M = 'Inter_500Medium';
export const SANS_B = 'Inter_600SemiBold';

const stroke = (color, w = 2) => ({
  fill: 'none', stroke: color, strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round',
});

export function Icon({ name, color, size = 24 }) {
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
  else if (name === 'stop') body = <Rect x="6" y="6" width="12" height="12" rx="1.5" fill={color} />;
  else if (name === 'text') body = <Path {...s} d="M4 6h16M4 12h16M4 18h10" />;
  else if (name === 'book') body = <Path {...s} d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" />;
  return <Svg width={size} height={size} viewBox="0 0 24 24">{body}</Svg>;
}
