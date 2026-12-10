// The welcome screen for a first-time user. Start puts Psalm 119:11 (the verse the app is
// named after) in a collection and begins the tour, which runs over the real app (see Tour.js).
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { plain } from './esv';
import { cardStyle, FadeIn, MARGIN, SERIF_I, SERIF_M, SPACE, TYPE } from './theme';
import { Button } from './ui';

// Psalm 119:11 (ESV). Built in so the introduction works before an ESV key is added.
export const FIRST_VERSE = {
  ref: 'Psalm 119:11', tr: 'ESV', book: 'Psalms', chap: 119, from: 11, to: 11,
  text: '[11] I have stored up your word in my heart, that I might not sin against you.',
};

export default function Onboarding({ onStart, onSkip, c }) {
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  return (
    <FadeIn style={{ flex: 1 }} duration={380}>
      <ScrollView contentContainerStyle={[s.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
        <View style={s.middle}>
          <Text style={s.title}>Stored Up</Text>
          <View style={s.quote}>
            <Text style={s.verse}>{plain(FIRST_VERSE.text)}</Text>
            <Text style={s.ref}>Psalm 119:11, ESV</Text>
          </View>
        </View>
        <Button c={c} title="Start" onPress={onStart} style={s.big} />
        <Button c={c} kind="link" title="Skip the introduction" onPress={onSkip} style={{ marginTop: SPACE.xs }} />
      </ScrollView>
    </FadeIn>
  );
}

const styles = (c) => StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: MARGIN + 4 },
  middle: { flex: 1, justifyContent: 'center', paddingVertical: SPACE.l },
  title: { fontFamily: SERIF_M, fontSize: 52, lineHeight: 58, color: c.ink, letterSpacing: -0.8 },
  verse: { fontFamily: SERIF_I, fontSize: 25, lineHeight: 36, color: c.ink },
  quote: { ...cardStyle(c), borderColor: c.goldSoft, backgroundColor: c.goldSoft, marginTop: SPACE.xl, padding: SPACE.xl },
  ref: { ...TYPE.label, color: c.gold, marginTop: SPACE.s },
  big: { minHeight: 54 },
});
