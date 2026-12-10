// The Collections tab: collections to add to My Verses, in two groups. Community is the
// built-in collections plus everyone's public ones; Friends is your friends' public ones.
// Each group shows its first few here; View all opens the whole group with a search bar.
// The person button opens your profile (ProfileScreen.js).
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, sharedItem, useAccount } from './account';
import { refText } from './esv';
import { LIBRARY, libraryProgress, verseTotal } from './library';
import { cardStyle, Icon, MARGIN, RADII, SPACE, TYPE } from './theme';
import ProfileScreen from './ProfileScreen';
import { Button, haptic, SectionHeader, SettingsButton, Sheet } from './ui';

const SHOWN = 4;   // collections shown per group before View all
// Case-insensitive: every word typed must appear somewhere in the collection's name.
const matches = (item, query) => {
  const name = item.title.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => name.includes(w));
};

export default function CollectionsScreen({ folders, progress, onAdd, onOpen, onSettings, c, bottomPad }) {
  const [open, setOpen] = useState(null);       // the library item being looked at
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [all, setAll] = useState(null);         // the group whose View all page is open
  const [query, setQuery] = useState('');
  const [profile, setProfile] = useState(false);
  const { user } = useAccount();
  const signedIn = !!(user && user.username);
  const [shared, setShared] = useState({ key: '', community: [], friends: [] });
  // Public collections from other people, fetched again on sign-in and whenever the profile closes.
  const key = signedIn ? user.id + (profile ? ':open' : '') : '';
  useEffect(() => {
    if (!signedIn || profile) return undefined;
    let live = true;
    Promise.all(['community', 'friends'].map((scope) => api('collections?scope=' + scope).then((r) => r.collections.map(sharedItem)).catch(() => [])))
      .then(([community, friends]) => { if (live) setShared({ key, community, friends }); });
    return () => { live = false; };
  }, [signedIn, profile, key]);
  const live = signedIn && shared.key.split(':')[0] === user.id;
  const groups = [
    { key: 'community', title: 'Community', items: [...LIBRARY, ...(live ? shared.community : [])] },
    { key: 'friends', title: 'Friends', items: live ? shared.friends : [] },
  ];
  // iOS can't open the collection sheet while the profile page is still closing.
  const openFromProfile = (item) => { setProfile(false); setTimeout(() => { setError(''); setOpen(item); }, 450); };
  const openAll = (k) => { haptic.tap(); setQuery(''); setAll(k); };
  // Android's back button leaves View all first.
  useEffect(() => {
    if (!all) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setAll(null); return true; });
    return () => sub.remove();
  }, [all]);
  const addedIndex = (item) => folders.findIndex((f) => f.lib === item.id);

  const add = async () => {
    setBusy(true); setError('');
    const result = await onAdd(open);
    setBusy(false);
    if (typeof result === 'string') setError(result);
    else setOpen(null);
  };

  const card = (item) => {
    const added = addedIndex(item) >= 0;
    const n = verseTotal(item);
    const { mem, heard } = libraryProgress(item, progress);
    return (
      <Pressable key={item.id} onPress={() => { haptic.tap(); setError(''); setOpen(item); }} accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${n} verses, ${mem} memorized, ${heard} heard.${added ? ' Added.' : ''}`}
        style={({ pressed }) => [cardStyle(c), s.card, pressed && { transform: [{ scale: 0.985 }] }]}>
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.title, { color: c.ink }]} numberOfLines={1}>{item.title}</Text>
          {item.by ? <Text style={[TYPE.label, { color: c.gold }]} numberOfLines={1}>{item.by.name} · @{item.by.username}</Text> : null}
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
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: bottomPad + SPACE.xl }]} keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        {all ? (() => { const g = groups.find((x) => x.key === all); return (<>
          <View style={s.header}>
            <Pressable onPress={() => setAll(null)} hitSlop={8} style={s.back} accessibilityRole="button" accessibilityLabel="Back to Collections">
              <Icon name="back" color={c.ink} />
            </Pressable>
            <Text style={[TYPE.display, { color: c.ink, flex: 1 }]} accessibilityRole="header" numberOfLines={1}>{g.title}</Text>
          </View>
          <View style={[s.search, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Icon name="search" color={c.faint} size={18} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search collections" placeholderTextColor={c.faint}
              style={[TYPE.body, s.searchInput, { color: c.ink }]} autoCorrect={false} autoCapitalize="none"
              returnKeyType="search" clearButtonMode="while-editing" accessibilityLabel={`Search ${g.title} collections`} />
          </View>
          {(() => {
            const found = g.items.filter((item) => matches(item, query));
            if (found.length) return found.map(card);
            return (
              <View style={[cardStyle(c), s.empty]}>
                <Text style={[TYPE.body, { color: c.muted }]}>
                  {query.trim() ? `No collections match "${query.trim()}"` : 'No collections yet'}
                </Text>
              </View>
            );
          })()}
        </>); })() : (<>
          <View style={s.header}>
            <Text style={[TYPE.display, { color: c.ink, flex: 1 }]} accessibilityRole="header">Collections</Text>
            <Pressable onPress={() => { haptic.tap(); setProfile(true); }} hitSlop={6} style={s.profileBtn}
              accessibilityRole="button" accessibilityLabel={signedIn ? 'Your profile' : 'Sign in'}>
              <Icon name="person" color={c.ink} size={24} />
            </Pressable>
            <SettingsButton c={c} onPress={onSettings} />
          </View>
          {groups.map((g, gi) => (
            <View key={g.key}>
              <SectionHeader c={c} title={g.title} action="View all" onAction={() => openAll(g.key)}
                style={gi === 0 ? { marginTop: 0 } : null} />
              {g.items.length ? g.items.slice(0, SHOWN).map(card) : (
                <View style={[cardStyle(c), s.empty, s.emptyRow]}>
                  <Text style={[TYPE.body, { color: c.muted, flex: 1 }]}>No collections yet</Text>
                  {g.key === 'friends' && !signedIn ? <Button c={c} small title="Sign in" onPress={() => setProfile(true)} /> : null}
                </View>
              )}
            </View>
          ))}
        </>)}
      </ScrollView>

      <ProfileScreen visible={profile} onClose={() => setProfile(false)} onOpenCollection={openFromProfile} c={c} />
      <Sheet c={c} show={!!open} onClose={() => !busy && setOpen(null)}>
        {open ? (
          <View>
            <Text style={[TYPE.title, { color: c.ink }]}>{open.title}</Text>
            <Text style={[TYPE.caption, TYPE.num, { color: c.muted }]}>
              {verseTotal(open)} verses in {open.sections.length} {open.sections.length === 1 ? 'section' : 'sections'}
            </Text>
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
  back: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, borderWidth: 1, borderRadius: RADII.inner,
    paddingHorizontal: SPACE.m, minHeight: 48, marginBottom: SPACE.m },
  searchInput: { flex: 1, fontSize: 17, paddingVertical: SPACE.s },
  empty: { padding: SPACE.l, marginBottom: SPACE.s },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  profileBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, padding: SPACE.l, marginBottom: SPACE.s },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.xxs },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: SPACE.xs, height: 22, borderRadius: RADII.pill },
  list: { marginTop: SPACE.l, borderWidth: 1, borderRadius: RADII.inner, paddingHorizontal: SPACE.m },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  cta: { marginTop: SPACE.l, minHeight: 54 },
});
