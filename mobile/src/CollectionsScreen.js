// The Collections tab: a library of ready-made collections to add to Verses.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { refText } from './esv';
import { LIBRARY, libraryProgress, verseTotal } from './library';
import { cardStyle, Icon, MARGIN, RADII, SPACE, TYPE } from './theme';
import { Button, haptic, SettingsButton, Sheet } from './ui';

export default function CollectionsScreen({ folders, progress, onAdd, onOpen, onSettings, c, bottomPad }) {
  const [open, setOpen] = useState(null);       // the library item being looked at
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const addedIndex = (item) => folders.findIndex((f) => f.lib === item.id);

  const add = async () => {
    setBusy(true); setError('');
    const result = await onAdd(open);
    setBusy(false);
    if (typeof result === 'string') setError(result);
    else setOpen(null);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: bottomPad + SPACE.xl }]}>
        <View style={s.header}>
          <Text style={[TYPE.display, { color: c.ink, flex: 1 }]} accessibilityRole="header">Collections</Text>
          <SettingsButton c={c} onPress={onSettings} />
        </View>
        {LIBRARY.map((item) => {
          const added = addedIndex(item) >= 0;
          const n = verseTotal(item);
          const { mem, heard } = libraryProgress(item, progress);
          return (
            <Pressable key={item.id} onPress={() => { haptic.tap(); setError(''); setOpen(item); }} accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${n} verses, ${mem} memorized, ${heard} heard.${added ? ' Added.' : ''}`}
              style={({ pressed }) => [cardStyle(c), s.card, pressed && { transform: [{ scale: 0.985 }] }]}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.title, { color: c.ink }]} numberOfLines={1}>{item.title}</Text>
                <View style={s.metaRow}>
                  <Text style={[TYPE.label, TYPE.num, { color: c.muted }]}>
                    {`${n}\u00A0${n === 1 ? 'verse' : 'verses'}`} · <Text style={mem ? { color: c.success } : null}>{`${mem}\u00A0memorized`}</Text> · <Text style={heard ? { color: c.gold } : null}>{`${heard}\u00A0heard`}</Text>
                  </Text>
                  {added ? (
                    <View style={[s.pill, { backgroundColor: c.successSoft }]}>
                      <Icon name="check" color={c.success} size={12} />
                      <Text style={[TYPE.label, { color: c.success, fontSize: 12 }]}>Added</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <Icon name="chev" color={c.faint} size={18} />
            </Pressable>
          );
        })}
      </ScrollView>

      <Sheet c={c} show={!!open} onClose={() => !busy && setOpen(null)}>
        {open ? (
          <View>
            <Text style={[TYPE.title, { color: c.ink }]}>{open.title}</Text>
            <Text style={[TYPE.caption, TYPE.num, { color: c.muted }]}>
              {verseTotal(open)} verses in {open.sections.length} {open.sections.length === 1 ? 'section' : 'sections'}
            </Text>
            <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.m }]}>{open.about}</Text>
            <View style={[s.list, { borderColor: c.line }]}>
              {open.sections.map((x, i) => (
                <View key={i} style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}>
                  <Text style={[TYPE.caption, TYPE.num, { color: c.faint, width: 22 }]}>{i + 1}</Text>
                  <Text style={{ fontFamily: TYPE.title.fontFamily, fontSize: 19, color: c.ink }}>{refText(x)}</Text>
                </View>
              ))}
            </View>
            {error ? <Text style={[TYPE.body, { color: c.danger, marginTop: SPACE.m }]}>{error}</Text> : null}
            {addedIndex(open) >= 0 ? (
              <Button c={c} kind="secondary" title="Open in My Verses" style={s.cta}
                onPress={() => { const i = addedIndex(open); setOpen(null); onOpen(i); }} />
            ) : (
              <Button c={c} title={busy ? 'Adding…' : 'Add to my verses'} icon={busy ? undefined : 'plus'} disabled={busy}
                style={[s.cta, busy && { opacity: 0.6 }]} onPress={add} />
            )}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: MARGIN, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: SPACE.m, paddingBottom: SPACE.l },
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, padding: SPACE.l, marginBottom: SPACE.s },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.xxs },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: SPACE.xs, height: 22, borderRadius: RADII.pill },
  list: { marginTop: SPACE.l, borderWidth: 1, borderRadius: RADII.inner, paddingHorizontal: SPACE.m },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  cta: { marginTop: SPACE.l, minHeight: 54 },
});
