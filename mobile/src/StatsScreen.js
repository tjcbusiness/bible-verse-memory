// The Profile tab: who you are (ProfileHeader.js: banner, photo, name, friends) and then your
// progress. Built only from theme tokens and ui.js components.
import { useEffect, useId, useMemo, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { errorText, refreshMe, saveLooks, useAccount } from './account';
import { BOOKS } from './books';
import { pickPhoto, ProfileHeader } from './ProfileHeader';
import { DAILY_GOAL, levelOf, nextMilestone, pct, thisWeek, today, TOTAL_VERSES, weekDays } from './progress';
import { cardStyle, Icon, MARGIN, SPACE, TYPE } from './theme';
import {
  BadgeArt, badgeArtProps, BadgeTile, Bar, BookTile, Button, Card, Confetti, DailyGoal, fmt, haptic, HeroCard, LampArt, SectionHeader, SettingsButton, Sheet,
  StatTile, StreakChip, useReducedMotion, WeekStrip,
} from './ui';

// Books we suggest (dimmed) when you have fewer than four under way.
const SUGGEST = ['Psalms', 'John', 'Proverbs', 'Romans', 'Philippians', 'Matthew'];

export default function StatsScreen({
  progress, summary, daySet, streak, badgeList, c, bottomPad, onPractice, onOpenBook, onAllBooks, onSettings, onProfilePage,
}) {
  const { user, friends, requests } = useAccount();
  const signedIn = !!(user && user.username);
  const [photoError, setPhotoError] = useState('');
  useEffect(() => { refreshMe(); }, []);
  const changePhoto = async () => {
    setPhotoError('');
    try { const data = await pickPhoto(); if (data) { await saveLooks({ avatar: data }); haptic.success(); } } catch (e) { setPhotoError(errorText(e.message)); }
  };
  const [allBadges, setAllBadges] = useState(false);
  const level = levelOf(summary.points);
  const week = useMemo(() => thisWeek(progress), [progress]);
  const days = useMemo(() => weekDays(daySet), [daySet]);
  const todayCount = useMemo(() => today(progress), [progress]);
  const practiced = days.filter((d) => d.state === 'done').length;
  const empty = summary.memVerses === 0 && summary.heardVerses === 0;
  const milestone = nextMilestone(summary.memVerses);

  const books = useMemo(() => {
    const active = summary.books.map((bk, i) => {
      const started = bk.chapters.map((ch, k) => ({ ...ch, k: k + 1 })).filter((ch) => ch.mem || ch.heard);
      const inStarted = started.reduce((a, ch) => a + ch.total, 0);
      const name = BOOKS[i][0];
      const chName = name === 'Psalms' ? 'Psalm' : 'Chapter';
      return {
        i, name, mem: bk.mem, heard: bk.heard, frac: inStarted ? bk.mem / inStarted : 0,
        chapters: started.length === 1 ? `${chName} ${started[0].k}`
          : started.length > 1 ? `${started.length} chapters started` : '',
      };
    }).filter((b) => b.mem || b.heard).sort((a, b) => b.mem - a.mem || b.heard - a.heard);
    const fill = SUGGEST.filter((n) => !active.some((b) => b.name === n))
      .slice(0, Math.max(0, 4 - active.length) + (active.length > 4 ? active.length % 2 : 0))
      .map((n) => ({ i: BOOKS.findIndex((b) => b[0] === n), name: n, mem: 0, frac: 0, dim: true }));
    return { active, all: [...active, ...fill] };
  }, [summary]);

  // The row on this screen: what you're closest to next, then your biggest earned achievements.
  const shownBadges = useMemo(() => {
    const next = nextUp(badgeList).slice(0, 4);
    const earned = badgeList.filter((b) => b.earned).sort((a, b) => b.points - a.points).slice(0, 8 - next.length);
    return [...next, ...earned];
  }, [badgeList]);
  const groups = useMemo(() => achievementGroups(badgeList, summary), [badgeList, summary]);
  const earnedCount = badgeList.filter((b) => b.earned).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[s.wrap, { paddingBottom: bottomPad + SPACE.xl }]}>
        {/* Profile */}
        <View style={s.header}>
          <ProfileHeader c={c} user={signedIn ? user : null} friends={friends}
            onPhoto={signedIn ? changePhoto : undefined} onFriends={signedIn ? () => onProfilePage('friends') : undefined}
            topRight={(<>
              <StreakChip c={c} days={streak.current} />
              <SettingsButton c={c} onPress={onSettings} style={{ marginRight: 0, backgroundColor: c.surface }} />
            </>)}>
            {signedIn ? (<>
              <Button c={c} small kind="secondary" title="Edit profile" onPress={() => onProfilePage('edit')} style={{ flex: 1 }} />
              <Button c={c} small icon="personAdd" title="Add friends" onPress={() => onProfilePage('friends')} style={{ flex: 1 }} />
            </>) : <Button c={c} small title="Sign in" onPress={() => onProfilePage('signin')} style={{ flex: 1 }} />}
          </ProfileHeader>
          {photoError ? <Text style={[TYPE.body, { color: c.danger, marginTop: SPACE.s }]}>{photoError}</Text> : null}
          {signedIn && requests ? (
            <Pressable onPress={() => { haptic.tap(); onProfilePage('friends'); }} accessibilityRole="button"
              accessibilityLabel={`${requests} friend ${requests === 1 ? 'request' : 'requests'}`}
              style={({ pressed }) => [cardStyle(c), s.requests, pressed && { opacity: 0.8 }]}>
              <Icon name="personAdd" color={c.gold} size={22} />
              <Text style={[TYPE.bodyStrong, { color: c.ink, flex: 1 }]}>
                {requests} friend {requests === 1 ? 'request' : 'requests'}
              </Text>
              <Icon name="chev" color={c.faint} size={18} />
            </Pressable>
          ) : null}
        </View>

        {/* Hero */}
        <SectionHeader c={c} title="Progress" style={{ marginTop: SPACE.xl }} />
        <HeroCard c={c} points={summary.points} level={level} />

        {empty ? (
          // Brand-new user: an invitation in place of the stats.
          <Card c={c} style={{ marginTop: SPACE.m, alignItems: 'center', paddingVertical: SPACE.xxl }}>
            <LampArt c={c} />
            <Text style={[TYPE.title, { color: c.ink, marginTop: SPACE.m, textAlign: 'center' }]}>Your first verse is waiting</Text>
            <Button c={c} title="Memorize your first verse" onPress={onPractice} style={{ marginTop: SPACE.l, alignSelf: 'stretch' }} />
          </Card>
        ) : null}

        {/* Daily goal and week */}
        <View style={{ gap: SPACE.m, marginTop: SPACE.m }}>
          <DailyGoal c={c} done={todayCount} goal={DAILY_GOAL} onPractice={onPractice} hideButton={empty} />
          <WeekStrip c={c} days={days} practiced={practiced} />
        </View>

        {empty ? null : (<>
          {/* Stats */}
          <SectionHeader c={c} title="Stats" />
          <View style={s.grid}>
            <View style={s.gridRow}>
              <StatTile c={c} icon="checkCircle" tint={c.success} tintSoft={c.successSoft} value={summary.memVerses}
                label="Verses memorized" delta={week.mem ? `+${fmt(week.mem)} this week` : null} />
              <StatTile c={c} icon="headphones" tint={c.gold} tintSoft={c.goldSoft} value={summary.heardVerses}
                label="Verses heard" delta={week.heard ? `+${fmt(week.heard)} this week` : null} />
            </View>
            <View style={s.gridRow}>
              <StatTile c={c} icon="flame" tint={c.emberFill} tintSoft={c.emberSoft} value={streak.current}
                label="Current streak" unit={streak.current === 1 ? 'day' : 'days'} />
              <StatTile c={c} icon="trophy" tint={c.gold} tintSoft={c.goldSoft} value={streak.best}
                label="Best streak" unit={streak.best === 1 ? 'day' : 'days'} />
            </View>
          </View>

          {/* Next milestone */}
          {milestone ? (
            <Card c={c} style={{ marginTop: SPACE.m }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.m }}>
                <BadgeArt c={c} icon="scroll" earned={false} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPE.bodyStrong, { color: c.ink }]}>
                    {milestone.need} more {milestone.need === 1 ? 'verse' : 'verses'} to unlock {milestone.name}
                  </Text>
                  <Text style={[TYPE.caption, TYPE.num, { color: c.muted, marginTop: 2 }]}>
                    {fmt(milestone.cur)} of {fmt(milestone.goal)} memorized
                  </Text>
                </View>
              </View>
              <View style={{ marginTop: SPACE.m }}>
                <Bar c={c} frac={milestone.cur / milestone.goal} color={c.successFill} height={10}
                  label={`${milestone.name}, ${milestone.cur} of ${milestone.goal} verses`} />
              </View>
              <Text style={[TYPE.caption, TYPE.num, { color: c.muted, marginTop: SPACE.s }]}>
                {pct(summary.memVerses, TOTAL_VERSES).replace('<', 'Under ')} of the whole Bible so far
              </Text>
            </Card>
          ) : null}

        </>)}

        {/* Books (shown to everyone, so new users can open the Bible) */}
        <SectionHeader c={c} title="Books" count={books.active.length} action="View all books" onAction={onAllBooks} />
        <View style={s.grid}>
          {pairs(books.all).map((row, r) => (
            <View key={r} style={s.gridRow}>
              {row.map((b) => (
                <BookTile key={b.name} c={c} name={b.name} mem={b.mem} frac={b.frac} chapters={b.chapters}
                  dim={b.dim} onPress={() => onOpenBook(b.i)} />
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>

        {/* Achievements */}
        <SectionHeader c={c} title="Achievements" count={earnedCount}
          action="See all" onAction={() => setAllBadges(true)} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -MARGIN }}
          contentContainerStyle={{ paddingHorizontal: MARGIN, gap: SPACE.s, paddingBottom: SPACE.xs }}>
          {shownBadges.map((b) => <BadgeTile key={b.id} c={c} badge={b} />)}
        </ScrollView>
      </ScrollView>

      <Sheet c={c} show={allBadges} onClose={() => setAllBadges(false)}>
        <View style={{ maxHeight: 560 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: SPACE.m }}>
            <Text style={[TYPE.title, { color: c.ink, flex: 1 }]}>Achievements</Text>
            <Button c={c} kind="link" title="Done" onPress={() => setAllBadges(false)} />
          </View>
          <Text style={[TYPE.caption, TYPE.num, { color: c.muted, marginTop: -SPACE.s, marginBottom: SPACE.m }]}>
            {fmt(earnedCount)} earned
          </Text>
          <ScrollView contentContainerStyle={{ paddingBottom: SPACE.m }}>
            {groups.map((g) => (
              <View key={g.title} style={{ marginBottom: SPACE.l }}>
                <Text style={[TYPE.bodyStrong, { color: c.ink, marginBottom: SPACE.s }]} accessibilityRole="header">{g.title}</Text>
                {g.note ? <Text style={[TYPE.caption, { color: c.muted, marginTop: -SPACE.xxs, marginBottom: SPACE.s }]}>{g.note}</Text> : null}
                <View style={s.badgeGrid}>
                  {g.items.map((b) => <BadgeTile key={b.id} c={c} badge={b} width="31%" label={g.book ? b.short : undefined} />)}
                  {g.items.length % 3 === 2 ? <View style={{ width: '31%' }} /> : null}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </Sheet>
    </View>
  );
}

// What you're closest to earning: anything under way, then the next overall milestones.
function nextUp(list) {
  const open = list.filter((b) => !b.earned);
  const going = open.filter((b) => b.cur > 0).sort((a, b) => b.cur / b.goal - a.cur / a.goal || a.points - b.points);
  const firstOf = (kind) => open.find((b) => b.kind === kind);
  return [...going, firstOf('memorized'), firstOf('heard')].filter((b, i, a) => b && a.indexOf(b) === i);
}

// The "See all" sheet: overall memorizing and listening, then each book you've started.
// For each, everything earned plus the next two to go for.
function achievementGroups(list, summary) {
  const pick = (items) => [...items.filter((b) => b.earned), ...items.filter((b) => !b.earned).slice(0, 2)];
  const groups = [
    { title: 'Memorizing', items: pick(list.filter((b) => b.kind === 'memorized')) },
    { title: 'Listening', items: pick(list.filter((b) => b.kind === 'heard')) },
  ];
  const started = summary.books.map((bk, i) => ({ i, mem: bk.mem })).filter((b) => b.mem > 0).sort((a, b) => b.mem - a.mem);
  started.forEach(({ i }) => groups.push({ title: BOOKS[i][0], book: true, items: pick(list.filter((b) => b.book === i)) }));
  if (!started.length) {
    groups.push({ title: 'Books', 
      items: list.filter((b) => b.book === BOOKS.findIndex((x) => x[0] === 'Psalms')).slice(0, 3) });
  }
  return groups;
}

// The sheet that rises when you earn something. Several at once share one sheet, led by the
// one worth the most points.
// One achievement, in the bottom sheet. When several are earned at once they come one after another.
export function Celebration({ c, badge, index, total, onShare, onContinue }) {
  useEffect(() => { haptic.success(); }, []);
  const more = index < total;
  return (
    <View style={{ alignItems: 'center', paddingTop: SPACE.l }} accessibilityLiveRegion="polite">
      <BadgeArt c={c} {...badgeArtProps(badge)} earned size={104} />
      <Text style={[TYPE.label, TYPE.num, { color: c.gold, marginTop: SPACE.l }]}>
        {total > 1 ? `Achievement ${index} of ${total}` : 'Achievement earned'}
      </Text>
      <Text style={[TYPE.display, { color: c.ink, marginTop: SPACE.xxs, textAlign: 'center' }]}>{badge.name}</Text>
      <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.xs, textAlign: 'center', maxWidth: 300 }]}>{badge.done}</Text>
      <Text style={[TYPE.title, TYPE.num, { color: c.gold, marginTop: SPACE.m }]} accessibilityLabel={`Plus ${badge.points} points`}>+{fmt(badge.points)} points</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.xl, alignSelf: 'stretch' }}>
        <Button c={c} kind="secondary" icon="share" title="Share" onPress={onShare} style={{ flex: 1 }} />
        <Button c={c} title={more ? 'Next' : 'Continue'} onPress={onContinue} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

// A new level takes the whole screen. It always comes after the achievements that led to it.
export function LevelUp({ c, show, level, points, onClose, onShare }) {
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gid = 'lvl' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [v] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(show);
  if (show && !mounted) setMounted(true);
  useEffect(() => {
    if (!mounted) return;
    if (show) {
      haptic.success();
      pop.setValue(0);
      Animated.parallel([
        Animated.timing(v, { toValue: 1, duration: reduce ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        reduce ? Animated.timing(pop, { toValue: 1, duration: 0, useNativeDriver: true })
          : Animated.spring(pop, { toValue: 1, delay: 180, friction: 6, tension: 70, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: reduce ? 0 : 260, easing: Easing.in(Easing.cubic), useNativeDriver: true })
        .start(({ finished }) => { if (finished) setMounted(false); });
    }
  }, [show, mounted, v, pop, reduce]);
  if (!mounted) return null;
  const size = 184, r = size / 2;
  const next = level.next;
  return (
    <Modal transparent visible onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: v }]}
        accessibilityViewIsModal accessibilityLiveRegion="polite">
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.goldGrad[1]} />
              <Stop offset="0.65" stopColor={c.goldGrad[0]} />
              <Stop offset="1" stopColor={c.bg} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid})`} />
        </Svg>
        <View style={{ flex: 1, paddingTop: insets.top + SPACE.xxl, paddingBottom: insets.bottom + SPACE.xl,
          paddingHorizontal: MARGIN + 4, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[TYPE.label, { color: c.gold }]}>Level up</Text>
            <Animated.View style={{ width: size, height: size, marginTop: SPACE.xl, opacity: pop,
              transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}
              accessible accessibilityLabel={`Level ${level.n}`}>
              <Svg width={size} height={size}>
                <Defs>
                  <LinearGradient id={gid + 'm'} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={c.scheme === 'dark' ? '#EDD08C' : '#E8C46E'} />
                    <Stop offset="1" stopColor={c.goldFill} />
                  </LinearGradient>
                </Defs>
                <Circle cx={r} cy={r} r={r - 1} fill={`url(#${gid}m)`} />
                <Circle cx={r} cy={r} r={r * 0.8} fill="none" stroke={c.goldDeep} strokeOpacity={0.35} strokeWidth={1.5} />
              </Svg>
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ fontFamily: TYPE.display.fontFamily, fontSize: 88, lineHeight: 96, color: c.goldDeep, ...TYPE.num }}>{level.n}</Text>
              </View>
            </Animated.View>
            <Text style={[TYPE.label, { color: c.muted, marginTop: SPACE.xl }]}>Level {level.n}</Text>
            <Text style={[TYPE.display, { color: c.ink, fontSize: 52, lineHeight: 58, marginTop: SPACE.xxs, textAlign: 'center' }]}>{level.name}</Text>
            <Text style={[TYPE.body, TYPE.num, { color: c.muted, marginTop: SPACE.m, textAlign: 'center' }]}>
              {fmt(points)} points
            </Text>
            <Text style={[TYPE.caption, TYPE.num, { color: c.muted, marginTop: SPACE.xxs, textAlign: 'center' }]}>
              {next ? `Next: Level ${next.n} · ${next.name}, at ${fmt(next.at)} points` : 'The highest level'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.s }}>
            <Button c={c} kind="secondary" icon="share" title="Share" onPress={onShare} style={{ flex: 1 }} />
            <Button c={c} title="Continue" onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
        {show ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: Math.max(insets.top, height / 2 - 215) }}>
          <Confetti c={c} width={Math.min(width, 560)} count={60} />
        </View> : null}
      </Animated.View>
    </Modal>
  );
}

const pairs = (a) => a.reduce((out, x, i) => (i % 2 ? out[out.length - 1].push(x) : out.push([x]), out), []);

const s = StyleSheet.create({
  wrap: { paddingHorizontal: MARGIN, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { paddingTop: SPACE.s },
  requests: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.l, padding: SPACE.m },
  grid: { gap: SPACE.s },
  gridRow: { flexDirection: 'row', gap: SPACE.s },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SPACE.s },
});
