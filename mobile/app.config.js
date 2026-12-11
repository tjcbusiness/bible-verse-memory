// app.json holds the settings. This only adds Google sign-in, which can't be built without its
// iOS client ID: set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID (and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) in
// .env.local or on expo.dev, and the build includes it. See DESIGN.md, "Signing in".
module.exports = ({ config }) => {
  const id = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  if (!id) return config;
  const iosUrlScheme = 'com.googleusercontent.apps.' + id.replace(/\.apps\.googleusercontent\.com$/, '');
  return { ...config, plugins: [...config.plugins, ['@react-native-google-signin/google-signin', { iosUrlScheme }]] };
};
