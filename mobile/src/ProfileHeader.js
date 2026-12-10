// The top of a profile: banner, photo, name, @username, when they joined and how many friends
// they have. Used on your Profile tab and on other people's profiles (ProfileScreen.js).
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useId } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { usePhoto } from './account';
import { Icon, RADII, SPACE, TYPE } from './theme';
import { haptic } from './ui';

// Banner styles: the same names as BANNERS in server/social.js. Each is a soft two-color wash
// with a rising sun; `dark` is used in dark mode so the banner doesn't glare.
export const BANNER_STYLES = {
  dawn: { name: 'Dawn', light: ['#FBEFD2', '#E8C77F'], dark: ['#4A3D22', '#2E2717'], sun: '#FFFFFF' },
  sea: { name: 'Sea', light: ['#E3EBF5', '#8EA8C8'], dark: ['#2B3A52', '#1C2638'], sun: '#FFFFFF' },
  olive: { name: 'Olive', light: ['#E7EEDC', '#9DB68A'], dark: ['#33402A', '#20291B'], sun: '#FFFFFF' },
  dusk: { name: 'Dusk', light: ['#F6E1D7', '#C9917F'], dark: ['#4A3029', '#2C1E1A'], sun: '#FFFFFF' },
  night: { name: 'Night', light: ['#34406A', '#1B2440'], dark: ['#2A3354', '#141A2E'], sun: '#E8C77F' },
};
export const BANNER_KEYS = Object.keys(BANNER_STYLES);

export function Banner({ c, style: kind = 'dawn', height = 132, radius = RADII.card, children }) {
  const gid = 'banner' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const b = BANNER_STYLES[kind] || BANNER_STYLES.dawn;
  const [from, to] = c.scheme === 'dark' ? b.dark : b.light;
  const night = kind === 'night';
  return (
    <View style={{ height, borderRadius: radius, overflow: 'hidden' }}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid})`} />
        {/* A low sun on the right, with rings of light around it. */}
        <Circle cx="82%" cy="118%" r="34%" fill={b.sun} opacity={night ? 0.5 : 0.35} />
        <Circle cx="82%" cy="118%" r="52%" fill="none" stroke={b.sun} strokeWidth="1.5" opacity={night ? 0.3 : 0.4} />
        <Circle cx="82%" cy="118%" r="72%" fill="none" stroke={b.sun} strokeWidth="1.5" opacity={night ? 0.18 : 0.25} />
        {night ? [[12, 22], [26, 48], [41, 18], [55, 36], [8, 70], [64, 14]].map(([x, y]) => (
          <Circle key={x} cx={`${x}%`} cy={`${y}%`} r="1.6" fill="#E8C77F" opacity="0.8" />
        )) : null}
      </Svg>
      {children}
    </View>
  );
}

// A round photo, or the first letter of the name when there is no photo.
export function Avatar({ c, user, size = 40, ring = false }) {
  const photo = usePhoto(user);
  const letter = ((user && user.name) || '?').trim().charAt(0).toUpperCase();
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[box, { backgroundColor: c.goldSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
      ring && { borderWidth: 4, borderColor: c.bg, width: size + 8, height: size + 8, borderRadius: (size + 8) / 2 }]}>
      {photo ? <Image source={{ uri: photo }} style={box} accessibilityIgnoresInvertColors />
        : <Text style={{ fontFamily: TYPE.title.fontFamily, fontSize: size * 0.48, color: c.gold }}>{letter}</Text>}
    </View>
  );
}

// Asks for a photo from the library, cropped square and shrunk to 256 pixels. Returns a JPEG
// data URL, or null if the person cancels or doesn't allow access.
export async function pickPhoto() {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (res.canceled || !res.assets || !res.assets.length) return null;
  const ctx = ImageManipulator.ImageManipulator.manipulate(res.assets[0].uri);
  ctx.resize({ width: 256 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.7, base64: true });
  return out.base64 ? 'data:image/jpeg;base64,' + out.base64 : null;
}

const joinedText = (when) => {
  const d = new Date(when);
  return Number.isNaN(d.getTime()) ? '' : 'Joined ' + d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

// `user` null means signed out: an empty photo and the "Profile" title. `onPhoto` makes the
// photo tappable (your own profile); `topRight` sits on the banner; `children` are the buttons.
export function ProfileHeader({ c, user, friends, onPhoto, onFriends, topRight, bannerHeight, children }) {
  const size = 88;
  const photo = (
    <View>
      <Avatar c={c} user={user} size={size} ring />
      {onPhoto ? (
        <View style={[styles.camera, { backgroundColor: c.accent, borderColor: c.bg }]}>
          <Icon name="camera" color={c.accentInk} size={15} />
        </View>
      ) : null}
    </View>
  );
  return (
    <View>
      <Banner c={c} style={user ? user.banner : 'dawn'} height={bannerHeight}>
        {topRight ? <View style={styles.topRight}>{topRight}</View> : null}
      </Banner>
      <View style={styles.photoRow}>
        {onPhoto ? (
          <Pressable onPress={() => { haptic.tap(); onPhoto(); }} accessibilityRole="button"
            accessibilityLabel={user && user.avatar ? 'Change profile photo' : 'Add a profile photo'}
            style={({ pressed }) => pressed && { opacity: 0.8 }}>{photo}</Pressable>
        ) : photo}
      </View>
      <Text style={[TYPE.display, { color: c.ink, marginTop: SPACE.s }]} accessibilityRole="header" numberOfLines={2}>
        {user ? user.name : 'Profile'}
      </Text>
      {user ? (<>
        <Text style={[TYPE.body, { color: c.muted, fontSize: 17 }]}>@{user.username}</Text>
        <View style={styles.meta}>
          {user.joined ? (
            <View style={styles.metaItem}>
              <Icon name="calendar" color={c.muted} size={16} />
              <Text style={[TYPE.label, { color: c.muted }]}>{joinedText(user.joined)}</Text>
            </View>
          ) : null}
          <Pressable onPress={onFriends ? () => { haptic.tap(); onFriends(); } : undefined} disabled={!onFriends}
            accessibilityRole={onFriends ? 'button' : 'text'} hitSlop={8} style={styles.metaItem}>
            <Text style={[TYPE.label, TYPE.num, { color: c.ink, fontFamily: TYPE.bodyStrong.fontFamily }]}>{friends}</Text>
            <Text style={[TYPE.label, { color: c.muted }]}>{friends === 1 ? 'friend' : 'friends'}</Text>
          </Pressable>
        </View>
      </>) : null}
      {children ? <View style={styles.buttons}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topRight: { position: 'absolute', top: SPACE.s, right: SPACE.s, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  photoRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -48, paddingLeft: SPACE.m, gap: SPACE.s },
  buttons: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.m },
  camera: { position: 'absolute', right: 2, bottom: 2, width: 30, height: 30, borderRadius: 15, borderWidth: 3,
    alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: SPACE.l, rowGap: SPACE.xs, marginTop: SPACE.s },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xxs + 2, minHeight: 28 },
});
