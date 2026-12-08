// The whole Bible, with what you've memorized and heard highlighted.
// Books -> chapters -> verses.
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BOOKS, NT_START } from './books';
import { heard, memorized, vid } from './progress';
import { Icon, SANS, SANS_B, SANS_M } from './theme';

export default function BibleScreen({ progress, summary, onToggle, c, st, bottomPad, initialBook = null, initialChap = null }) {
  const s = useMemo(() => styles(c), [c]);
  const [book, setBook] = useState(initialBook);   // index into BOOKS
  const [chap, setChap] = useState(initialChap);   // chapter number

  if (book === null) {
    return (
      <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: bottomPad }]}>
        <View style={st.header}><Text style={st.h1}>Bible</Text></View>
        <Legend s={s} />
        {BOOKS.map((b, i) => {
          const bk = summary.books[i];
          return (
            <View key={b[0]}>
              {i === 0 ? <Text style={st.testament}>Old Testament</Text> : null}
              {i === NT_START ? <Text style={st.testament}>New Testament</Text> : null}
              <Pressable style={s.bookRow} onPress={() => { setBook(i); setChap(null); }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={st.bookName}>{b[0]}</Text>
                    <Text style={[st.bookCount, bk.mem > 0 && { color: c.accent }]}>{bk.mem} / {bk.total}</Text>
                  </View>
                  <View style={s.bar}>
                    <View style={[s.barHeard, { width: `${(100 * bk.heard) / bk.total}%` }]} />
                    <View style={[s.barMem, { width: `${(100 * bk.mem) / bk.total}%` }]} />
                  </View>
                </View>
                <Icon name="chev" color={c.muted} size={16} />
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    );
  }

  const name = BOOKS[book][0];
  const bk = summary.books[book];
  const top = (title, onBack) => (
    <View style={st.header}>
      <Pressable style={[st.iconbtn, { marginLeft: -8 }]} onPress={onBack} accessibilityLabel="Back">
        <Icon name="back" color={c.ink} />
      </Pressable>
      <Text style={[st.h1, { flex: 1, fontSize: 24 }]} numberOfLines={1}>{title}</Text>
    </View>
  );

  if (chap === null) {
    return (
      <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: bottomPad }]}>
        {top(name, () => setBook(null))}
        <Text style={st.hint}>{bk.mem} of {bk.total} verses memorized. Tap a chapter to see its verses.</Text>
        <View style={s.grid}>
          {bk.chapters.map((ch, k) => {
            const done = ch.mem === ch.total, part = ch.mem / ch.total;
            return (
              <Pressable key={k} onPress={() => setChap(k + 1)}
                style={[s.cell, ch.heard > 0 && s.cellHeard, done && s.cellMem]}>
                {!done && part > 0 ? <View style={[s.cellFill, { height: `${Math.max(12, 100 * part)}%` }]} /> : null}
                <Text style={[s.cellText, done && { color: c.accentInk }]}>{k + 1}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  const n = BOOKS[book][1][chap - 1];
  const ids = Array.from({ length: n }, (_, k) => vid(book + 1, chap, k + 1));
  const allMem = ids.every((id) => memorized(progress, id));
  return (
    <ScrollView contentContainerStyle={[st.wrap, { paddingBottom: bottomPad }]}>
      {top(`${name === 'Psalms' ? 'Psalm' : name} ${chap}`, () => setChap(null))}
      <Text style={st.hint}>Press and hold a verse to mark it memorized or not. The small number is how many times you've heard it.</Text>
      <View style={s.grid}>
        {ids.map((id, k) => {
          const m = memorized(progress, id), h = heard(progress, id);
          return (
            <Pressable key={id} onLongPress={() => onToggle([id], !m)} delayLongPress={350}
              style={[s.cell, h > 0 && s.cellHeard, m && s.cellMem]}>
              <Text style={[s.cellText, m && { color: c.accentInk }]}>{k + 1}</Text>
              {h > 0 ? <Text style={[s.cellCount, m && { color: c.accentInk }]}>{h}×</Text> : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable style={[st.addbtn, { marginTop: 18 }]} onPress={() => onToggle(ids, !allMem)}>
        <Text style={st.addbtnText}>{allMem ? 'Unmark the whole chapter' : 'Mark the whole chapter memorized'}</Text>
      </Pressable>
    </ScrollView>
  );
}

function Legend({ s }) {
  return (
    <View style={s.legend}>
      <View style={[s.dot, s.cellMem]} /><Text style={s.legendText}>Memorized</Text>
      <View style={[s.dot, s.cellHeard]} /><Text style={s.legendText}>Heard</Text>
      <View style={s.dot} /><Text style={s.legendText}>Not yet</Text>
    </View>
  );
}

const styles = (c) => StyleSheet.create({
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  legendText: { fontFamily: SANS, fontSize: 12.5, color: c.muted, marginRight: 10 },
  dot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: c.line, paddingVertical: 12, paddingHorizontal: 2 },
  bar: { height: 5, borderRadius: 3, backgroundColor: c.soft, marginTop: 8, overflow: 'hidden' },
  barHeard: { position: 'absolute', left: 0, top: 0, height: 5, backgroundColor: c.muted, opacity: 0.45 },
  barMem: { position: 'absolute', left: 0, top: 0, height: 5, backgroundColor: c.accent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '18%', flexGrow: 1, maxWidth: '18.5%', height: 54, borderRadius: 12, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cellHeard: { backgroundColor: c.soft, borderColor: c.muted },
  cellMem: { backgroundColor: c.accent, borderColor: c.accent },
  cellFill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.accent, opacity: 0.35 },
  cellText: { fontFamily: SANS_M, fontSize: 16, color: c.ink },
  cellCount: { fontFamily: SANS_B, fontSize: 10.5, color: c.muted, marginTop: 1 },
});
