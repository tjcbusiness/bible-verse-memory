// Adding a verse, or changing a saved one: type a chapter ("rom 8") or find it in the book list,
// where the chapters open under the book. Picking one fills in all of its verses and shows the
// whole chapter with its headings; the verse numbers then narrow it down to what gets saved.
//
// `editing` (a saved verse) opens it on that verse's chapter and numbers.
// onAdd(verse) gets the finished section, text included. `children` is drawn over everything.
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BOOKS, NT_START } from './books';
import { parts, refText, superscript } from './esv';
import { chapterName, findChapter } from './findChapter';
import { passageError } from './passages';
import { BODY, cardStyle, Icon, MARGIN, Press, RADII, SERIF, SERIF_M, SPACE, TYPE } from './theme';
import { TRANSLATIONS } from './translations';
import { Button, haptic } from './ui';

const ALL = BOOKS.map((_, b) => b);
const versesIn = (at) => BOOKS[at.b][1][at.chap - 1];

// Which verses each block holds. A stanza without a number carries on the verse before it.
function withVerses(list) {
  const out = [];
  let n = 1;
  for (const x of list) {
    if (!x.p) { out.push(x); continue; }
    const pieces = [];
    let first = null;
    for (const p of parts(x.p)) {
      if (p.num) { n = Number(p.num); pieces.push({ num: p.num, v: n }); } else pieces.push({ text: p.text, v: n });
      if (first === null && (p.num || p.text.trim())) first = n;
    }
    out.push({ pieces, first, last: n });
  }
  return out;
}

export default function AddVerse({ visible, onClose, ...rest }) {
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <Page visible={visible} onClose={onClose} {...rest} />
    </Modal>
  );
}

// Made fresh each time the page opens, so everything starts from `editing` or from nothing.
function Page({ visible, editing, onClose, onAdd, translation, c, children }) {
  const insets = useSafeAreaInsets();
  const s = useMemo(() => makeStyles(c), [c]);
  const [edit] = useState(editing || null);         // kept while the page fades out
  const start = edit ? { b: BOOKS.findIndex((x) => x[0] === edit.book), chap: edit.chap } : null;
  const [typed, setTyped] = useState(start ? chapterName(start.b, start.chap) : '');
  const [openBook, setOpenBook] = useState(null);   // the book whose chapters are showing in the list
  const [at, setAt] = useState(start);              // the chapter picked: { b, chap }
  const [from, setFrom] = useState(edit ? String(edit.from) : '1');   // as typed, so a box can be empty for a moment
  const [to, setTo] = useState(edit ? String(edit.to) : '1');
  const [answer, setAnswer] = useState(null);       // { key, blocks } or { key, msg } for the chapter asked for
  const [tries, setTries] = useState(0);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(null);
  const input = useRef(null);
  const scroll = useRef(null);
  const blockY = useRef({});                        // where each block of the chapter starts
  const cardY = useRef(0);
  const goTo = useRef(edit && edit.from > 1 ? edit.from : null);   // verse to scroll to once the chapter is drawn
  const run = useRef(0);                            // changes when the page opens or closes, so a late answer does nothing

  const pick = (b, chap, a, z) => {
    if (input.current) input.current.blur();
    blockY.current = {};
    goTo.current = a > 1 ? a : null;
    setAt({ b, chap }); setTyped(chapterName(b, chap));
    setFrom(String(a || 1)); setTo(String(z || BOOKS[b][1][chap - 1]));
    setOpenBook(b); setProblem(null);
  };

  useEffect(() => { const r = run; r.current++; return () => { r.current++; }; }, [visible]);

  // The whole chapter, laid out with its headings.
  const b = at ? at.b : null, chap = at ? at.chap : null;
  const key = at ? `${translation} ${b} ${chap} ${tries}` : '';
  useEffect(() => {
    if (b === null) return undefined;
    let stale = false;
    TRANSLATIONS[translation].fetchBlocks({ book: BOOKS[b][0], chap, from: 1, to: BOOKS[b][1][chap - 1] }).then(
      (blocks) => { if (!stale) setAnswer({ key, blocks }); },
      (e) => { if (!stale) setAnswer({ key, msg: passageError(e) }); });
    return () => { stale = true; };
  }, [key, b, chap, translation]);
  const chapter = answer && answer.key === key ? answer : null;   // null while it loads
  const blocks = useMemo(() => withVerses((chapter && chapter.blocks) || []), [chapter]);

  const max = at ? versesIn(at) : 0;
  const a = Number(from), z = Number(to);
  const unpicked = c.faint + 'A6';   // verses outside the ones chosen: faint, at 65%
  const ready = !!(chapter && chapter.blocks);
  const valid = !!at && a >= 1 && z >= a && z <= max;
  const inRange = (v) => valid && v >= a && v <= z;
  const showVerse = (v) => {
    const i = blocks.findIndex((x) => x.pieces && v >= x.first && v <= x.last);
    if (i >= 0 && blockY.current[i] !== undefined && scroll.current) {
      goTo.current = null;
      scroll.current.scrollTo({ y: Math.max(0, cardY.current + blockY.current[i] - SPACE.l), animated: true });
    }
  };
  // Leaving a box puts its number inside the chapter, and keeps the two in order.
  const settle = (which) => {
    const put = (t, or) => Math.min(max, Math.max(1, Number(t) || or));
    let f = put(from, 1), t = put(to, max);
    if (f > t) { if (which === 'from') t = f; else f = t; }
    setFrom(String(f)); setTo(String(t));
    showVerse(which === 'from' ? f : t);
  };
  const digits = (set) => (t) => set(t.replace(/\D/g, '').slice(0, 3));

  const save = () => {
    if (!valid || saving) return;
    const v = { book: BOOKS[at.b][0], chap: at.chap, from: a, to: z, tr: translation };
    v.ref = refText(v);
    if (edit && edit.ref === v.ref) { onClose(); return; }
    // The text to keep is asked for on its own, so it's exactly these verses.
    const mine = run.current;
    setSaving(true); setProblem(null);
    TRANSLATIONS[translation].fetchText(v).then(
      (text) => { if (mine === run.current) { setSaving(false); onAdd({ ...v, text }); } },
      (e) => { if (mine === run.current) { setSaving(false); setProblem(passageError(e)); } });
  };

  // ---------- finding a chapter ----------
  const found = useMemo(() => (typed.trim() ? findChapter(typed) : null), [typed]);
  const chaptersFound = !at && found ? found.chapters : [];
  const booksShown = found ? found.books : ALL;
  const only = found && booksShown.length === 1 ? booksShown[0] : null;   // one match: open it straight away
  const submit = () => {
    if (at || !found) return;
    const x = found.chapters[0];
    if (x) { haptic.tap(); pick(x.b, x.chap, x.from, x.to); } else if (booksShown.length) setOpenBook(booksShown[0]);
  };
  const tapBook = (k) => {
    haptic.tap();
    if (BOOKS[k][1].length === 1) pick(k, 1); else setOpenBook(openBook === k ? null : k);
  };
  const bookRow = (k, last) => {
    const [name, verses] = BOOKS[k];
    const open = verses.length > 1 && (openBook === k || only === k);
    return (
      <View key={k} style={!last && s.line}>
        <Press style={s.row} onPress={() => tapBook(k)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Text style={s.rowText}>{name}</Text>
          <Text style={s.count}>{verses.length} {verses.length === 1 ? 'chapter' : 'chapters'}</Text>
        </Press>
        {open ? (
          <View style={s.grid}>
            {verses.map((_, i) => (
              <Press key={i} style={s.cell} onPress={() => { haptic.tap(); pick(k, i + 1); }}
                accessibilityRole="button" accessibilityLabel={chapterName(k, i + 1)}>
                <Text style={s.cellText}>{i + 1}</Text>
              </Press>
            ))}
          </View>
        ) : null}
      </View>
    );
  };
  const bookGroup = (title, list) => (
    <View key={title || 'found'}>
      {title ? <Text style={s.label}>{title}</Text> : null}
      <View style={[s.group, !title && { marginTop: SPACE.m }]}>{list.map((k, i) => bookRow(k, i === list.length - 1))}</View>
    </View>
  );

  const number = (label, value, set, which) => (
    <View style={{ flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.number} value={value} onChangeText={digits(set)} onBlur={() => settle(which)}
        keyboardType="number-pad" selectTextOnFocus maxLength={3} accessibilityLabel={`${label}, 1 to ${max}`} />
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.page, { paddingTop: insets.top }]}>
      <View style={s.top}>
        <Press style={s.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" color={c.ink} /></Press>
        <Text style={s.title} accessibilityRole="header">{edit ? 'Edit verse' : 'Add a verse'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={s.find}>
        <TextInput ref={input} style={s.field} value={typed} placeholder="Book and chapter" placeholderTextColor={c.muted}
          onChangeText={(t) => { setTyped(t); setAt(null); setOpenBook(null); }} onSubmitEditing={submit}
          selectTextOnFocus autoCorrect={false} autoCapitalize="words" returnKeyType="go" accessibilityLabel="Book and chapter" />
        <Press style={[s.books, !at && !found && { backgroundColor: c.accentSoft }]} accessibilityRole="button" accessibilityLabel="All books"
          onPress={() => { haptic.tap(); if (input.current) input.current.blur(); setTyped(''); setAt(null); }}>
          <Icon name="bookOpen" color={c.ink} size={24} />
        </Press>
      </View>

      {at ? (<>
        <View style={s.range}>
          {number('Verse', from, setFrom, 'from')}
          <Text style={s.toWord}>to</Text>
          {number('Through', to, setTo, 'to')}
        </View>
        <ScrollView key="chapter" ref={scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <View style={s.card} onLayout={(e) => { cardY.current = e.nativeEvent.layout.y; }}>
            <Text style={s.cardTitle}>{chapterName(at.b, at.chap)} ({translation})</Text>
            {!chapter ? <Text style={s.msg}>Loading…</Text>
              : chapter.msg ? (<>
                <Text style={[s.msg, { color: c.danger }]}>{chapter.msg}</Text>
                <Button c={c} kind="secondary" title="Try again" style={{ marginTop: SPACE.m }} onPress={() => setTries(tries + 1)} />
              </>) : blocks.map((x, i) => (
                <View key={i} onLayout={(e) => {
                  blockY.current[i] = e.nativeEvent.layout.y;
                  if (goTo.current && x.pieces && goTo.current >= x.first && goTo.current <= x.last) showVerse(goTo.current);
                }}>
                  {x.h ? <Text style={s.heading} accessibilityRole="header">{x.h}</Text>
                    : x.t ? <Text style={s.psalmTitle}>{x.t}</Text> : (
                      <Text style={s.text}>
                        {x.pieces.map((p, k) => (p.num
                          ? <Text key={k} style={{ fontFamily: BODY, color: inRange(p.v) ? c.gold : unpicked }}>{superscript(p.num)}{' '}</Text>
                          : <Text key={k} style={inRange(p.v) ? null : { color: unpicked }}>{p.text}</Text>))}
                      </Text>
                    )}
                </View>
              ))}
          </View>
        </ScrollView>
        <View style={[s.bottom, { paddingBottom: insets.bottom + SPACE.s }]}>
          {problem ? <Text style={[s.msg, { color: c.danger, marginBottom: SPACE.xs }]}>{problem}</Text> : null}
          <Button c={c} disabled={!valid || saving || !ready} style={[{ minHeight: 52 }, (!valid || saving || !ready) && { opacity: 0.4 }]}
            title={edit ? 'Save' : valid ? `Add ${refText({ book: BOOKS[at.b][0], chap: at.chap, from: a, to: z })}` : 'Add'} onPress={save} />
        </View>
      </>) : (
        <ScrollView key="books" contentContainerStyle={[s.body, { paddingBottom: insets.bottom + SPACE.xxl }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {chaptersFound.length ? (
            <View style={[s.group, { marginTop: SPACE.m }]}>
              {chaptersFound.map((x, i) => {
                const name = x.from ? refText({ book: BOOKS[x.b][0], chap: x.chap, from: x.from, to: x.to }) : chapterName(x.b, x.chap);
                return (
                  <Press key={name} style={[s.row, i < chaptersFound.length - 1 && s.line]} accessibilityRole="button"
                    onPress={() => { haptic.tap(); pick(x.b, x.chap, x.from, x.to); }}>
                    <Text style={s.rowText}>{name}</Text>
                  </Press>
                );
              })}
            </View>
          ) : !found ? (<>
            {bookGroup('Old Testament', ALL.slice(0, NT_START))}
            {bookGroup('New Testament', ALL.slice(NT_START))}
          </>) : booksShown.length ? bookGroup(null, booksShown)
            : <Text style={[s.msg, { textAlign: 'center', marginTop: SPACE.xl }]}>{`No book matches "${typed.trim()}"`}</Text>}
        </ScrollView>
      )}
      {children}
    </KeyboardAvoidingView>
  );
}

function makeStyles(c) {
  const wide = { width: '100%', maxWidth: 560, alignSelf: 'center' };
  const field = { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: RADII.inner, height: 52,
    paddingHorizontal: SPACE.m, fontFamily: BODY, fontSize: 17, color: c.ink };
  return StyleSheet.create({
    page: { flex: 1, backgroundColor: c.bg },
    top: { ...wide, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: SPACE.s, paddingTop: SPACE.s, paddingBottom: SPACE.xs },
    close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { flex: 1, ...TYPE.title, color: c.ink, textAlign: 'center' },
    find: { ...wide, flexDirection: 'row', gap: SPACE.xs, paddingHorizontal: MARGIN, paddingTop: SPACE.xs, paddingBottom: SPACE.xs },
    field: { ...field, flex: 1 },
    books: { width: 52, height: 52, borderRadius: RADII.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
    body: { ...wide, paddingHorizontal: MARGIN, paddingBottom: SPACE.xl },
    label: { ...TYPE.label, color: c.muted, marginTop: SPACE.m, marginBottom: SPACE.xs },
    group: { ...cardStyle(c), paddingHorizontal: SPACE.m, paddingVertical: SPACE.xxs },
    line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52, gap: SPACE.s },
    rowText: { fontFamily: SERIF, fontSize: 20, color: c.ink, fontVariant: ['lining-nums'], flexShrink: 1 },
    count: { ...TYPE.caption, ...TYPE.num, color: c.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, paddingBottom: SPACE.m },
    cell: { width: 48, height: 44, borderRadius: RADII.inner, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' },
    cellText: { fontFamily: SERIF, fontSize: 19, color: c.ink, fontVariant: ['lining-nums', 'tabular-nums'] },
    number: { ...field, ...TYPE.num },
    range: { ...wide, flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.s, paddingHorizontal: MARGIN, paddingBottom: SPACE.s },
    toWord: { ...TYPE.body, color: c.muted, paddingBottom: 15 },
    card: { ...cardStyle(c), padding: SPACE.l, marginTop: SPACE.xs, minHeight: 90 },
    cardTitle: { ...TYPE.label, color: c.muted },
    heading: { fontFamily: SERIF_M, fontSize: 19, lineHeight: 25, color: c.ink, marginTop: SPACE.l },
    psalmTitle: { ...TYPE.caption, color: c.muted, marginTop: SPACE.s },
    text: { fontFamily: SERIF, fontSize: 20, lineHeight: 30, color: c.ink, marginTop: SPACE.s },
    msg: { ...TYPE.body, color: c.muted, marginTop: SPACE.xs },
    bottom: { ...wide, paddingHorizontal: MARGIN, paddingTop: SPACE.s, backgroundColor: c.bg },
  });
}
