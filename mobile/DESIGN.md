# Stored Up design language (piloted on Progress)

## Rationale

Stored Up should feel like a well-bound Bible in a quiet room: warm ivory pages, deep navy ink, and gold used only for what you have earned. The Progress tab is the pilot. White cards on ivory carry the hierarchy instead of hairline rules, so each idea (your level, today, this week, your books, your badges) is one object you can take in at a glance. Rewards are always the next small step (190 points to Listener, 3 verses to First 10, 2 verses to today's goal), never a distant percentage of the whole Bible. Celebration is quiet: a gold medallion, a short burst of paper and a soft haptic, never a mascot. Missed days are drawn as plain empty circles, never in red.

## Tokens (`src/theme.js`)

| Role | Light | Dark |
|---|---|---|
| Background | `#FAF7F0` warm ivory | `#1C1C1E` soft charcoal |
| Surface (cards) | `#FFFFFF` | `#2A2A2D` |
| Card border | navy at 7% | cream at 8% |
| Text | `#1B2440` deep navy | `#F2F0EA` warm cream |
| Secondary text | `#5B6478` (6.0:1 on ivory) | `#A6ADBF` |
| Gold fill (bars, rings, medallions) | `#D4A94A` | `#D9B45E` |
| Gold text | `#7A5A14` (5.9:1 on ivory, 5.0:1 on the hero gold) | `#E3C27A` |
| Gold deep (icons on gold) | `#5E4410` | `#3D2C08` |
| Hero gradient | `#FFF9EA` to `#F4E2B6` | `#3A3222` to `#2A2A2D` |
| Success fill / text | `#5E9C76` / `#3B6E51` | `#6FB48A` / `#8CCBA4` |
| Streak fill / text | `#E0702E` / `#9A4513` | `#F08A4B` / `#F5A06A` |
| Primary button | navy `#1B2440`, ivory label | cream `#F2F0EA`, charcoal label |

Older keys (`card`, `line`, `soft`, `green`) remain so other screens keep working until they move to the new system.

**Type** (`TYPE`): EB Garamond Medium for headings and numbers, Inter for UI. Every number uses tabular lining figures.

| Style | Font | Size / line height |
|---|---|---|
| display | Garamond 500 | 36 / 42 |
| title | Garamond 500 | 24 / 30 |
| section | Garamond 500 | 21 / 26 |
| statHero | Garamond 500 | 44 / 48 |
| stat | Garamond 500 | 30 / 34 |
| body / bodyStrong | Inter 400 / 600 | 15 / 21 |
| label | Inter 500 | 13 / 17 |
| caption | Inter 400 | 13 / 17 |

**Layout**:
- Spacing is an 8pt grid (`SPACE` = 4, 8, 12, 16, 20, 24, 32, 40), with 20pt screen margins (`MARGIN`).
- Radii (`RADII`): 20 for cards, 12 for buttons and inner elements, pill for chips.
- Touch targets are at least 44pt (`TOUCH`).
- Shadow (`shadow(c)`): navy, 6% opacity, 16 blur, 6 down; 35% black in dark mode.
- `cardStyle(c)` combines surface, border, radius and shadow.

## Across the app

- **Verses home:** "Collections" header with a count, collection cards (icon, name, progress bar), and a "New collection" button.
- **A collection:** one row per verse with just its reference (Garamond), a small green "Memorized" under it when memorized, and three outlined round buttons on the right: headphones, text, then exam (a clipboard with a check). The headphones open the verse page on the big reference and start reading it aloud, repeating until the speaker is turned off. The text button opens the same page on the words, silent. The exam button opens a menu with Speak (shown, not yet available) and Type. Tapping the reference opens a sheet with Add to another collection (lists your own collections other than this one, plus New collection, which starts a collection holding the verse; you stay where you are) and, in your own collections only, Remove from collection. Someone else's collection can't be changed, so its sheet has only Add to another collection. There is no way to mark a verse memorized by hand: only passing Type (or Speak, once built) does it, and the Bible grid only shows progress.
- **Changing a collection's verses** (your own collections only): the three dots hold Recite, Edit (the Add a verse page opened on that verse; it keeps its place), Add to another collection and Remove from collection. Swiping a row left (`src/SwipeRow.js`) deletes it: a short swipe stops with a red Delete button showing, a long one (past 55% of the row) deletes when let go. Tapping the row or scrolling closes the button. VoiceOver has a Delete action on the row instead.
- **Adding a verse** (`src/AddVerse.js`): a box to type a book and chapter in (`src/findChapter.js` matches names, parts of names and short forms, and takes verses too, as in "jn 3:16-18"), with a book button beside it for the full book list. A book's chapters open under it. Picking a chapter fills in its first and last verse and shows the whole chapter with its headings; the verse boxes stay above it, and verses outside them are faint, and the text moves to the start of the chosen verses (their heading, when they open a section). The text that's saved is asked for separately, so it never holds a heading.
- **The verse page:** two round toggles in the bottom corners, a speaker on the left and a text icon (three lines, the last shorter) on the right. Each is filled in (accent) while it's on: the speaker while reading aloud, the paragraph mark while the words are showing. Back returns to the collection and stops reading.
- **Sheets and dialogs:** Settings and Add a verse group their rows into cards; inputs are 52pt white fields; dialogs are cards on a dimmed screen.
- **Account first:** anyone without an account (or whose phone has no saved session) opens the app on a title screen (`AccountGate` in `src/ProfileScreen.js`): "Stored Up" in the middle, and Continue with Apple (iPhone only, Apple's own black button, white in dark mode) and Continue with Google at the bottom. The same tap makes an account the first time and signs in after, so there's no separate Create account. A new account then sees "Welcome" for one second, then fills in its profile: Username, First name, Middle name and Last name (first and last required, middle optional). Other people see "First Last"; the middle name is only shown to you, in Edit profile, which has the same four fields. The introduction comes only after that, and only if this phone hasn't had it. Signing out returns to the title screen. A saved session counts as signed in even offline.
- **Introduction:** Psalm 119:11 fills the screen a line at a time, with one invitation (Begin, or Skip for now). Begin opens that verse on the real verse page, and the tour (`src/Tour.js`) helps the person memorize it: read or hear it, hide the words, practice, then recite it. Each step rings the real buttons it's about in gold and explains them in a card with a row of progress marks. Some steps move on when the person taps the button they're asked to; the reading and practicing steps name every option, leave those buttons free to use, and wait for Next. When Recite is tapped, a card over the sheet explains Speak and Type; the sheet itself never changes. While there's something to read the screen isn't dimmed. The typing and speaking screens add a line of coaching, only during the introduction. Reciting it is what memorizes it; a miss goes back to practicing with "So close". Then come "You did it", the achievements and level they just earned, and a short look around: add a verse for real (or Next to pass), My Verses, Collections, Profile, each card ringing the tab it describes. It ends on My Verses. Every step but the last has Skip. Settings can replay it.
- **Collections tab:** Featured (the ready-made collections in `src/library.js`, then public collections by trusted members; shown signed in or out), then Community (your friends' public collections; a Sign in button when signed out), then My Public Collections when signed in (your own collections with Public on; tapping one opens it in My Verses, not the add sheet). New collections start private. Public collections from anyone else aren't shown on this tab. Every card and sheet shows its author on the right: their photo (or initial) with their name under it ("Stored Up", @storedup, for the ready-made ones, set by `OFFICIAL` in `src/library.js`). Tapping it opens that profile. A collection already in My Verses gets a green check after its title. Each shows at most 4 cards; View all beside the section title opens the whole section with a search bar that matches words in collection names (any order, any case). Cards open a sheet listing the passages; "Add to my verses" fetches the text through the key server (see "The ESV key server" below) and saves it as a new collection in Verses.
- **Profile tab** (`src/StatsScreen.js`, top part in `src/ProfileHeader.js`): your banner with Settings on it, your round photo overlapping its bottom edge (tap it to pick a new one), name, @username, "Joined <month year>" and your friend count (tap to open Friends), then Edit profile and Add friends side by side. A card shows waiting friend requests. Signed out, the photo is empty, the title is "Profile" and the one button is Sign in. Below it is your progress, unchanged: level and points, today, the week, stats, books and achievements.
- **Profile pages** (`src/ProfileScreen.js`, one sheet): Sign in, Friends (search to add people, requests, your friends), Edit profile (photo, banner, username, first, middle and last name, Sign out, Delete account) and someone else's profile. That one shows less than your own tab: a shorter banner, their photo, name, @username, join date and friend count, their friend button, then their Progress: the same hero card (level and points) and Verses memorized and Verses heard tiles as your own tab, with "+N this week" while it's still that week (no streak), the achievements they've earned and their public collections. The Stored Up account's profile also lists the ready-made collections. Opening one of those collections switches to the Collections tab with it open.
- **Bible screen:** opened from "View all books" or a book tile on Profile (no longer a tab). Its verse boxes keep their own tokens (`boxEmpty`, `boxHeard`, `boxMem`) so palette changes never move them. Tapping a box shows a small popup above it (below it near the top of the screen): "Verse 11", "Heard 4 times", and "Memorized" in green if it is. Tapping anywhere closes it.

## Components (`src/ui.js`)

| Component | What it is |
|---|---|
| `Card` | Basic surface |
| `Button` | primary, secondary or link |
| `SectionHeader` | Title, optional count pill and action |
| `CountUp` | Number that counts up |
| `Ring` | Animated progress ring with a VoiceOver label |
| `Bar` | Animated bar; anything started shows a visible sliver |
| `HeroCard` | Level, points, progress to the next level, one-time shimmer |
| `Medallion` | Gold mark for points |
| `DailyGoal` | Ring and Practice button |
| `WeekStrip` | Monday to Sunday |
| `StatTile` | Icon, number, label, optional unit and weekly change |
| `BookTile` | Book progress tile |
| `BadgeArt` / `BadgeTile` | Earned: gold medallion. Unearned: dashed outline with progress. Book achievements show the book's symbol (`src/bookSymbols.js`): each one in a book adds a mark on the rim (Starter 1, First 10 2, First Chapter 3, then one per verse milestone) and the Finisher gets a laurel instead. Other achievements keep their icon |
| `Sheet` | Bottom sheet |
| `Confetti` | Short burst for milestones |
| `LampArt` | Empty-state illustration (Psalm 119:105) |

New icons in `Icon`:
- tab icons, with filled variants: `cards`, `bookOpen`, `ring`
- `flame` (filled variant too), `trophy`, `checkCircle`, `headphones`
- `seed`, `scroll`, `harp`, `share`

The tab bar blurs what's behind it. The active tab shows a filled icon on a soft navy pill with a semibold label.

## Game rules (`src/achievements.js`, `src/progress.js`)

The numbers come from `achievements-and-points.xlsx` in this folder. Change them there first, then in `achievements.js`, so the two match. Every point value ends in 0.

- **Points:** 10 per verse memorized, plus the points of every achievement earned. Hearing gives points only through the hearing achievements.
- **Achievements in every book:**
  - Starter (1 verse) 50, First 10 verses 100, First Chapter (any whole chapter, however long) 200
  - 50, 100, 250, 500 and 1,000 verses, where the book has that many: 10 points per verse (500 to 10,000)
  - Finisher (the whole book), by the book's length: 250, 1,000, 2,500, 5,000, 10,000, 15,000, 20,000 (Genesis) or 30,000 (Psalms). The length bands only set the points; they are never shown.
- **Verses memorized in all:** 1 (50), 10 (100), 50, 100, 250, 500 and 1,000 at 10 points per verse, then every 1,000 up to 30,000 at 10 points per verse, then Whole Bible Memorized (500,000).
- **Different verses heard:** 10, 50, 100, 250, 500, 1,000, 2,500, 5,000 and 10,000 at 1 point per verse, then Whole Bible Heard (50,000).
- **Levels** (`LEVELS`), by points. The path runs from wandering to following, from learning the Word to doing it, and every name ends in "-er". Listening to the whole Bible with no memorizing reaches Follower; each hearing milestone moves a listener up about one level, and memorizing climbs far faster.
  - Wanderer 0
  - Hearer 50
  - Listener 250
  - Learner 1,000
  - Studier 2,500
  - Meditator 5,000
  - Pursuer 15,000
  - Follower 50,000
- **When a verse counts as heard** (`src/player.js`, "Heard verses"): each verse of a section counts on its own, once the reading gets within 1 second of that verse's end (or halfway through a verse shorter than 2 seconds). Stopping early counts only the verses already reached. Because of that second of slack, and because stopping also checks how far the reading got, leaving right as the last verse finishes still counts it. A recording has no verse timings, so each verse's share is estimated from its length. Every reading counts again (Heard 4 times).
- **Practice day:** any day you heard or memorized a verse. Days are stored in `days` and also read from verse timestamps.
- **Streak:** if you haven't practiced yet today, yesterday's streak still counts. You only lose it once a full day passes. Streaks have no achievements for now.
- **Daily goal:** 3 different verses heard or memorized (`DAILY_GOAL`). The week starts Monday.
- **On the Progress tab:** the row shows what you're closest to next, then your biggest earned achievements. "See all" groups them into Memorizing, Listening and each book you've started, with everything earned and the next two to go for.
- **Celebrations:** each newly earned achievement gets its own sheet, worth the most first, marked "Achievement 1 of 3". Each sheet slides away before the next comes up. A new level comes last, on a full screen of its own: the level number on a large gold medallion, the level name, your points and the next level. Achievements and levels earned before this version count as seen (stored under `achievements` and `level`), so nothing old is celebrated.

## Typing from memory (`src/typing.js`, `src/TypeScreen.js`)

The exam button on each verse row opens Speak and Type; Type starts this practice. There is no help: nothing ahead of the current word is shown, not its length, its punctuation or how many words are left. The only thing on screen is a small box, one letter wide, where the next word goes. Type the word's first letter and the box grows to the word's width and turns into the word.

- **Punctuation:** never typed. It's attached to the word before it ("heart," "word—"), or to the word after it when it opens something ("“The", "(now"). A verse number appears with the first word of its verse.
- **Mistakes:** a wrong letter flashes the box red and shakes the verse. After 2 wrong letters the word appears in red and counts as missed, and the person carries on.
- **Ignored:** capitals. Apostrophes and hyphens stay inside a word ("LORD’s", "burnt-offering"). Numbers fill in by themselves.
- **Keyboard:** the app draws its own A–Z keyboard so the phone's autocorrect and suggestions can't help. A computer keyboard also works.
- **Passing:** every word right on the first try (`PASS = 1`) marks the verse memorized, which earns its points and achievements; they're celebrated after the practice screen closes. Missing words never un-marks a memorized verse.

## Motion and haptics

- **Counting up:** points and stat numbers count up over 0.9s with an ease-out curve.
- **Rings and bars:** they fill from zero on the same curve, starting 120ms after the screen appears.
- **Week strip:** the circles spring in one after another, 55ms apart.
- **Hero shimmer:** one soft diagonal sheen crosses the card 0.5s after load. It is the screen's single attention moment, and it doesn't repeat.
- **Milestone sheet:** the sheet slides up over 340ms. Once it lands, gold, sage and ember paper bursts from the badge and falls for about 2.3s.
- **Screen changes:** they keep the existing 140ms fade out and 280ms fade in.
- **Haptics:**
  - a light selection tick on tab changes, buttons and book tiles
  - a success notification when a badge is earned
  - none on web
- **Reduce Motion:** counts and fills jump to their final values, with no shimmer, no confetti and no spring. The sheet appears without sliding.

## Accessibility

- Rings and bars are announced as progress bars with plain labels, for example "Daily goal, 1 of 3 verses".
- Each day in the week strip announces its day and state, for example "Wednesday, today: practiced".
- State never relies on color alone:
  - practiced days have a flame
  - today has a ring and a bold letter
  - achievement tiles show their points, and earned ones say "Earned"
  - unearned ones show "7 / 10"
- Text uses system font scaling (Dynamic Type), and cards grow with their content.

## The ESV key server (`app/api/passage+api.js`)

API keys never go in the app. The app asks its own small server for a passage in a translation (`/api/passage?tr=ESV&q=Psalm 119:11`), and the server adds that translation's key and fetches the text. Only plain references are accepted and each source's options are fixed in the server, so the keys can't be used for anything else. With `&headings=1` the passage comes back laid out in blocks with its headings, for the Add a verse page. To add a translation, add an entry to `SOURCES` in the server and to `src/translations.js`, and give its key its own variable. The app keeps the text it gets, so the server is only used when someone adds verses; listening uses ESV's recordings directly. The phone's own computer voice is never used: if a recording can't be played, reading stops and the app says "Audio is unavailable at this time". (`expo-speech` is no longer used. It stays in `package.json` only because removing it changes the native build, which would stop updates reaching build 4; remove it with the next native build.)

The project uses Expo Router only so it can have this server: `index.js` loads `expo-router/entry`, `app/index.js` is the whole app (`App.js`), and `app.json` has `web.output: "server"`.

- **On your Mac:** put the key in `mobile/.env.local` as `ESV_API_KEY=...` (copy `.env.example`; git ignores `.env.local`). Restart `npx expo start`. Expo Go on your phone uses the server running on your Mac.
- **For everyone else (EAS Hosting):**
  1. Sign in once: `npx eas-cli@latest login`, then `npx eas-cli@latest init` to link the project.
  2. On expo.dev, open the project's environment variables and add `ESV_API_KEY` for **production** with visibility **Sensitive**. (Expo Hosting can't use "Secret" variables.)
  3. Deploy: `npx expo export --platform web`, then `npx eas-cli@latest deploy --prod --environment production`. The server is at `https://stored-up.expo.app` (project `@tjcbusiness/stored-up` on expo.dev; its logs are under Hosting → the deployment → Logs).
  4. That address is the expo-router plugin's `origin` in `app.json`, so installed apps know where the server is.
  - EAS Hosting lets each visit to the server make only so many requests to other services, and every database statement is one. So the server sends anything that would loop (setting up the tables, syncing many collections, a people search) as one batch (`many()` in `server/social.js`), and `npm run test:server` checks the counts.
  5. To change the key later, change the variable on expo.dev and deploy again. No app update is needed.

## Shipping changes

- **The app (App Store and TestFlight builds).** Run `npx eas-cli@latest build --platform ios --profile production --auto-submit`. EAS keeps the Apple credentials and raises the build number itself. Builds join the `production` channel.
- **JavaScript-only changes (EAS Update).** Run `npx eas-cli@latest update --channel production --environment production --message "…"`. Installed builds download the change in the background when they open, and use it from the next launch.
- **Which builds get an update.** `runtimeVersion` uses the `fingerprint` policy, a hash of the native side (packages, plugins, app.json). An update only reaches builds with the same fingerprint, so one that needs a new native package can't land on an older build and crash it. When a change alters the fingerprint (a new `npx expo install`, or a plugin or most of app.json), make a new build instead. The version stays 1.0.0 through TestFlight, and only changes for an App Store release.
- **The server.** Deploy it separately (see the ESV key server section above). It reaches every installed app at once.

**Psalm titles.** The server drops psalm titles ("A Psalm of David.") and Psalm 119's section letters ("Aleph"), which the ESV returns as paragraphs without verse numbers. "Selah" stays, because it's part of the verse. Psalms added before this change keep their titles until they're removed and added again.

## Accounts and profiles (`src/account.js`, `src/ProfileScreen.js`, `server/social.js`)

Accounts are optional. Without one, everything lives on the phone. With one, the account is the main record of your collections, progress, practice days and reading settings, and the phone keeps a working copy so the app still works offline.

- **Signing in:** the account screen at launch (see "Account first"), or the sign-in page the Profile tab opens. You continue with Apple or Google, then a new account fills in a @username (3 to 20 lowercase letters, numbers or _) and first, middle and last name (30 characters each). Usernames are unique: the database refuses a duplicate even when two people grab the same one at once ("That username is taken."). Older accounts get First and Last filled in from their old name. The session lasts 180 days and its token is kept in the phone's secure storage, and the server stores only a hash of it.
- **Apple and Google (`server/social.js`, `src/account.js`):** the phone gets an ID token from Apple or Google and sends it to `POST auth/apple` or `auth/google`. The server checks its signature against their published keys (`appleid.apple.com/auth/keys`, `googleapis.com/oauth2/v3/certs`), that it was issued by them for this app (Apple: the bundle ID; Google: the Web client ID), and that it hasn't expired. Each Apple or Google ID belongs to one account. A first sign-in whose confirmed email matches an account joins it, so the same person on Apple and Google is one account; Apple's "Hide My Email" addresses won't match. Apple gives the person's name only the first time, which fills in First and Last for them to check. There is no email sign-in: the email is only kept for joining accounts and is never shown.
- **Google's setup (once):** in Google Cloud Console, make a project, set up the OAuth consent screen, and create three OAuth client IDs: Web application, iOS (bundle ID `com.timcaseria.bible-verse-memory-app`) and Android (package `com.timcaseria.bible_verse_memory_app` with the signing certificate's SHA-1 from `npx eas-cli credentials`). Put the Web and iOS IDs in `.env.local` and the EAS environment as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, and the Web ID on the server as `GOOGLE_CLIENT_IDS`. Client IDs aren't secret. `app.config.js` adds Google to the build only when the iOS ID is set; until then the Google button doesn't show. Google doesn't work in Expo Go, only in the app's own build.
- **Apple's setup:** `ios.usesAppleSignIn` in `app.json` turns it on; EAS Build adds the capability to the App ID. It needs the paid Apple Developer Program. Apple sign-in works in Expo Go too, as Expo Go, which the server accepts only while developing.
- **The demo sign-in (App Review):** Apple's reviewers ask for a username and password, so the sign-in screen has a small Demo sign-in link. `POST auth/demo` checks them against `DEMO_USERNAME` and `DEMO_PASSWORD` on the server (Sensitive variables on expo.dev; at least 12 characters, or it stays off) and opens one sample account, never anyone else's. It's filled with collections and progress whenever it has no collections, and it doesn't come up when people search. Changing either variable takes effect at the next deploy.
- **Testing on the Simulator:** with `DEV_SIGNIN=1` on the server on your Mac, development builds show a small Test sign-in link under the buttons: type any name and you're signed in to a test account by that name (a name that's an email joins the account with that email). The server refuses it otherwise, and always in production.
- **Friends:** search people by name or username, send a request, and the other person accepts or declines it from the request card on their Profile tab. Either can remove the friendship. Tapping someone opens their profile: name, @username, the friend button and their public collections.
- **Public collections:** when signed in, a collection's edit dialog (the pencil) has a Public switch. Public collections are shown on your profile and under Community for your friends; a trusted member's are also Featured for everyone. Only the title and the references are shared, never the ESV text: whoever adds one fetches the text themselves. Making a collection private takes it off your profile and Community, but it stays in your account.
- **Copies stay with their author:** adding a Featured or Community collection saves a copy in My Verses that keeps who made it (their photo and name on its card and page, which opens their profile; Stored Up for the ready-made ones). A copy can be practiced but not renamed, changed or made public, and the server keeps copies private whatever a phone sends. Its page has Remove this collection instead of the pencil and Add a verse; your own collections keep Delete this collection in their edit dialog. When the original is still shared, a copy shows the author's current name and photo; if it's gone, the copy keeps the author it was saved with.
- **Photo and banner:** the photo is picked from the library, cropped square and shrunk to a 256-pixel JPEG (about 30 KB) before it's sent; the server keeps it with the account and anyone signed in can fetch it. Banners are five drawn styles (Dawn, Sea, Olive, Dusk, Night), stored by name; each has a softer dark-mode version.
- **Sync (`src/sync.js`, `POST sync`):** about 1.5 seconds after a change, and whenever the app comes back to the front, the phone sends what changed since its last sync and gets back what other phones changed. Changes made offline wait in a queue on the phone and go with the next sync.
  - Listens are added up across phones. A verse's memorized date keeps the earliest one, and the last-practiced date keeps the latest. Practice days are combined. Collections and settings take the most recent edit, and deleted collections leave a marker so the other phones delete them too.
  - The server stores references only (book, chapter, verses, translation). Each phone fetches the Bible text itself and keeps it.
  - The first time a phone signs in, its existing collections and progress go into the account. Empty collections, and copies of collections the account already has, are left out. Signing in to a different account on the same phone replaces the phone's copy with that account's.
  - Verses saved before references were stored as book and chapter can't be synced and stay on the phone only.
- **Signing out** first sends anything not yet synced, then clears the phone back to an empty First verses collection. Everything is in the account, so signing in again, on this phone or another, brings it all back. If the phone can't reach Stored Up and something hasn't been sent, it says so and stays signed in, so nothing is lost.
- **Progress on profiles:** the server works out points, memorized and heard counts (all time and this week) and achievements from the synced progress. Older apps that don't sync yet still send their own numbers (`PUT me/stats`), and those are shown until that person's app syncs.
- **Trusted members:** people you choose whose public collections are Featured. Run `npm run trust -- username` in `mobile` to trust someone, `npm run trust -- username off` to stop, and `npm run trust` to list them. It uses `DATABASE_URL` from `.env.local`, so it changes whichever database that points at. There's no button for this in the app.
- **Deleting the account** (in Edit profile, tapped twice) removes the account, its friendships, collections and progress from the server, and clears the phone back to an empty First verses collection, the same as signing out. Nothing of it is left to move into the next account made on that phone.

The server is one route, `app/api/social/[...path]+api.js`, which hands each request to `server/social.js` with a Postgres connection (Neon). It creates its tables on first use. `npm run test:server` checks the whole API against an in-memory Postgres.

- **On your Mac:** create a free project on neon.tech, copy its connection string and put it in `mobile/.env.local` as `DATABASE_URL=...`.
  - To try it without Neon, run `npm run devdb` in one terminal and `DATABASE_URL=memory DEV_SIGNIN=1 npx expo start` in another. That uses a throwaway database that's emptied when it stops, with the test sign-in on.
- **For everyone else (EAS Hosting):** add `DATABASE_URL` as a Sensitive production variable and `GOOGLE_CLIENT_IDS` as a plain one, then deploy as above.

## Seeing the states (web preview, development only)

Open the web preview with one of these, then tap Profile. Nothing is saved while a demo is showing.

- `http://localhost:8081/#demo=populated` (add `&theme=dark` or `&theme=light`)
- `http://localhost:8081/#demo=empty`
- `http://localhost:8081/#demo=celebrate` (First Verse, then Psalms Starter, then the Level 2 screen)

## No how-to text

Screens carry no subheadings or lines explaining what a button does or how to use the app, except the introduction, which is where the app is explained (including its lines on the typing and Add a verse screens). Errors and short feedback ("Not quite. One more try.") stay.
