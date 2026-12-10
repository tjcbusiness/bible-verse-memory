// The whole Bible, one book at a time. Pick a book at the top; each chapter is a section of
// small unnumbered boxes, one per verse: green when memorized, gold when heard.
// Verses are only memorized by passing a test, so the boxes just show progress. Tapping a
// box shows a small popup above it: the verse number, how many times it's been heard, and
// Memorized if it is.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BOOKS } from './books';
import { heard, memorized, vid } from './progress';
import { BOLD, Fade, FadeIn, Icon, Press, SERIF, SERIF_M } from './theme';
import { haptic } from './ui';

const PER_ROW = 10;    // verse boxes across
const GAP = 9;         // space between boxes, across and down
// Box size follows the screen width.
const RADIUS = 5;      // box corners
const HEAD = 44;       // chapter title height
const SECTION_PAD = 30;

const ACTIVE = 'active'; // the picker choice that shows only chapters you've heard or memorized in
let lastBook = null;   // remembered while the app is open
// Open the Bible screen at a book (0-based index) next time it shows; with no book,
// it opens on Studied Chapters.
export const openBibleAt = (i = ACTIVE) => { lastBook = i; };

export default function BibleScreen({ progress, summary, c, st, bottomPad, onBack, initialBook = null, initialChap = null }) {
  const s = useMemo(() => styles(c), [c]);
  const [book, setBookState] = useState(() => {
    if (initialBook !== null) return initialBook;
    if (lastBook !== null) return lastBook;
    return ACTIVE;
  });
  const setBook = (i) => { lastBook = i; setBookState(i); };
  const [picking, setPicking] = useState(false);
  // Android's back button closes the book list first.
  useEffect(() => {
    if (!picking) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setPicking(false); return true; });
    return () => sub.remove();
  }, [picking]);
  const [width, setWidth] = useState(0);
  const [headerH, setHeaderH] = useState(0);
  const listRef = useRef(null);
  const [jumped, setJumped] = useState(!initialChap);
  // The verse popup: which verse and where its box is on screen.
  const [tip, setTip] = useState(null);
  const onTip = useCallback((t) => { haptic.tap(); setTip(t); }, []);

  const active = book === ACTIVE;
  const name = active ? 'Studied Chapters' : BOOKS[book][0];
  // The sections to show: every chapter of the chosen book, or every chapter with any activity.
  const items = useMemo(() => {
    if (!active) return BOOKS[book][1].map((n, k) => ({ b: book, k, n }));
    const out = [];
    summary.books.forEach((bk, b) => bk.chapters.forEach((ch, k) => {
      if (ch.heard > 0 || ch.mem > 0) out.push({ b, k, n: ch.total });
    }));
    return out;
  }, [active, book, summary]);
  const perRow = PER_ROW;
  const box = width ? Math.floor((width - GAP * (PER_ROW - 1)) / PER_ROW) : 0;
  const heightOf = (n) => HEAD + Math.ceil(n / perRow) * (box + GAP) - GAP + SECTION_PAD;
  const offsets = useMemo(() => {
    const o = [0];
    items.forEach((it, k) => o.push(o[k] + heightOf(it.n)));
    return o;
  }, [items, box]); // eslint-disable-line react-hooks/exhaustive-deps
  // For the tour: once the layout is known, jump straight to the chapter.
  useEffect(() => {
    if (jumped || !width || !headerH || !listRef.current) return;
    listRef.current.scrollToOffset({ offset: headerH + offsets[initialChap - 1], animated: false });
    setJumped(true);
  }, [jumped, width, headerH, offsets, initialChap]);
  const chapterTitle = (it) => {
    const bn = BOOKS[it.b][0] === 'Psalms' ? 'Psalm' : BOOKS[it.b][0];
    return active ? `${bn} ${it.k + 1}` : `${bn === 'Psalm' ? 'Psalm' : 'Chapter'} ${it.k + 1}`;
  };

  const header = (
    <View onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
      <View style={[st.header, { justifyContent: 'flex-start' }]}>
        {onBack ? (
          <Press style={[st.iconbtn, { marginLeft: -12 }]} onPress={onBack} accessibilityLabel="Back to Progress">
            <Icon name="back" color={c.ink} />
          </Press>
        ) : null}
        <Text style={st.h1}>Bible</Text>
      </View>
      <Press style={s.field} onPress={() => setPicking(true)} accessibilityLabel={`Showing ${name}. Tap to choose.`}>
        <Text style={s.fieldText}>{name}</Text>
        <View style={{ transform: [{ rotate: '90deg' }] }}><Icon name="chev" color={c.muted} size={18} /></View>
      </Press>
      <View style={s.legend}>
        <View style={[s.swatch, { backgroundColor: c.boxMem }]} /><Text style={s.legendText}>Memorized</Text>
        <View style={[s.swatch, { backgroundColor: c.boxHeard }]} /><Text style={s.legendText}>Heard</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FadeIn key={book} style={{ flex: 1 }}>
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(it) => it.b + ':' + it.k}
          ListHeaderComponent={header}
          contentContainerStyle={[st.wrap, { paddingBottom: bottomPad }]}
          onLayout={(e) => setWidth(Math.min(e.nativeEvent.layout.width, 560) - 48)}
          extraData={[progress, box]}
          initialNumToRender={8}
          windowSize={7}
          getItemLayout={width ? (_, k) => ({ length: heightOf(items[k].n), offset: headerH + offsets[k], index: k }) : undefined}
          ListEmptyComponent={active ? <Text style={st.note}>Nothing yet.</Text> : null}
          renderItem={({ item: it }) => width ? (
            <Chapter title={chapterTitle(it)} ids={Array.from({ length: it.n }, (_, v) => vid(it.b + 1, it.k + 1, v + 1))}
              progress={progress} perRow={perRow} box={box} c={c} s={s} onTip={onTip} />
          ) : null}
        />
      </FadeIn>

      <VerseTip tip={tip} progress={progress} c={c} s={s} onClose={() => setTip(null)} />

      <Fade show={picking} style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
        <BookList current={book} summary={summary} c={c} s={s} st={st}
          onClose={() => setPicking(false)} onPick={(i) => { setPicking(false); setBook(i); }} />
      </Fade>
    </View>
  );
}

// Heard verses run from a pale honey at 1 listen (boxHeardFaint) to wheat gold at FULL_AT
// listens (boxHeard), an even step with each listen. Mixed in OKLab so the steps look even.
const FULL_AT = 20;
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
function oklab(hexColor) {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hexColor.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, A, B]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(v))) * 255).toString(16).padStart(2, '0')).join('');
}
const shadeCache = new Map();
function heardColor(c, n) {
  const k = Math.min(n, FULL_AT);
  const key = c.boxHeardFaint + k;
  if (!shadeCache.has(key)) {
    const a = oklab(c.boxHeardFaint), b = oklab(c.boxHeard), t = (k - 1) / (FULL_AT - 1);
    shadeCache.set(key, fromOklab(a.map((v, i) => v + (b[i] - v) * t)));
  }
  return shadeCache.get(key);
}

// Each verse's status: 2 memorized, 1 heard, 0 neither.
// Each verse is a small rounded square: gold once heard (deeper with each listen), green once memorized.
const Chapter = memo(function Chapter({ title, ids, progress, perRow, box, c, s, onTip }) {
  const status = ids.map((id) => (memorized(progress, id) ? 2 : heard(progress, id) > 0 ? 1 : 0));
  const colorOf = (i) => (status[i] === 2 ? c.boxMem : status[i] === 1 ? heardColor(c, heard(progress, ids[i])) : c.boxEmpty);
  const rows = [];
  for (let r = 0; r * perRow < ids.length; r++) rows.push(ids.slice(r * perRow, (r + 1) * perRow).map((_, j) => r * perRow + j));
  return (
    <View style={{ paddingBottom: SECTION_PAD }}>
      <Text style={s.chapter}>{title}</Text>
      {rows.map((row, r) => {
        return (
          <View key={r} style={[s.row, { height: box }, r > 0 && { marginTop: GAP }]}>
            {row.map((i, j) => {
              const v = status[i];
              return (
                <Pressable key={i} accessibilityRole="button"
                  accessibilityLabel={`Verse ${i + 1}${v === 2 ? ', memorized' : v === 1 ? `, heard ${heard(progress, ids[i])} ${heard(progress, ids[i]) === 1 ? 'time' : 'times'}` : ''}`}
                  onPress={(e) => {
                    const t = e.currentTarget;
                    if (t && t.measureInWindow) t.measureInWindow((x, y, w, h) => onTip({ id: ids[i], verse: i + 1, x, y, w, h }));
                  }}
                  style={({ pressed }) => ({
                    opacity: pressed ? 0.6 : 1,
                    width: box, height: box, borderRadius: RADIUS, backgroundColor: colorOf(i),
                    marginRight: j < row.length - 1 ? GAP : 0,
                  })} />
              );
            })}
          </View>
        );
      })}
    </View>
  );
});

// The popup for a tapped verse box, just above it (or below it near the top of the screen).
// Tapping anywhere closes it.
const TIP_W = 150;
function VerseTip({ tip, progress, c, s, onClose }) {
  const { width } = useWindowDimensions();
  const [h, setH] = useState(0);
  if (!tip) return null;
  const n = heard(progress, tip.id);
  const mem = memorized(progress, tip.id);
  const mid = tip.x + tip.w / 2;
  const left = Math.max(12, Math.min(width - TIP_W - 12, mid - TIP_W / 2));
  const above = tip.y - h - 10 > 60;
  const top = above ? tip.y - h - 10 : tip.y + tip.h + 10;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close">
        <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[s.tip, { left, top, opacity: h ? 1 : 0 }]}
          accessible accessibilityLiveRegion="polite">
          <View style={[s.tipArrow, above ? { bottom: -6 } : { top: -6 }, { left: mid - left - 6 }]} />
          <Text style={s.tipTitle}>Verse {tip.verse}</Text>
          <Text style={s.tipLine}>Heard {n} {n === 1 ? 'time' : 'times'}</Text>
          {mem ? <Text style={[s.tipLine, { color: c.success }]}>Memorized</Text> : null}
        </View>
      </Pressable>
    </Modal>
  );
}

function BookList({ current, summary, onPick, onClose, c, s, st }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={st.sheetTop}>
        <Press style={st.iconbtn} onPress={onClose} accessibilityLabel="Close"><Icon name="x" color={c.ink} /></Press>
        <View style={{ flex: 1 }} />
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={st.sheetBody}>
        <Press style={[st.book, { borderBottomWidth: 0 }]} onPress={() => onPick(ACTIVE)}>
          <Text style={[st.bookName, current === ACTIVE && { color: c.gold }]}>Studied Chapters</Text>
        </Press>
        <View style={s.divider} />
        <Text style={st.testament}>Books</Text>
        {BOOKS.map((b, i) => {
          const bk = summary.books[i];
          return (
            <View key={b[0]}>
              <Press style={st.book} onPress={() => onPick(i)}>
                <Text style={[st.bookName, i === current && { color: c.gold }]}>{b[0]}</Text>
                {bk.mem ? <Text style={[st.bookCount, { color: c.green }]}>{bk.mem} memorized</Text> : null}
              </Press>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = (c) => StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: c.card, paddingVertical: 11, paddingHorizontal: 16, height: 52 },
  fieldText: { fontFamily: SERIF_M, fontSize: 22, color: c.ink },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 46 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontFamily: BOLD, fontSize: 13, color: c.muted, marginRight: 14 },
  chapter: { fontFamily: SERIF, fontSize: 19, lineHeight: 24, color: c.ink, height: HEAD, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tip: { position: 'absolute', width: TIP_W, backgroundColor: c.card, borderRadius: 12, borderWidth: 1, borderColor: c.line,
    paddingVertical: 10, paddingHorizontal: 14, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  tipArrow: { position: 'absolute', width: 12, height: 12, backgroundColor: c.card, transform: [{ rotate: '45deg' }] },
  tipTitle: { fontFamily: SERIF_M, fontSize: 19, color: c.ink },
  tipLine: { fontFamily: BOLD, fontSize: 13, color: c.muted, marginTop: 2 },
  divider: { height: 1, backgroundColor: c.ink, opacity: 0.25, marginTop: 4 },
});
