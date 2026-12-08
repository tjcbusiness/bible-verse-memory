import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { memorized, pct, POINTS, refOf, TOTAL_CHAPTERS, TOTAL_VERSES } from './progress';
import { SANS, SANS_B, SANS_M, SERIF_B } from './theme';

const fmt = (n) => n.toLocaleString('en-US');

export default function StatsScreen({ progress, summary, c, st, Seg, bottomPad }) {
  const s = useMemo(() => styles(c), [c]);
  const [sort, setSort] = useState('most');
  const heardList = useMemo(() => {
    const rows = Object.keys(progress).map(Number).filter((id) => progress[id][0] > 0);
    if (sort === 'most') rows.sort((a, b) => progress[b][0] - progress[a][0] || a - b);
    else if (sort === 'least') rows.sort((a, b) => progress[a][0] - progress[b][0] || a - b);
    else rows.sort((a, b) => a - b);
    return rows;
  }, [progress, sort]);

  const stat = (label, n, total) => (
    <View style={s.card}>
      <Text style={s.cardLabel}>{label}</Text>
      <Text style={s.cardNum}>{fmt(n)}<Text style={s.cardOf}> of {fmt(total)}</Text></Text>
      <View style={s.bar}><View style={[s.barFill, { width: `${Math.max(n ? 1.5 : 0, (100 * n) / total)}%` }]} /></View>
      <Text style={s.cardPct}>{pct(n, total)}</Text>
    </View>
  );

  const header = (
    <View>
      <View style={st.header}><Text style={st.h1}>Progress</Text></View>
      <View style={s.points}>
        <Text style={s.pointsNum}>{fmt(summary.points)}</Text>
        <Text style={s.pointsLabel}>points</Text>
        <Text style={s.pointsRule}>
          {POINTS.verse} per verse memorized · +{POINTS.chapter} for a whole chapter · +{fmt(POINTS.book)} for a whole book
        </Text>
      </View>
      {stat('Verses memorized', summary.memVerses, TOTAL_VERSES)}
      {stat('Chapters memorized', summary.memChapters, TOTAL_CHAPTERS)}
      {stat('Books memorized', summary.memBooks, 66)}
      {stat('Verses heard at least once', summary.heardVerses, TOTAL_VERSES)}
      <View style={s.card}>
        <Text style={s.cardLabel}>Total listens</Text>
        <Text style={s.cardNum}>{fmt(summary.listens)}</Text>
      </View>
      <Text style={s.section}>Verses you've heard</Text>
      {heardList.length ? (
        <Seg st={st} value={sort} onChange={setSort}
          options={[['most', 'Most heard'], ['least', 'Least heard'], ['order', 'Bible order']]} />
      ) : (
        <Text style={st.note}>Nothing yet. Each full reading you listen to is counted here.</Text>
      )}
    </View>
  );

  return (
    <FlatList
      data={heardList}
      keyExtractor={(id) => String(id)}
      ListHeaderComponent={header}
      contentContainerStyle={[st.wrap, { paddingBottom: bottomPad }]}
      initialNumToRender={30}
      renderItem={({ item: id }) => (
        <View style={s.row}>
          <Text style={s.rowRef}>{refOf(id)}</Text>
          {memorized(progress, id) ? <Text style={s.rowMem}>Memorized</Text> : null}
          <Text style={s.rowCount}>{fmt(progress[id][0])}×</Text>
        </View>
      )}
    />
  );
}

const styles = (c) => StyleSheet.create({
  points: { alignItems: 'center', backgroundColor: c.soft, borderRadius: 16, paddingVertical: 22, paddingHorizontal: 16, marginBottom: 12 },
  pointsNum: { fontFamily: SERIF_B, fontSize: 52, lineHeight: 58, color: c.accent, fontVariant: ['lining-nums'] },
  pointsLabel: { fontFamily: SANS_M, fontSize: 14, color: c.ink, marginTop: 2 },
  pointsRule: { fontFamily: SANS, fontSize: 12, lineHeight: 17, color: c.muted, marginTop: 10, textAlign: 'center' },
  card: { backgroundColor: c.card, borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 16, marginBottom: 10 },
  cardLabel: { fontFamily: SANS_M, fontSize: 13, color: c.muted, marginBottom: 4 },
  cardNum: { fontFamily: SERIF_B, fontSize: 26, color: c.ink, fontVariant: ['lining-nums'] },
  cardOf: { fontFamily: SANS, fontSize: 14, color: c.muted },
  cardPct: { fontFamily: SANS_M, fontSize: 13, color: c.accent, marginTop: 6 },
  bar: { height: 6, borderRadius: 3, backgroundColor: c.soft, marginTop: 10, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: c.accent },
  section: { fontFamily: SANS_B, fontSize: 16, color: c.ink, marginTop: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: c.line, paddingVertical: 13, paddingHorizontal: 2 },
  rowRef: { flex: 1, fontFamily: SANS, fontSize: 16, color: c.ink },
  rowMem: { fontFamily: SANS_M, fontSize: 12, color: c.accent },
  rowCount: { fontFamily: SANS_B, fontSize: 15, color: c.ink, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
