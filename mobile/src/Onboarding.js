// The welcome screen for a first-time user: Psalm 119:11, the verse the app is named after,
// and an invitation to learn it. Begin opens that verse in the real app, where Tour.js guides them.
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MARGIN, SERIF, SERIF_M, SPACE, TYPE } from './theme';
import { Button, useReducedMotion } from './ui';

// Psalm 119:11 (ESV). Built in so the introduction works before an ESV key is added.
export const FIRST_VERSE = {
  ref: 'Psalm 119:11', tr: 'ESV', book: 'Psalms', chap: 119, from: 11, to: 11,
  text: '[11] I have stored up your word in my heart, that I might not sin against you.',
};

// Comes in softly after a wait, so the verse is read a line at a time.
function Reveal({ after, style, children }) {
  const reduce = useReducedMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) { v.setValue(1); return undefined; }
    const a = Animated.timing(v, { toValue: 1, delay: after, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, after, reduce]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export default function Onboarding({ onStart, onSkip, c }) {
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[s.page, { paddingTop: insets.top + SPACE.xl, paddingBottom: insets.bottom + SPACE.m }]}>
      <View style={s.middle}>
        <Reveal after={200}><Text style={s.verse}>I have stored up your word in my heart,</Text></Reveal>
        <Reveal after={1100}><Text style={[s.verse, { marginTop: SPACE.s }]}>that I might not sin against you.</Text></Reveal>
        <Reveal after={1900}><Text style={s.ref}>Psalm 119:11, ESV</Text></Reveal>
      </View>
      <Reveal after={2300}>
        <Text style={s.invite}>Welcome to Stored Up. Let’s learn this verse together.</Text>
        <Button c={c} title="Begin" onPress={onStart} style={s.big} />
        <Button c={c} kind="link" title="Skip for now" onPress={onSkip} style={{ marginTop: SPACE.xs }} />
      </Reveal>
    </ScrollView>
  );
}

const styles = (c) => StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: MARGIN + 4 },
  middle: { flex: 1, justifyContent: 'center', paddingVertical: SPACE.l },
  verse: { fontFamily: SERIF_M, fontSize: 40, lineHeight: 48, color: c.ink, letterSpacing: -0.5 },
  ref: { ...TYPE.bodyStrong, color: c.gold, marginTop: SPACE.l },
  invite: { fontFamily: SERIF, fontSize: 20, lineHeight: 28, color: c.ink, marginBottom: SPACE.l },
  big: { minHeight: 54 },
});
