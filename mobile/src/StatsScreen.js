// The Progress tab: the design-language pilot. Built only from theme tokens and ui.js components.
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { FIRST_VERSE_POINTS } from './achievements';
import { BOOKS } from './books';
import { DAILY_GOAL, levelOf, nextMilestone, pct, thisWeek, today, TOTAL_VERSES, weekDays } from './progress';
import { MARGIN, SPACE, TYPE } from './theme';
import {
  BadgeArt, BadgeTile, Bar, BookTile, Button, Card, DailyGoal, fmt, HeroCard, LampArt, SectionHeader, Sheet,
  StatTile, StreakChip, WeekStrip,
} from './ui';

// Books we suggest (dimmed) when you have fewer than four under way.
const SUGGEST = ['Psalms', 'John', 'Proverbs', 'Romans', 'Philippians', 'Matthew'];

export default function StatsScreen({ progress, summary, daySet, streak, badgeList, c, bottomPad, onPractice, onOpenBook, onAllBooks }) {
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
        {/* Header */}
        <View style={s.header}>
          <Text style={[TYPE.display, { color: c.ink, flex: 1 }]} accessibilityRole="header">Progress</Text>
          <StreakChip c={c} days={streak.current} />
        </View>

        {/* Hero */}
        <HeroCard c={c} points={summary.points} level={level} />

        {empty ? (
          // Brand-new user: an invitation in place of the stats.
          <Card c={c} style={{ marginTop: SPACE.m, alignItems: 'center', paddingVertical: SPACE.xxl }}>
            <LampArt c={c} />
            <Text style={[TYPE.title, { color: c.ink, marginTop: SPACE.m, textAlign: 'center' }]}>Your first verse is waiting</Text>
            <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.xs, textAlign: 'center', maxWidth: 280 }]}>
              Hear it a few times, then mark it memorized. That&apos;s your first {FIRST_VERSE_POINTS} points.
            </Text>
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
    groups.push({ title: 'Books', note: 'Memorize a verse in any book to start its achievements.',
      items: list.filter((b) => b.book === BOOKS.findIndex((x) => x[0] === 'Psalms')).slice(0, 3) });
  }
  return groups;
}

// The sheet that rises when you earn something. Several at once share one sheet, led by the
// one worth the most points.
export function Celebration({ c, badges, onShare, onContinue }) {
  const badge = badges && badges[0];
  if (!badge) return null;
  const also = badges.slice(1);
  const total = badges.reduce((a, b) => a + b.points, 0);
  return (
    <View style={{ alignItems: 'center', paddingTop: SPACE.l }} accessibilityLiveRegion="polite">
      <BadgeArt c={c} icon={badge.icon} earned size={104} />
      <Text style={[TYPE.label, { color: c.gold, marginTop: SPACE.l }]}>{also.length ? `${badges.length} achievements earned` : 'Achievement earned'}</Text>
      <Text style={[TYPE.display, { color: c.ink, marginTop: SPACE.xxs, textAlign: 'center' }]}>{badge.name}</Text>
      <Text style={[TYPE.body, { color: c.muted, marginTop: SPACE.xs, textAlign: 'center', maxWidth: 300 }]}>{badge.done}</Text>
      {also.length ? (
        <Text style={[TYPE.caption, { color: c.muted, marginTop: SPACE.s, textAlign: 'center', maxWidth: 300 }]}>
          Also earned: {also.map((b) => b.name).join(', ')}
        </Text>
      ) : null}
      <Text style={[TYPE.title, TYPE.num, { color: c.gold, marginTop: SPACE.m }]} accessibilityLabel={`Plus ${total} points`}>+{fmt(total)} points</Text>
      <View style={{ flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.xl, alignSelf: 'stretch' }}>
        <Button c={c} kind="secondary" icon="share" title="Share" onPress={onShare} style={{ flex: 1 }} />
        <Button c={c} title="Continue" onPress={onContinue} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const pairs = (a) => a.reduce((out, x, i) => (i % 2 ? out[out.length - 1].push(x) : out.push([x]), out), []);

const s = StyleSheet.create({
  wrap: { paddingHorizontal: MARGIN, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: SPACE.m, paddingBottom: SPACE.l },
  grid: { gap: SPACE.s },
  gridRow: { flexDirection: 'row', gap: SPACE.s },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SPACE.s },
});
