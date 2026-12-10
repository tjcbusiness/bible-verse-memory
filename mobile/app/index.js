// The app is a single screen; App.js handles its own tabs and sheets.
import { useSyncExternalStore } from 'react';

import App from '../App';

// On the web, Expo Router first draws the page on the server, which can't know the
// device's light or dark mode or what's saved on it, and React keeps that first
// drawing's colors. So the app only draws once it's on the device. (Phones don't
// draw on a server, so this changes nothing there.)
const noop = () => () => {};
export default function Index() {
  const onDevice = useSyncExternalStore(noop, () => true, () => false);
  return onDevice ? <App /> : null;
}
