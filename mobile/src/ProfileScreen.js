// The pages the Profile tab opens, as a sheet: signing in (Apple or Google, then name and username),
// Friends (requests, your friends, finding people), Edit profile (photo, banner, name, sign out),
// and someone else's profile with the collections they've made public.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  api, appleAvailable, deleteAccount, demoSignIn, devSignIn, devSignInShown, errorText, googleAvailable, refreshMe, saveLooks, saveProfile,
  sharedItem, signInWithApple, signInWithGoogle, useAccount,
} from './account';
import { verseTotal } from './library';
import { levelOf, summarize, weekStart } from './progress';
import { Avatar, Banner, BANNER_KEYS, BANNER_STYLES, pickPhoto, ProfileHeader } from './ProfileHeader';
import { cardStyle, FadeIn, Icon, MARGIN, RADII, SERIF_M, SPACE, TYPE } from './theme';
import { BadgeTile, Button, fmt, haptic, HeroCard, SectionHeader, StatTile } from './ui';

// page: 'signin' | 'friends' | 'edit' | { person: id }, or null when closed.
export default function ProfileScreen({ page, onClose, onOpenCollection, onSignOut, onAccountDeleted, c }) {
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const { user } = useAccount();
  const [person, setPerson] = useState(null);   // a profile opened from inside the page
  const close = () => { setPerson(null); onClose(); };
  const openCollection = (item) => { setPerson(null); onOpenCollection(item); };
  // Signing in is done once you have a username.
  useEffect(() => { if (page === 'signin' && user && user.username) onClose(); }, [page, user]); // eslint-disable-line react-hooks/exhaustive-deps
  // Scrolls a part of the page to the top, so what appears under it isn't hidden by the keyboard.
  const scroller = useRef(null);
  // Waits for the keyboard, since the page can only scroll that far once its space is added.
  const scrollTo = (y) => {
    const go = () => scroller.current && scroller.current.scrollTo({ y: Math.max(0, y - SPACE.m), animated: true });
    if (!Keyboard.isVisible()) { const sub = Keyboard.addListener('keyboardDidShow', () => { sub.remove(); setTimeout(go, 50); }); }
    else go();
  };

  const shown = person || (page && page.person) || null;
  const body = !page ? null
    : !user ? <SignIn c={c} s={s} title="Sign in" />
      : !user.username ? <Setup c={c} s={s} user={user} />
        : shown ? <Person c={c} s={s} id={shown} onOpenCollection={openCollection} />
          : page === 'edit' ? <Edit c={c} s={s} user={user} onDone={close} onSignOut={onSignOut} onAccountDeleted={onAccountDeleted} />
            : <Friends c={c} s={s} onPerson={setPerson} scrollTo={scrollTo} />;

  return (
    <Modal visible={!!page} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => (person ? setPerson(null) : close())}>
      <View style={[s.page, { paddingTop: Platform.OS === 'ios' ? SPACE.s : insets.top }]}>
        <View style={s.top}>
          {person ? (
            <Pressable onPress={() => setPerson(null)} hitSlop={8} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Back">
              <Icon name="back" color={c.ink} />
            </Pressable>
          ) : <View style={s.iconBtn} />}
          <View style={{ flex: 1 }} />
          <Pressable onPress={close} hitSlop={8} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="x" color={c.ink} />
          </Pressable>
        </View>
        <ScrollView ref={scroller} contentContainerStyle={[s.wrap, { paddingBottom: insets.bottom + SPACE.xxl }]}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          {body}
        </ScrollView>
      </View>
    </Modal>
  );
}

// The first screen for anyone without an account (App shows it before the introduction): the
// Stored Up title with Continue with Apple and Continue with Google. The same tap makes an
// account or signs in to one, and a new account then chooses a name and username.
export function AccountGate({ c }) {
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const { user } = useAccount();
  // A new account sees Welcome for a second before choosing a username and name.
  const naming = !!(user && !user.username);
  const [welcomed, setWelcomed] = useState(false);
  useEffect(() => {
    if (!naming || welcomed) return undefined;
    const t = setTimeout(() => setWelcomed(true), 1000);
    return () => clearTimeout(t);
  }, [naming, welcomed]);
  // The page sits above the keyboard (the name fields, or the test sign-in).
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setKb(e.endCoordinates.height));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setKb(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const pad = { paddingTop: insets.top + SPACE.s, paddingBottom: (kb ? kb : insets.bottom) + SPACE.xl };

  if (naming && !welcomed) {
    return (
      <FadeIn style={[s.page, s.gate, pad]} duration={300}>
        <View style={s.gateMiddle}>
          <Text style={s.gateTitle} accessibilityRole="header">Welcome</Text>
        </View>
      </FadeIn>
    );
  }
  if (!user) {
    return (
      <View style={s.page}>
        <ScrollView contentContainerStyle={[s.gate, pad]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <View style={s.gateMiddle}>
            <Text style={s.gateTitle} accessibilityRole="header">Stored Up</Text>
          </View>
          <SignIn c={c} s={s} />
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={s.page}>
      <ScrollView contentContainerStyle={[s.gate, pad]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={s.back} />
        <Setup c={c} s={s} user={user} />
        <View style={s.back} />
      </ScrollView>
    </View>
  );
}

// ---------- signing in ----------
// Apple (on iPhone) and Google. While developing there's also a test sign-in by name, for the
// Simulator, which only works against the server on your Mac.
function SignIn({ c, s, title }) {
  const [apple, setApple] = useState(false);
  useEffect(() => { appleAvailable().then(setApple).catch(() => {}); }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [test, setTest] = useState(null);   // the test account's name, or null while hidden
  const run = async (fn) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await fn(); haptic.success(); } catch (e) { if (e.message !== 'cancel') setError(errorText(e.message)); }
    setBusy(false);
  };
  const [demo, setDemo] = useState(null);   // the demo account's { username, password }, or null while hidden
  const passwordRef = useRef(null);
  const demoReady = !!demo && !!demo.username.trim() && !!demo.password;
  const demoIn = () => demoReady && run(() => demoSignIn(demo.username, demo.password));
  const testIn = () => test.trim() && run(() => devSignIn(test));
  return (
    <View>
      {title ? <Text style={[TYPE.display, { color: c.ink, marginBottom: SPACE.l }]} accessibilityRole="header">{title}</Text> : null}
      {apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={c.scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={RADII.inner} style={s.signInButton} onPress={() => run(signInWithApple)} />
      ) : null}
      {googleAvailable ? (
        <Button c={c} kind="secondary" title="Continue with Google" onPress={() => run(signInWithGoogle)} disabled={busy}
          style={[s.gateButton, apple && { marginTop: SPACE.s }]} />
      ) : null}
      {demo === null ? (
        <Button c={c} kind="link" title="Demo sign-in" onPress={() => { setError(''); setDemo({ username: '', password: '' }); }} style={{ marginTop: SPACE.s, alignSelf: 'center' }} />
      ) : (<>
        <TextInput style={[s.input, { marginTop: SPACE.m }]} value={demo.username} onChangeText={(username) => setDemo((d) => ({ ...d, username }))}
          autoFocus autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username" returnKeyType="next" submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current && passwordRef.current.focus()} placeholder="Username" placeholderTextColor={c.faint} accessibilityLabel="Username" />
        <TextInput ref={passwordRef} style={[s.input, { marginTop: SPACE.s }]} value={demo.password} onChangeText={(password) => setDemo((d) => ({ ...d, password }))}
          secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" returnKeyType="go"
          onSubmitEditing={demoIn} placeholder="Password" placeholderTextColor={c.faint} accessibilityLabel="Password" />
        <Button c={c} title={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !demoReady} onPress={demoIn}
          style={[s.cta, (busy || !demoReady) && { opacity: 0.5 }]} />
      </>)}
      {error ? <Text style={s.error}>{error}</Text> : null}
      {devSignInShown ? (test === null ? (
        <Button c={c} kind="link" title="Test sign-in" onPress={() => setTest('')} style={{ marginTop: SPACE.s, alignSelf: 'center' }} />
      ) : (<>
        <TextInput style={[s.input, { marginTop: SPACE.m }]} value={test} onChangeText={setTest} autoFocus autoCapitalize="none" autoCorrect={false}
          returnKeyType="go" onSubmitEditing={testIn} placeholder="Test account" placeholderTextColor={c.faint} accessibilityLabel="Test account" />
        <Button c={c} kind="secondary" title={busy ? 'Signing in…' : 'Sign in for testing'} disabled={busy || !test.trim()} onPress={testIn}
          style={[s.cta, (busy || !test.trim()) && { opacity: 0.5 }]} />
      </>)) : null}
    </View>
  );
}

// ---------- name and username ----------
// Accounts from before names came in parts have only `name`: its first word fills First name.
function Setup({ c, s, user, onDone }) {
  const split = (user.name || '').split(' ');
  const [username, setUsername] = useState(user.username || '');
  const [first, setFirst] = useState(user.first || (user.last ? '' : split[0] || ''));
  const [middle, setMiddle] = useState(user.middle || '');
  const [last, setLast] = useState(user.last || (user.first ? '' : split.slice(1).join(' ')));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const firstRef = useRef(null), middleRef = useRef(null), lastRef = useRef(null);
  const save = async () => {
    setBusy(true); setError('');
    try { await saveProfile({ username, first, middle, last }); haptic.success(); if (onDone) onDone(); } catch (e) { setError(errorText(e.message)); }
    setBusy(false);
  };
  return (
    <View>
      {onDone ? null : <Text style={[TYPE.display, { color: c.ink }]} accessibilityRole="header">Your profile</Text>}
      <Text style={s.label}>Username</Text>
      <View style={[s.input, s.atRow]}>
        <Text style={[TYPE.body, { fontSize: 17, color: c.muted }]}>@</Text>
        <TextInput style={[TYPE.body, s.atInput, { color: c.ink }]} value={username}
          onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={20} autoFocus={!onDone}
          autoCapitalize="none" autoCorrect={false} textContentType="none" autoComplete="off" returnKeyType="next" blurOnSubmit={false}
          onSubmitEditing={() => firstRef.current && firstRef.current.focus()} accessibilityLabel="Username" />
      </View>
      <NameField s={s} label="First name" value={first} onChangeText={setFirst} ref={firstRef} onNext={() => middleRef.current && middleRef.current.focus()}
        textContentType="givenName" autoComplete="name-given" />
      <NameField s={s} label="Middle name" value={middle} onChangeText={setMiddle} ref={middleRef} onNext={() => lastRef.current && lastRef.current.focus()}
        textContentType="middleName" autoComplete="name-middle" />
      <NameField s={s} label="Last name" value={last} onChangeText={setLast} ref={lastRef} onNext={save}
        textContentType="familyName" autoComplete="name-family" returnKeyType="done" />
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Button c={c} title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} style={[s.cta, busy && { opacity: 0.5 }]} />
    </View>
  );
}

// One name field; Return moves on with onNext (the last one saves).
function NameField({ s, label, onNext, ref, returnKeyType = 'next', ...rest }) {
  return (<>
    <Text style={s.label}>{label}</Text>
    <TextInput ref={ref} style={s.input} maxLength={30} autoCorrect={false} autoCapitalize="words" returnKeyType={returnKeyType}
      blurOnSubmit={returnKeyType === 'done'} onSubmitEditing={onNext} accessibilityLabel={label} {...rest} />
  </>);
}

// ---------- friends ----------
function Friends({ c, s, onPerson, scrollTo }) {
  const findY = useRef(0);
  const [lists, setLists] = useState(null);     // { friends, incoming, outgoing }
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ q: '', people: [] });   // the last search and what it found
  const [error, setError] = useState('');

  const load = useCallback(() => { refreshMe(); return api('friends').then(setLists).catch((e) => setError(errorText(e.message))); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return undefined;
    const t = setTimeout(() => api('people?q=' + encodeURIComponent(text))
      .then((r) => setResults({ q: text, people: r.people })).catch(() => setResults({ q: text, people: [] })), 250);
    return () => clearTimeout(t);
  }, [query]);

  const found = query.trim().length >= 2 && results.q === query.trim() ? results.people : null;
  const act = async (id, method) => {
    setError('');
    try {
      const { relation } = await api('friends/' + id, { method });
      setResults((r) => ({ ...r, people: r.people.map((p) => (p.id === id ? { ...p, relation } : p)) }));
      load();
    } catch (e) { setError(errorText(e.message)); }
  };

  return (
    <View>
      <Text style={[TYPE.display, { color: c.ink }]} accessibilityRole="header">Friends</Text>
      {error ? <Text style={s.error}>{error}</Text> : null}

      <View onLayout={(e) => { findY.current = e.nativeEvent.layout.y; }}>
        <SectionHeader c={c} title="Add friends" style={{ marginTop: SPACE.l }} />
      </View>
      <View style={[s.input, s.atRow]}>
        <Icon name="search" color={c.faint} size={18} />
        <TextInput style={[TYPE.body, s.atInput, { color: c.ink }]} value={query} onChangeText={setQuery}
          placeholder="Name or username" placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false}
          returnKeyType="search" clearButtonMode="while-editing" accessibilityLabel="Find people"
          onFocus={() => scrollTo(findY.current)} />
      </View>
      {found ? (found.length ? found.map((p) => (
        <PersonRow key={p.id} c={c} s={s} p={p} onPress={() => onPerson(p.id)}>
          <RelationButton c={c} relation={p.relation} onAdd={() => act(p.id, 'POST')} onRemove={() => act(p.id, 'DELETE')} />
        </PersonRow>
      )) : <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.s }]}>No one found</Text>) : null}


      {lists && lists.incoming.length ? (<>
        <SectionHeader c={c} title="Friend requests" count={lists.incoming.length} />
        {lists.incoming.map((p) => (
          <PersonRow key={p.id} c={c} s={s} p={p} onPress={() => onPerson(p.id)}>
            <Button c={c} small title="Accept" onPress={() => act(p.id, 'POST')} />
            <Button c={c} small kind="secondary" title="Decline" onPress={() => act(p.id, 'DELETE')} />
          </PersonRow>
        ))}
      </>) : null}

      <SectionHeader c={c} title="Friends" count={lists ? lists.friends.length : null} />
      {!lists ? <ActivityIndicator color={c.muted} style={{ marginVertical: SPACE.m }} />
        : lists.friends.length ? lists.friends.map((p) => <PersonRow key={p.id} c={c} s={s} p={p} chevron onPress={() => onPerson(p.id)} />)
          : lists.outgoing.length ? null
            : <View style={[cardStyle(c), s.empty]}><Text style={[TYPE.body, { color: c.muted }]}>No friends yet</Text></View>}
      {lists && lists.outgoing.length ? lists.outgoing.map((p) => (
        <PersonRow key={p.id} c={c} s={s} p={p} onPress={() => onPerson(p.id)}>
          <Button c={c} small kind="secondary" title="Requested" onPress={() => act(p.id, 'DELETE')}
            accessibilityHint="Cancels the request" />
        </PersonRow>
      )) : null}

    </View>
  );
}

// ---------- edit profile ----------
function Edit({ c, s, user, onDone, onSignOut, onAccountDeleted }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');       // 'photo', 'banner' or 'public' while saving
  const [pub, setPub] = useState(!user.private);
  const [armed, setArmed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const run = async (what, fn) => {
    setBusy(what); setError('');
    try { await fn(); } catch (e) { setError(errorText(e.message)); }
    setBusy('');
  };
  const photo = () => run('photo', async () => { const data = await pickPhoto(); if (data) { await saveLooks({ avatar: data }); haptic.success(); } });
  return (
    <View>
      <Text style={[TYPE.display, { color: c.ink }]} accessibilityRole="header">Edit profile</Text>

      <Text style={s.label}>Photo</Text>
      <View style={s.photoRow}>
        <Avatar c={c} user={user} size={72} />
        <View style={{ flex: 1, gap: SPACE.xs }}>
          <Button c={c} small kind="secondary" icon="camera" title={busy === 'photo' ? 'Saving…' : user.avatar ? 'Change photo' : 'Choose a photo'}
            onPress={photo} disabled={!!busy} />
          {user.avatar ? <Button c={c} small kind="link" title="Remove photo" disabled={!!busy}
            onPress={() => run('photo', () => saveLooks({ avatar: null }))} textStyle={{ color: c.danger }} /> : null}
        </View>
      </View>

      <Text style={s.label}>Banner</Text>
      <View style={s.banners}>
        {BANNER_KEYS.map((k) => {
          const on = user.banner === k;
          return (
            <Pressable key={k} disabled={!!busy} onPress={() => { haptic.tap(); if (!on) run('banner', () => saveLooks({ banner: k })); }}
              accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={BANNER_STYLES[k].name}
              style={[s.bannerPick, { borderColor: on ? c.accent : 'transparent' }]}>
              <Banner c={c} style={k} height={48} radius={RADII.inner - 3} />
            </Pressable>
          );
        })}
      </View>

      <View style={s.switchRow}>
        <Text style={[TYPE.body, { color: c.ink, fontSize: 17, flex: 1 }]}>Public</Text>
        <Switch value={pub} disabled={!!busy} accessibilityLabel="Public" trackColor={{ true: c.accent }} style={{ alignSelf: 'center' }}
          onValueChange={(v) => {
            haptic.tap(); setPub(v);
            run('public', () => saveLooks({ private: !v }).catch((e) => { setPub(!v); throw e; }));
          }} />
      </View>

      {error ? <Text style={s.error}>{error}</Text> : null}
      <View style={{ marginTop: SPACE.s }}><Setup c={c} s={s} user={user} onDone={onDone} /></View>

      <Button c={c} kind="secondary" title={signingOut ? 'Signing out…' : 'Sign out'} disabled={signingOut} style={{ marginTop: SPACE.xxl }}
        onPress={async () => {
          setSigningOut(true);
          const done = await onSignOut();
          setSigningOut(false);
          if (done) onDone();
        }} />
      <Button c={c} kind="link" title={armed ? 'Tap again to delete your account' : 'Delete account'}
        onPress={async () => {
          if (!armed) { setArmed(true); return; }
          try { await deleteAccount(); onAccountDeleted(); onDone(); } catch (e) { setError(errorText(e.message)); setArmed(false); }
        }}
        style={{ marginTop: SPACE.s }} textStyle={{ color: c.danger }} />
    </View>
  );
}

function RelationButton({ c, relation, onAdd, onRemove }) {
  if (relation === 'friends') return <Button c={c} small kind="secondary" title="Friends" icon="check" onPress={onRemove} accessibilityHint="Removes this friend" />;
  if (relation === 'sent') return <Button c={c} small kind="secondary" title="Requested" onPress={onRemove} accessibilityHint="Cancels the request" />;
  if (relation === 'received') return <Button c={c} small title="Accept" onPress={onAdd} />;
  if (relation === 'none') return <Button c={c} small title="Add friend" icon="plus" onPress={onAdd} />;
  return null;
}

function PersonRow({ c, s, p, onPress, chevron, children }) {
  return (
    <View style={[cardStyle(c), s.person]}>
      <Pressable style={s.personMain} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${p.name}, @${p.username}`}>
        <Avatar c={c} user={p} />
        <View style={{ flex: 1 }}>
          <Text style={[TYPE.body, { color: c.ink, fontSize: 17 }]} numberOfLines={1}>{p.name}</Text>
          <Text style={[TYPE.label, { color: c.muted }]} numberOfLines={1}>@{p.username}</Text>
        </View>
        {chevron ? <Icon name="chev" color={c.faint} size={18} /> : null}
      </Pressable>
      {children ? <View style={{ flexDirection: 'row', gap: SPACE.xs }}>{children}</View> : null}
    </View>
  );
}

// ---------- someone else's profile ----------
// Less than your own Profile tab: who they are, a short progress summary, the achievements
// they've earned and their public collections. `id` is an account id or @username.
let allBadges = null;   // every achievement, unearned, to look theirs up by id
const badgeById = (ids) => {
  if (!allBadges) allBadges = new Map(summarize({}).achievements.map((x) => [x.id, x]));
  return ids.map((id) => allBadges.get(id)).filter(Boolean).map((x) => ({ ...x, earned: true, cur: x.goal }))
    .sort((x, y) => y.points - x.points);
};

function Person({ c, s, id, onOpenCollection }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api('people/' + encodeURIComponent(id) + '?week=' + weekStart().getTime()).then(setData)
    .catch((e) => setError(e.message === 'missing' ? 'Account not found' : errorText(e.message))), [id]);
  useEffect(() => { load(); }, [load]);
  const badges = useMemo(() => (data && data.stats ? badgeById(data.stats.badges) : []), [data]);
  const act = async (method) => {
    try {
      const { relation } = await api('friends/' + data.user.id, { method });
      setData((d) => ({ ...d, relation, friends: d.friends + (relation === 'friends') - (d.relation === 'friends') }));
      refreshMe();
      if (data.user.private) load();   // becoming friends opens a private account, and unfriending closes it
    } catch (e) { setError(errorText(e.message)); }
  };

  if (error) return <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.xl }]}>{error}</Text>;
  if (!data) return <ActivityIndicator color={c.muted} style={{ marginTop: SPACE.xxl }} />;
  const { user, relation, stats } = data;
  const collections = data.collections.map(sharedItem);
  const level = stats ? levelOf(stats.points) : null;
  // The weekly counts only count while it's still the week they were sent in (give or take a
  // day and a half, since their week starts at their own midnight).
  const thisWeek = !!stats && Math.abs(stats.week - weekStart().getTime()) < 36 * 3600 * 1000;
  return (
    <View>
      <ProfileHeader c={c} user={user} friends={data.friends} bannerHeight={96}>
        {relation === 'self' ? null : (<>
          <RelationButton c={c} relation={relation} onAdd={() => act('POST')} onRemove={() => act('DELETE')} />
          {relation === 'received' ? <Button c={c} small kind="secondary" title="Decline" onPress={() => act('DELETE')} /> : null}
        </>)}
      </ProfileHeader>

      {stats ? (<>
        {/* The same hero card and tiles as your own Profile tab. */}
        <SectionHeader c={c} title="Progress" />
        <HeroCard c={c} points={stats.points} level={level} />
        <View style={s.statRow}>
          <StatTile c={c} icon="checkCircle" tint={c.success} tintSoft={c.successSoft} value={stats.memorized}
            label="Verses memorized" delta={thisWeek && stats.weekMem ? `+${fmt(stats.weekMem)} this week` : null} />
          <StatTile c={c} icon="headphones" tint={c.gold} tintSoft={c.goldSoft} value={stats.heard}
            label="Verses heard" delta={thisWeek && stats.weekHeard ? `+${fmt(stats.weekHeard)} this week` : null} />
        </View>

        <SectionHeader c={c} title="Achievements" count={badges.length} />
        {badges.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -MARGIN }}
            contentContainerStyle={{ paddingHorizontal: MARGIN, gap: SPACE.s, paddingBottom: SPACE.xs }}>
            {badges.map((x) => <BadgeTile key={x.id} c={c} badge={x} />)}
          </ScrollView>
        ) : <View style={[cardStyle(c), s.empty]}><Text style={[TYPE.body, { color: c.muted }]}>No achievements yet</Text></View>}
      </>) : null}

      {data.locked ? null : <SectionHeader c={c} title="Collections" count={collections.length} />}
      {data.locked ? null : collections.length ? collections.map((x) => {
        const n = verseTotal(x);
        return (
          <Pressable key={x.id} onPress={() => { haptic.tap(); onOpenCollection(x); }} accessibilityRole="button"
            accessibilityLabel={`${x.title}, ${n} verses`}
            style={({ pressed }) => [cardStyle(c), s.collection, pressed && { transform: [{ scale: 0.985 }] }]}>
            <View style={{ flex: 1 }}>
              <Text style={[TYPE.title, { color: c.ink }]} numberOfLines={1}>{x.title}</Text>
              <Text style={[TYPE.label, TYPE.num, { color: c.muted, marginTop: SPACE.xxs }]}>{`${n} ${n === 1 ? 'verse' : 'verses'}`}</Text>
            </View>
            <Icon name="chev" color={c.faint} size={18} />
          </Pressable>
        );
      }) : <View style={[cardStyle(c), s.empty]}><Text style={[TYPE.body, { color: c.muted }]}>No public collections</Text></View>}
    </View>
  );
}

const styles = (c) => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  gate: { flexGrow: 1, paddingHorizontal: MARGIN, width: '100%', maxWidth: 600, alignSelf: 'center' },
  gateMiddle: { flex: 1, justifyContent: 'center' },
  gateTitle: { fontFamily: SERIF_M, fontSize: 52, lineHeight: 58, color: c.ink, letterSpacing: -0.8, textAlign: 'center' },
  gateButton: { minHeight: 54 },
  signInButton: { height: 54, width: '100%' },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: MARGIN - 10, minHeight: 48 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  wrap: { paddingHorizontal: MARGIN, paddingTop: SPACE.s, width: '100%', maxWidth: 600, alignSelf: 'center' },
  label: { ...TYPE.label, color: c.muted, marginTop: SPACE.l, marginBottom: SPACE.xs },
  input: { ...TYPE.body, fontSize: 17, color: c.ink, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line,
    borderRadius: RADII.inner, minHeight: 52, paddingHorizontal: SPACE.m },
  atRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  atInput: { flex: 1, fontSize: 17, paddingVertical: SPACE.s },
  error: { ...TYPE.body, color: c.danger, marginTop: SPACE.s },
  cta: { marginTop: SPACE.l, minHeight: 54 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, flexWrap: 'wrap', marginTop: SPACE.xs },
  empty: { padding: SPACE.l, marginBottom: SPACE.s },
  person: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingVertical: SPACE.s, paddingHorizontal: SPACE.m, marginBottom: SPACE.s },
  personMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 48 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, marginTop: SPACE.l, minHeight: 44 },
  banners: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '2.75%', rowGap: SPACE.xs },
  bannerPick: { width: '31.5%', borderWidth: 3, borderRadius: RADII.inner },
  statRow: { flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.m },
  collection: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, padding: SPACE.l, marginBottom: SPACE.s },
});
