// The Collections tab: collections to add to My Verses, in two groups. Featured is the public
// ones trusted members chose to feature (set who is trusted with npm run trust);
// Community is your friends' public ones; My Public Collections is your own public ones,
// which open in My Verses.
// Each group shows its first few here; View all opens the whole group with a search bar.
// Signing in and friends live on the Profile tab; a collection opened from someone's profile
// arrives here as `show` (App mounts the tab afresh for it).
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, sharedItem, useAccount } from './account';
import { refText } from './esv';
import { libraryProgress, verseTotal } from './library';
import { Avatar } from './ProfileHeader';
import { cardStyle, Icon, MARGIN, RADII, SPACE, TYPE } from './theme';
import { Button, haptic, SectionHeader, SettingsButton, Sheet } from './ui';

const SHOWN = 4;   // collections shown per group before View all
// Case-insensitive: every word typed must appear somewhere in the collection's name.
const matches = (item, query) => {
  const name = item.title.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => name.includes(w));
};

export default function CollectionsScreen({ folders, progress, onAdd, onOpen, onSettings, onSignIn, onPerson, show, c, bottomPad }) {
  const [open, setOpen] = useState(show || null);   // the library item being looked at
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [all, setAll] = useState(null);         // the group whose View all page is open
  const [query, setQuery] = useState('');
  const { user, friends: friendCount } = useAccount();
  const signedIn = !!(user && user.username);
  const [shared, setShared] = useState({ key: null, featured: [], friends: [] });
  // Public collections from other people, fetched again on sign-in, sign-out and when your
  // friends change. Featured needs no account; your friends' collections do.
  const me = signedIn ? user.id : '';
  const key = me + ':' + friendCount;
  useEffect(() => {
    let live = true;
    const get = (scope) => api('collections?scope=' + scope).then((r) => r.collections.map(sharedItem)).catch(() => []);
    Promise.all([get('featured'), me ? get('friends') : []])
      .then(([featured, friends]) => { if (live) setShared({ key, featured, friends }); });
    return () => { live = false; };
  }, [key, me]);
  const current = shared.key !== null && shared.key.split(':')[0] === me;
  // Your own collections, as cards that open in My Verses.
  const asMine = (f, i) => ({ id: 'mine:' + f.id, folder: i, title: f.name, sections: f.verses.filter((v) => v.book), by: user, public: f.public, lib: f.lib });
  const minePublic = signedIn ? folders.map(asMine).filter((x) => x.public && !x.lib && x.sections.length) : [];
  // Featured is the same list for everyone. Yours appear in it as your own (so they open in
  // My Verses), as you have them now: one you just featured shows straight away, and one you
  // just took off Featured goes.
  const mineFeatured = minePublic.filter((x) => folders[x.folder].featured);
  const featured = !current ? [] : [
    ...(signedIn && user.trusted ? mineFeatured.filter((x) => !shared.featured.some((y) => y.by.id === me && 'mine:' + y.localId === x.id)) : []),
    ...shared.featured.flatMap((y) => (y.by.id !== me ? [y] : mineFeatured.filter((x) => x.id === 'mine:' + y.localId))),
  ];
  const groups = [
    { key: 'featured', title: 'Featured', items: featured },
    { key: 'community', title: 'Community', items: current ? shared.friends : [] },
    ...(signedIn ? [{ key: 'mine', title: 'My Public Collections', items: minePublic }] : []),
  ];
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

  // Who made a collection. Tapping the name opens their profile (closing the sheet first,
  // since iOS can't show both).
  const authorOf = (item) => item.by;
  const openAuthor = (item) => {
    haptic.tap();
    const by = authorOf(item);
    const who = by.id || '@' + by.username;
    if (open) { setOpen(null); setTimeout(() => onPerson(who), 450); } else onPerson(who);
  };
  // The author sits on the right of each card and sheet: their photo with their name.
  const author = (item) => {
    const by = authorOf(item);
    return (
      <Pressable onPress={() => openAuthor(item)} hitSlop={8} accessibilityRole="link"
        accessibilityLabel={`By ${by.name}, @${by.username}. Opens their profile.`}
        style={({ pressed }) => [s.author, pressed && { opacity: 0.6 }]}>
        <Avatar c={c} user={by} size={40} />
        <Text style={[TYPE.caption, { color: c.muted, fontSize: 12, marginTop: 4 }]} numberOfLines={1}>
          {by.name}
        </Text>
      </Pressable>
    );
  };

  const card = (item) => {
    const added = addedIndex(item) >= 0;
    const n = verseTotal(item);
    const { mem, heard } = libraryProgress(item, progress);
    return (
      <Pressable key={item.id} onPress={() => { haptic.tap(); if (item.folder !== undefined) { onOpen(item.folder); return; } setError(''); setOpen(item); }} accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${n} verses, ${mem} memorized, ${heard} heard.${added ? ' Added.' : ''}`}
        style={({ pressed }) => [cardStyle(c), s.card, pressed && { transform: [{ scale: 0.985 }] }]}>
        <View style={{ flex: 1 }}>
          <View style={s.titleRow}>
            <Text style={[TYPE.title, { color: c.ink, flexShrink: 1 }]} numberOfLines={1}>{item.title}</Text>
            {added ? <Icon name="check" color={c.success} size={18} /> : null}
          </View>
          <Text style={[TYPE.label, TYPE.num, { color: c.muted, marginTop: SPACE.xxs }]}>
            {`${n}\u00A0${n === 1 ? 'verse' : 'verses'}`} · <Text style={mem ? { color: c.success } : null}>{`${mem}\u00A0memorized`}</Text> · <Text style={heard ? { color: c.gold } : null}>{`${heard}\u00A0heard`}</Text>
          </Text>
        </View>
        {author(item)}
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
            <SettingsButton c={c} onPress={onSettings} />
          </View>
          {groups.map((g, gi) => (
            <View key={g.key}>
              <SectionHeader c={c} title={g.title} action="View all" onAction={() => openAll(g.key)}
                style={gi === 0 ? { marginTop: 0 } : null} />
              {g.items.length ? g.items.slice(0, SHOWN).map(card) : (
                <View style={[cardStyle(c), s.empty, s.emptyRow]}>
                  <Text style={[TYPE.body, { color: c.muted, flex: 1 }]}>No collections yet</Text>
                  {g.key === 'community' && !signedIn ? <Button c={c} small title="Sign in" onPress={onSignIn} /> : null}
                </View>
              )}
            </View>
          ))}
        </>)}
      </ScrollView>

      <Sheet c={c} show={!!open} onClose={() => !busy && setOpen(null)}>
        {open ? (
          <View>
            <View style={s.sheetHead}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPE.title, { color: c.ink }]}>{open.title}</Text>
                <Text style={[TYPE.caption, TYPE.num, { color: c.muted }]}>
                  {verseTotal(open)} verses in {open.sections.length} {open.sections.length === 1 ? 'section' : 'sections'}
                </Text>
              </View>
              {author(open)}
            </View>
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
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, padding: SPACE.l, marginBottom: SPACE.s },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  author: { alignItems: 'center', width: 72 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  list: { marginTop: SPACE.l, borderWidth: 1, borderRadius: RADII.inner, paddingHorizontal: SPACE.m },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  cta: { marginTop: SPACE.l, minHeight: 54 },
});
