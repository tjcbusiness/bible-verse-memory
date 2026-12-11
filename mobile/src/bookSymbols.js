// One symbol per book of the Bible, drawn on a 24-unit grid. Every achievement for a book shows
// that book's symbol; the marks on the medallion's rim tell its achievements apart.
// Shapes: ['p', path] ['c', x, y, r] ['e', x, y, rx, ry, rotate] ['s', x, y, outer, inner, points] ['t', text]
import { Circle, Ellipse, G, Path, Text as SvgText } from 'react-native-svg';

const SYMBOLS = [
  // Genesis: Let there be light
  [['c', 12, 12, 4], ['p', 'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1']],
  // Exodus: the sea parted
  [['p', 'M5 3c2 3-2 6 0 9s-2 6 0 9M19 3c-2 3 2 6 0 9s2 6 0 9M12 5v2M12 11v2M12 17v2']],
  // Leviticus: the altar
  [['p', 'M6 12h12v8H6zM4.5 12h15M12 4c2.2 2.5 2.2 4.5 0 6-2.2-1.5-2.2-3.5 0-6z']],
  // Numbers: tents in the wilderness
  [['p', 'M3 20L12 5l9 15zM12 5v15M9.5 20l2.5-5 2.5 5']],
  // Deuteronomy: the tablets of the law
  [['p', 'M3.5 20V8a3.5 3.5 0 0 1 7 0v12zM13.5 20V8a3.5 3.5 0 0 1 7 0v12zM5.5 11h3M5.5 14h3M5.5 17h3M15.5 11h3M15.5 14h3M15.5 17h3']],
  // Joshua: memorial stones
  [['e', 12, 18, 7, 2.6], ['e', 12, 13.2, 5.5, 2.3], ['e', 12, 8.8, 4, 2], ['e', 12, 5, 2.5, 1.5]],
  // Judges: Gideon's torch and jar
  [['p', 'M8 11h8l-1 9H9zM7 11h10M12 3c2.5 3 2.5 5.5 0 7-2.5-1.5-2.5-4 0-7z']],
  // Ruth: a sheaf of grain
  [['p', 'M12 21V7'], ['e', 10, 9, 1.3, 2.4, -30], ['e', 14, 9, 1.3, 2.4, 30], ['e', 10, 12.8, 1.3, 2.4, -30],
    ['e', 14, 12.8, 1.3, 2.4, 30], ['e', 10, 16.6, 1.3, 2.4, -30], ['e', 14, 16.6, 1.3, 2.4, 30], ['e', 12, 5.4, 1.2, 2.2]],
  // 1 Samuel: the horn of anointing oil
  [['p', 'M4 19c4-1 9-5 12-13l2.5 1C17 14 11 19 4 19zM19 13.5c0 1.6-2.2 1.6-2.2 0 0-1 1.1-2.2 1.1-2.2s1.1 1.2 1.1 2.2z']],
  // 2 Samuel: the city of David
  [['p', 'M7 21V9h10v12M7 9V5.5h2v2h2v-2h2v2h2v-2h2V9M10.5 21v-3.5a1.5 1.5 0 0 1 3 0V21M5 21h14']],
  // 1 Kings: Solomon's temple
  [['p', 'M3.5 9L12 4l8.5 5zM5 20.5h14M6.5 9v11.5M10 9v11.5M14 9v11.5M17.5 9v11.5']],
  // 2 Kings: the axe head that floated
  [['p', 'M5 20L15 8.5M13 5.5l5.5 5.5-3 3-5.5-5.5z']],
  // 1 Chronicles: family lines
  [['c', 12, 4.5, 2], ['c', 7, 11.5, 2], ['c', 17, 11.5, 2], ['c', 4.5, 19, 1.8], ['c', 9.5, 19, 1.8], ['c', 17, 19, 1.8],
    ['p', 'M10.8 6.2l-2.6 3.6M13.2 6.2l2.6 3.6M6.3 13.4l-1.2 3.8M7.8 13.4l1.2 3.8M17 13.5v3.7']],
  // 2 Chronicles: the ark of the covenant
  [['p', 'M6 10h12v6H6zM3 13h18M7 10c1-3 3-4 5-4M17 10c-1-3-3-4-5-4M7 16v3M17 16v3']],
  // Ezra: the scribe's pen
  [['p', 'M19 3c-6 1-10 7-11.5 14l2 1C13 13 17.5 9 19 3zM7.5 17L5.5 21M4 21h10']],
  // Nehemiah: rebuilding the wall
  [['p', 'M3 8h18v12H3zM3 12h18M3 16h18M8 8v4M14 8v4M5.5 12v4M11 12v4M17 12v4M8 16v4M14 16v4']],
  // Esther: the golden scepter
  [['p', 'M6 21L14.5 9.5M18.2 3.6l.9-1.4'], ['c', 16.5, 7.5, 2.8]],
  // Job: the voice from the storm
  [['p', 'M7 14.5a4 4 0 0 1 .5-8A5 5 0 0 1 16.5 6a3.6 3.6 0 0 1 1 8.5zM12.5 14.5l-2 3.5h3l-2 3.5']],
  // Psalms: David's lyre
  [['p', 'M7.5 20.5c-3-5-3-11 0-16M16.5 20.5c3-5 3-11 0-16M5.5 7.5h13M6.5 20.5h11M10 7.5v13M12 7.5v13M14 7.5v13']],
  // Proverbs: a lamp for the path
  [['p', 'M3.5 14c0 3 4 4.5 8.5 4.5s7.5-1.5 8.5-4.5zM3.5 14c-1.5-.7-1.5-3 .2-3M18.5 11.5c1.6-1.6 1.2-3.6 0-5.5-1.2 1.9-1.6 3.9 0 5.5z']],
  // Ecclesiastes: a time for everything
  [['p', 'M6.5 3h11M6.5 21h11M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9M10 19h4']],
  // Song of Solomon: a lily among thorns
  [['p', 'M12 21v-9M12 12c-3 0-5-3-5-7 3 0 5 2 5 4 0-2 2-4 5-4 0 4-2 7-5 7zM12 12V4.5M12 18c-2-1.3-4-1.3-5.5 0M12 16.5c2-1.3 4-1.3 5.5 0']],
  // Isaiah: a shoot from the stump
  [['p', 'M7.5 21v-6h9v6M5.5 21h13M12 15V7.5M12 11c-2 0-3.5-1.7-3.5-4 2 0 3.5 1.7 3.5 4M12 9c2 0 3.5-1.7 3.5-4-2 0-3.5 1.7-3.5 4']],
  // Jeremiah: the almond branch
  [['p', 'M4.5 19.5C9 15 14 10 19.5 4.5M11 13c-2.3-.6-3.5-2.6-2.8-5M15 9c2.3.8 4.2.1 4.6-2'], ['c', 8.5, 15.5, 1.5], ['c', 16.5, 7.5, 1.5]],
  // Lamentations: tears for the city
  [['p', 'M12 3.5c3 5 6 8 6 11.5a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11.5z']],
  // Ezekiel: wheels within wheels
  [['c', 12, 12, 8], ['e', 12, 12, 3, 8], ['c', 12, 4, 0.8], ['c', 12, 20, 0.8], ['c', 4, 12, 0.8], ['c', 20, 12, 0.8]],
  // Daniel: praying at the open window
  [['p', 'M6 21V10a6 6 0 0 1 12 0v11zM12 4v17M6 13.5h12M4.5 21h15']],
  // Hosea: faithful love
  [['c', 9, 13.5, 5], ['c', 15, 13.5, 5], ['p', 'M15 5.5l1.5 1.5-1.5 1.5-1.5-1.5z']],
  // Joel: the locust swarm
  [['e', 12, 13.5, 2.4, 6], ['c', 12, 6.2, 1.8], ['p', 'M12 10.5c-4-2-7 0-8.5 3M12 10.5c4-2 7 0 8.5 3M10 15l-3.5 2.5M14 15l3.5 2.5M11 5l-2-2.5M13 5l2-2.5']],
  // Amos: the plumb line
  [['p', 'M6.5 3h11M12 3v12.5M9.5 15.5h5L12 21z']],
  // Obadiah: the high mountain
  [['p', 'M3 20.5l6-11 3 4.5 3-7.5 6 14zM15.5 3.5l1.2 1 1.2-1']],
  // Jonah: the great fish
  [['p', 'M2.5 12c4-6 11-6 15 0-4 6-11 6-15 0zM17.5 12l4-4v8zM10 9.5c.8 1.5.8 3.5 0 5'], ['c', 6.3, 11.2, 0.8]],
  // Micah: swords into plowshares
  [['p', 'M4.5 19.5L14 10M13 6.5l6.5-2.5-2.5 6.5-3 .5z']],
  // Nahum: the overflowing flood
  [['p', 'M3 7.5c3-2 6 2 9 0s6-2 9 0M3 12.5c3-2 6 2 9 0s6-2 9 0M3 17.5c3-2 6 2 9 0s6-2 9 0']],
  // Habakkuk: though the fig tree fails
  [['p', 'M12 6.5c4 0 6 6 6 9a6 6 0 0 1-12 0c0-3 2-9 6-9zM12 6.5V3M12 4c2-1.2 3.3-.3 4.3.8']],
  // Zephaniah: he will sing over you
  [['p', 'M9 18V6.5l10-2.5v12'], ['c', 6.8, 18, 2.2], ['c', 16.8, 16, 2.2]],
  // Haggai: rebuild the house
  [['p', 'M5 20.5l8-8M11.5 6.5l4-2.5 5 5-2.5 4z']],
  // Zechariah: the lampstand
  [['p', 'M12 6v14M8 20.5h8M12 15.5c-5 0-6-3-6-8.5M12 15.5c5 0 6-3 6-8.5M12 13c-2.5 0-3-2-3-6M12 13c2.5 0 3-2 3-6'],
    ['c', 6, 5.4, 0.9], ['c', 9, 5.4, 0.9], ['c', 12, 4.6, 0.9], ['c', 15, 5.4, 0.9], ['c', 18, 5.4, 0.9]],
  // Malachi: the sun with healing wings
  [['c', 12, 12, 3.5], ['p', 'M8.5 11.5c-2-1-4-1-6 0M8.5 13.5c-2 0-3.5.5-5 1.6M15.5 11.5c2-1 4-1 6 0M15.5 13.5c2 0 3.5.5 5 1.6M12 4.5V7']],
  // Matthew: the King
  [['p', 'M4 18L3 8l5 4 4-7 4 7 5-4-1 10zM4 20.5h16']],
  // Mark: the lion
  [['s', 12, 12, 9, 6.5, 12], ['c', 12, 12, 4.8], ['c', 10.3, 11.2, 0.6], ['c', 13.7, 11.2, 0.6], ['p', 'M11 13.5h2l-1 1.3z']],
  // Luke: the ox
  [['p', 'M8 9c0 7 2 11 4 11s4-4 4-11zM8 9c-3 0-5-2-5-5M16 9c3 0 5-2 5-5M8 10.5l-3 1M16 10.5l3 1'], ['c', 11, 17.2, 0.6], ['c', 13, 17.2, 0.6]],
  // John: the eagle
  [['p', 'M12 8.5v9.5M12 10.5C9 6.5 5 6.5 2 8.5c3 0 5 2 6 4M12 10.5c3-4 7-4 10-2-3 0-5 2-6 4M10 20l2-2 2 2'], ['c', 12, 6.4, 1.8]],
  // Acts: tongues of fire
  [['p', 'M12 3c4 4 6 7 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-7z']],
  // Romans: the road to Rome
  [['p', 'M4 21V10a8 8 0 0 1 16 0v11M8 21V11a4 4 0 0 1 8 0v10M3 21h18M11 2.3h2l-.3 2h-1.4z']],
  // 1 Corinthians: love is patient
  [['p', 'M12 20s-8-5-8-11a4 4 0 0 1 8-1.5A4 4 0 0 1 20 9c0 6-8 11-8 11z']],
  // 2 Corinthians: treasure in jars of clay
  [['p', 'M9 4h6M10 4v3c-3 1-5 4-5 8a7 6 0 0 0 14 0c0-4-2-7-5-8V4'], ['s', 12, 13.8, 2.6, 1.1, 5]],
  // Galatians: the fruit of the Spirit
  [['c', 10, 9, 2], ['c', 14, 9, 2], ['c', 8, 12.6, 2], ['c', 12, 12.6, 2], ['c', 16, 12.6, 2], ['c', 10, 16.2, 2], ['c', 14, 16.2, 2],
    ['c', 12, 19.6, 1.8], ['p', 'M12 7V3M12 4c2-1 4 0 5 1']],
  // Ephesians: the shield of faith
  [['p', 'M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6zM12 8v8M9 11h6']],
  // Philippians: pressing on toward the goal
  [['p', 'M6 21V3M6 4h11l-3 4 3 4H6']],
  // Colossians: rooted and built up
  [['c', 12, 8, 5], ['p', 'M12 13v5M12 18l-4 3M12 18l4 3M12 18v3']],
  // 1 Thessalonians: the trumpet call
  [['p', 'M4 10v4M4 11h9M4 13h9M13 12l7-5.5v11z']],
  // 2 Thessalonians: work for your bread
  [['p', 'M4 14c0-5 4-8 8-8s8 3 8 8v4H4zM8 9.5l1.5 2.5M11.5 8.5L13 11M15 9.5l1.5 2.5']],
  // 1 Timothy: pillar of the truth
  [['p', 'M6.5 4h11M8 6h8M6 20.5h12M7 18.5h10M9 6v12.5M12 6v12.5M15 6v12.5']],
  // 2 Timothy: finishing the race
  [['p', 'M10 20.5c-5-3-6.5-9.5-3.5-15M14 20.5c5-3 6.5-9.5 3.5-15M7.8 16.5l-2.6.4M6.5 13l-2.5-.6M6.4 9.4l-2.1-1.4M16.2 16.5l2.6.4M17.5 13l2.5-.6M17.6 9.4l2.1-1.4']],
  // Titus: the blessed hope
  [['p', 'M3 18h18M6 18a6 6 0 0 1 12 0M12 6.5v3M5.5 10l2 2M18.5 10l-2 2M7 21h10']],
  // Philemon: no longer a slave
  [['p', 'M2 9h7a3 3 0 0 1 0 6H2M22 9h-7a3 3 0 0 0 0 6h7M12 6.5v2.5M12 15v2.5M10 7.5l.8 1.5M14 7.5l-.8 1.5']],
  // Hebrews: an anchor for the soul
  [['c', 12, 5, 2], ['p', 'M12 7v14M8 10h8M5 15c0 4 3 6 7 6s7-2 7-6M5 15l-1.5 1.5M19 15l1.5 1.5']],
  // James: the mirror of the word
  [['c', 12, 9, 6], ['p', 'M12 15v6M9.2 6.8c.6-1 1.5-1.8 2.6-2']],
  // 1 Peter: living stones
  [['p', 'M4 20l1-8 5-2.5 6 1 4 4.5-1 5zM10 9.5l1 4.5 4 2']],
  // 2 Peter: the morning star
  [['s', 12, 12, 9, 2.8, 4], ['c', 18.5, 5.5, 1]],
  // 1 John: God is light
  [['p', 'M9 10h6v10H9zM7 20.5h10M12 3c2 2.5 2 4.5 0 6-2-1.5-2-3.5 0-6z']],
  // 2 John: walking in truth
  [['e', 8.5, 15, 2.2, 3.2], ['e', 8.5, 20.5, 1.5, 1], ['e', 15.5, 6.5, 2.2, 3.2], ['e', 15.5, 12, 1.5, 1]],
  // 3 John: an open door
  [['p', 'M6 21V3h12v18M6 3l6 2v16M3.5 21h17'], ['c', 10.5, 12, 0.8]],
  // Jude: kept from stumbling
  [['p', 'M3 20.5h5v-4h5v-4h5v-4h3']],
  // Revelation: the Alpha and the Omega
  [['t', 'AΩ']],
];

function starPath(cx, cy, outer, inner, n) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer, a = (Math.PI * i) / n - Math.PI / 2;
    d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2);
  }
  return d + 'Z';
}

// The book's symbol, centered in a box of `size` units starting at (x, y), for use inside an <Svg>.
export function BookSymbol({ book, color, x = 0, y = 0, size = 24 }) {
  const shapes = SYMBOLS[book] || SYMBOLS[0];
  const k = size / 24;
  const line = { fill: 'none', stroke: color, strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <G transform={`translate(${x} ${y}) scale(${k})`}>
      {shapes.map(([kind, ...a], i) => {
        if (kind === 'p') return <Path key={i} d={a[0]} {...line} />;
        if (kind === 'c') return <Circle key={i} cx={a[0]} cy={a[1]} r={a[2]} {...line} />;
        if (kind === 'e') return <Ellipse key={i} cx={a[0]} cy={a[1]} rx={a[2]} ry={a[3]} {...line}
          transform={a[4] ? `rotate(${a[4]} ${a[0]} ${a[1]})` : undefined} />;
        if (kind === 's') return <Path key={i} d={starPath(...a)} {...line} />;
        return <SvgText key={i} x={12} y={16.3} textAnchor="middle" fontFamily="EBGaramond_500Medium" fontSize={11.5} fill={color}>{a[0]}</SvgText>;
      })}
    </G>
  );
}
