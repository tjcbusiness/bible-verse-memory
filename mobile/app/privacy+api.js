// The privacy policy, at https://stored-up.expo.app/privacy (the link App Store Connect asks for).
// A plain web page from the server: it isn't part of the app, and it loads nothing from anywhere else.
//
// Keep it true. Change it, and UPDATED, whenever the app starts or stops collecting something, or
// sends something to a new service (see server/social.js for what an account stores).
// No personal information about the developer goes on this page.

const UPDATED = 'December 28, 2026';

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stored Up Privacy Policy</title>
<meta name="description" content="What Stored Up collects, why, and how to delete it.">
<style>
  :root { color-scheme: light dark; --bg: #FAF7F0; --ink: #1B2440; --muted: #5B6478; --line: #E8E2D4; --gold: #7A5A14; }
  @media (prefers-color-scheme: dark) { :root { --bg: #1C1C1E; --ink: #F2F0EA; --muted: #A6A6AB; --line: #3A3A3E; --gold: #E3C27A; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; -webkit-text-size-adjust: 100%; }
  main { max-width: 42rem; margin: 0 auto; padding: 56px 24px 80px; overflow-wrap: break-word; }
  h1, h2 { font-family: 'EB Garamond', 'Iowan Old Style', Georgia, serif; font-weight: 500; line-height: 1.2; text-wrap: balance; }
  h1 { font-size: 2.5rem; margin: 0; }
  h2 { font-size: 1.6rem; margin: 40px 0 8px; padding-top: 32px; border-top: 1px solid var(--line); }
  p, ul { margin: 0 0 14px; }
  ul { padding-left: 22px; }
  li { margin-bottom: 8px; }
  .date { color: var(--muted); margin: 8px 0 28px; }
  a { color: var(--gold); text-underline-offset: 3px; }
  a:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; border-radius: 2px; }
</style>
</head>
<body>
<main>
<h1>Stored Up Privacy Policy</h1>
<p class="date">Last updated ${UPDATED}</p>

<p>Stored Up is an app for memorizing Bible verses. This page explains what the app collects, why, and how to delete it.</p>
<p>Stored Up has no ads, doesn’t sell your information, and doesn’t track you across other apps or websites.</p>

<h2>What we collect</h2>
<ul>
  <li><strong>Sign-in details.</strong> When you sign in with Apple, we receive an ID that identifies your account, and the name and email address you choose to share. If you use Hide My Email, we only receive Apple’s relay address. We never see your Apple password.</li>
  <li><strong>Your profile.</strong> Your name, your username, the banner you pick and, if you add one, a profile photo.</li>
  <li><strong>Your verses and progress.</strong> Your collections, which verses you’ve heard or memorized and when, the days you practiced, and your listening settings.</li>
  <li><strong>Friends.</strong> Your friends and friend requests.</li>
</ul>
<p>We use this to run the app: to sign you in, keep your verses and progress the same on each of your devices, work out your points, streak and achievements, and let you learn with friends.</p>

<h2>Microphone and speech</h2>
<p>If you choose Speak, the app listens while you recite a verse and checks your words against it. Your phone’s speech recognition turns your voice into text, and Apple may process the audio on its servers to do that, under <a href="https://www.apple.com/legal/privacy/">Apple’s privacy policy</a>. We don’t record, receive or keep your voice or the text of what you said. We only save that you memorized the verse.</p>
<p>Speak is optional. You can recite by typing instead, and you can turn off the microphone in your phone’s settings.</p>

<h2>Photos</h2>
<p>The app only gets the photo you pick for your profile. It can’t see the rest of your library.</p>

<h2>What other people can see</h2>
<ul>
  <li><strong>Anyone signed in</strong> can find you by name or username, and can see your name, username, photo, banner, the month you joined and how many friends you have.</li>
  <li><strong>If your account is public,</strong> which is how new accounts start, they can also see your progress, your achievements and the collections you’ve made public.</li>
  <li><strong>If your account is private,</strong> only friends you’ve accepted can see those. Turn Public off in Profile, under Edit profile.</li>
</ul>
<p>Collections are private unless you make them public. Your email address is never shown to other people.</p>

<h2>Services that help run the app</h2>
<p>These companies handle information for us, or receive it so that a feature works:</p>
<ul>
  <li><strong>Apple</strong> provides sign-in, speech recognition and app delivery. If you’re testing through TestFlight, Apple also shares crash reports, usage information and any feedback you send with us.</li>
  <li><strong>Expo</strong> hosts our server and delivers app updates.</li>
  <li><strong>Neon</strong> hosts our database.</li>
  <li><strong>Crossway</strong> provides the ESV text and audio. Our server asks for the text, so Crossway doesn’t learn who you are. Audio plays straight from Crossway, so it can see your IP address and which verse is playing.</li>
</ul>
<p>Like any online service, these companies may keep basic technical records, such as IP addresses. We don’t share your information with anyone else unless the law requires it.</p>

<h2>Keeping and deleting your information</h2>
<p>We keep your information for as long as you have an account. To delete your account, open Profile, tap Edit profile, then Delete account at the bottom. This removes your profile, photo, collections, progress and friends from our database right away. Copies may stay in our database provider’s backups for a short time.</p>
<p>If someone added one of your public collections to theirs, they keep their copy, and it may still show your name and username. Contact us if you’d like that removed.</p>
<p>The app also keeps a copy of your verses and progress on your phone, so it works faster. Deleting the app removes it.</p>
<p>You can change your name, username and photo in the app at any time. You can also contact us to ask for a copy of your information, or to have it corrected or deleted.</p>

<h2>Security</h2>
<p>Information is encrypted while it travels between the app and our server. No service can promise perfect security, but we collect little and limit who can reach it.</p>

<h2>Children</h2>
<p>Stored Up isn’t directed to children under 13, and we don’t knowingly collect their information. If you think a child has given us information, contact us and we’ll delete it.</p>

<h2>Changes</h2>
<p>If this policy changes, we’ll update this page and the date at the top.</p>

<h2>Contact</h2>
<p>For questions or requests, open Stored Up in the TestFlight app and tap Send Beta Feedback. Include your username so we can find your account.</p>
</main>
</body>
</html>`;

export function GET() {
  return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
