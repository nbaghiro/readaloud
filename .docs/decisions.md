# Decisions

A dated log of product and design decisions. Newest first.

## 15 November 2026: the original Folders tab stays

Naib took the starter folders and the card catalogue drawer back out (reverting 2d6d036 and
142d4e8). The Folders tab is back to "New folder", Recently added and the one-line hint in an
empty folder, and the queued variations on them are cancelled.

## 15 November 2026: onboarding plays a real page, then picks a first paper

**Decision.** Naib chose direction A, "Hear a page, then pick a paper", from
`.scratchpad/onboarding.html`, which is committed as the source of this decision. Onboarding is
three steps that end with a paper playing, instead of four questions that end on an empty library.

**What changed.**

- **Hear a page** replaces Welcome, the voice step and the skipping step. It plays the introduction
  of _Attention Is All You Need_ (1706.03762) through the reader's own page and the narration
  engine, with the sentence and word marked and a "heard" line under the page. The six voices,
  four speeds (1× to 2×, all on the free plan) and a Skip citations switch work while it plays.
  The section is bundled in the app, so it plays with no network, and a test checks it against
  `apps/api/papers`. Playback runs it as a sample session that saves no progress.
- **Your fields** replaces the material-type chips. Ten arXiv fields with their category codes are
  stored as a new synced `fields` setting. Discover's "For you" follows them while the library has
  fewer than three arXiv papers, and the chip row lists their categories first.
- **Your first paper** offers the sample's paper and three more from the chosen fields, from a
  list in core (`first-papers.ts`) of 27 papers whose ids, titles, bylines and years were checked
  against arXiv's API, or an arXiv link or id. It's added with the existing arXiv add.
- **The plan** comes after the pick, says the paper was added to the library and that it's the
  first of the three free papers, and either button opens the reader playing it.
- `skipsForTopics` is gone.

**Choices made without a product decision.**

- **Existing accounts.** Stored settings with `topics` lose it when they're read (`withDefaults`),
  and `fields` starts empty, so Discover behaves as before for them. Topics only ever set skip
  defaults, and those are already stored in each account's skips, so nobody's skipping changes.
  The seeded accounts get fields that match their libraries.
- **Adding before the plan.** "Start listening" waits for the paper to be fetched and stored, so
  the plan's "added to your library" is true when it shows. If the add fails, the step says why
  and stays. The sample's own paper opens at its introduction, the page that was heard.
- **Voices with the plan.** Priya, Kofi, Ada and Lin play in onboarding with a mark and the line
  "Priya, Kofi, Ada and Lin come with the plan." Closing the plan without starting a trial moves
  any of them back to Theo.
- **Skip** goes to the plan without saving, as before. "Not now" on the last step saves the voice,
  speed, citation switch and fields, and opens the plan without a paper.
- **Replay** from Settings shows the page and the fields, and saves on "Done". It doesn't offer a
  first paper or the plan, since the account already has both.
- **Paper rows** show the byline and year instead of the drawn listening time, which the app only
  knows for papers already parsed.
- **The whole introduction** is bundled rather than the four sentences drawn, so playback carries on
  past them. The page drops the running head's folio.

**Open before release.** 1706.03762 is under arXiv's non-exclusive distribution licence, which
doesn't allow redistributing the text. Shipping its introduction in the app needs permission, or a
sample from a paper under CC BY.

## 15 November 2026: suggestions removed

**Decision.** Naib removed the library suggestions, because the Discover tab already covers
finding papers to add. Home is back to Continue on its own, as it was before the 15 November
suggestions entry below.

**What changed.**

- Home has no Suggestions section, and the Suggestions screen is gone. The empty Continue line
  reads "Papers you add will appear here." again.
- Sections on Home no longer collapse; that came with suggestions and went with them.
- The `SuggestionService` and its ranking left core, and the API's routes and curated list went
  too. A new migration, `0002_drop_suggestion_signals`, drops the `suggestion_signals` table;
  `0001` stays as it was, since databases have already applied it. The seed no longer writes
  suggestion signals, and sync no longer asks for suggestions again after settings reach the
  server.
- Discover keeps the in-place arXiv add in `arxiv-add.ts`. It was moved out of Discover so
  suggestions could share it, and Discover still uses it.

## 15 November 2026: suggestions on Home, and collapsible sections

**Decision.** Home has a Suggestions section under Continue that always shows, including on an
empty library, and both sections collapse from their heads. Suggestions come from a
`SuggestionService` in core, served by the API, so a recommendation engine can replace the first
version without touching the app.

**What changed.**

- Continue still lists four papers: the one playing, then others part-way through by when they
  were last opened, then papers not started, newest first. "All papers" opens Folders.
- Suggestions shows three papers, or five while the library is empty, each with its title, its
  authors and year, a cross to dismiss it and a plus to add it. "All suggestions" opens a new
  Suggestions screen with up to 20, each with the reason it was picked, and a link to Discover.
- The empty Continue line now reads "Papers you add will appear here. You could start with one of
  the suggestions below."
- The API ranks 71 well-known arXiv papers, checked against arXiv's API, with `rankSuggestions` in
  core. How it scores, which signals it uses and stores, and what a real engine would add are in
  `backend-contracts.md`, section 8.

**Choices made without a product decision, the plainest honest one each time.**

- **Onboarding topics are weak signals.** "What will you listen to?" asks for kinds of material
  (research papers, textbooks, articles, newsletters, specs, books), not fields. They're used only
  to lift overviews and technical reports, and an empty library gets a spread of one well-known
  paper per field. Asking for fields in onboarding would help more, but the design is final, so it's
  listed as a next step rather than added.
- **Collapsed sections stay on the phone**, per account, like the open folders: they're a view
  preference, and syncing them would mean changing the settings record for little gain.
- **Dismissing has no undo.** The toast says "It won't be suggested again." The server keeps the
  dismissal, so a future screen can bring dismissed papers back if people ask for it.
- **The link is "All suggestions"**, not the design's usual "More", because "More" already sits in
  the line under Add a paper.
- **"Added" is recorded once the paper is in the library**, not on the tap, so a fetch that fails
  doesn't hide the suggestion.
- **No recent papers yet.** Discover reads new arXiv papers on the phone; suggesting them from the
  server needs server-side fetching, which comes with server-side ingest.
- **Impressions are counted per list served**, which is cheap but overcounts rows that weren't on
  screen. Per-row impressions from the app are a next step.

**Why.** New readers landed on an empty Home with one line of text. Suggestions give them something
to add straight away, and the stored history gives a later engine something to learn from.

## 15 November 2026: test accounts are regular accounts on a real API

**Decision.** The fakes in the app are replaced by an API, and the demo accounts become test
accounts: regular accounts that a seed script creates on that API, which you sign in to through
the sign-in screen with an email and a code. The app has nothing specific to them.

**What changed.**

- `apps/api` follows LingerCam's API: Hono on Node, Drizzle migrations on Postgres, S3-compatible
  storage, email code sign-in with sessions and the same error JSON. It serves account, library
  sync, document bodies with their covers and figures, the plan's entitlement mirror (with
  RevenueCat's webhook) and email-in. Postgres and RustFS run in Docker on 8151 and 8152, the API
  on 8150; `pnpm api` starts all three.
- Papers are still fetched and parsed on the phone, because moving that wasn't needed here. The
  phone hands the parsed document to `POST /v1/documents`, which checks the plan, stores it and
  adds the library item, so papers reach the library through sync as they will from server-side
  ingest.
- The test accounts use plain `example.org` addresses (`amara.okafor@`, `daniel.brandt@`,
  `mei.sato@`, `leo.martin@`). Their plans are ordinary entitlement rows. They sign in with a fixed
  code because the API's `REVIEW_EMAILS` lists them, LingerCam's App Review login generalised to a
  list; that's server configuration, and production uses it for App Review. Other emails get a
  real code, written to the API's log locally.
- `pnpm seed` creates the accounts with their papers, folders, progress, notes, settings and plans,
  with times relative to now. It's idempotent: ids come from the email, and anything else in the
  account is deleted with a tombstone. The papers and their build moved from the app into
  `apps/api/papers` and `apps/api/tools`.
- Removed from the app: the fakes and `fake-server.db`, the bundled fixtures, the "Demo accounts"
  sheet and the dashed line on sign-in, the "the code is 000000" note, account switching, plan
  switching and "Reset to fixtures" in the developer tools, and the `readaloud://dev/` links.
- Kept in development builds, since none is about accounts or data: "Simulate offline" and "Slow
  network", "Clear narration cache", the narration and merge checks, the voice slot list, and
  three sample pages for scanning on a simulator without a camera.
- The Maestro flows and the gallery capture sign in through the sign-in screen, and `pnpm seed`
  resets the accounts before each flow in place of the dev links. Plan states are tried by signing
  in to the account that has each one.

**Why.** Test data should travel the same path as anyone's data, so what the flows and the gallery
show is what a real account sees, and so nothing development-only has to be kept out of the app.

**Not done here.** Server-side ingest, the email provider, hosting and storage in production,
RevenueCat's setup, and keeping the session token in the Keychain. `backend-contracts.md` lists
what's left for each service.

## 15 November 2026: sign-in is set as a title page

**Decision.** Naib chose direction A, "Title page", from `.scratchpad/sign-in.html`, and it's
built in `src/sign-in.tsx`. On launch the splash's mark rises from where the splash leaves it into
a masthead over a double rule. Under it, three numbered lines say what the app does, and the form
sits at the foot with "We'll email you a 6 digit code. There's no password." and the Terms and
Privacy line. The code step draws six boxes over one hidden one-time-code field, so iOS can offer
the code from Mail or Messages and pasting still works. The sixth digit signs in, so that step has
no button. Errors stay ink with the ink-blue rule, and after a wrong code every box is ruled in
ink.

**How it's built.**

- `src/journal-mark.tsx` draws the mark for both the splash and sign-in.
- The splash and sign-in share a small hand-off in `src/splash.tsx`. Sign-in claims the mark
  while the splash still shows, sets its own mark over the splash's at the same size and place,
  and the splash then goes in one frame instead of fading. The mark moves to its slot in 560 ms
  with the app's curve while the masthead, the three lines and the form fade up. If sign-in
  doesn't take the mark within 1.2 s, the splash fades as before.
- With Reduce Motion on, the splash fades over a sign-in screen that's already in place. After
  signing out there's no splash, so the screen simply appears.
- The three lines step aside when the email keyboard is open or the screen is shorter than 740
  points, so the field is never under the keyboard.
- In development builds a dashed line under the form, "Development build · Demo accounts", opens
  the demo accounts in a sheet (`/sheet/demo-accounts`). The route is guarded by `__DEV__` and the
  release bundle check looks for its strings.

**Copy** comes from the page's copy table. The page is committed beside the Journal design so the
decision keeps its source.

## 15 November 2026: fixes from the gallery captures

The screen gallery showed a set of problems, fixed at the source. Four needed a choice the plan
didn't settle.

**Algorithms are set like the paper.** The parser now keeps each algorithm line as spans with its
keywords in bold and its maths as TeX, and works out how deep each line is nested from the
keywords that open and close blocks ("for ... do" to "end for", "repeat" to "until"). The reader
sets the lines in EB Garamond with the maths drawn, indents nested lines and wraps long ones.
Monospace stays for code listings, which keep their own spacing and scroll sideways. The new
`layout` field on the algorithm block is optional, so documents saved before it still open and
show their plain lines. If an algorithm's openers and closers don't pair up, every line stays at
the margin rather than being indented wrongly.

**Wide equations fit, or scroll with a cue.** An equation up to a quarter wider than the column is
set smaller to fit. A wider one keeps its size, because shrinking it further makes the scripts
hard to read, and scrolls sideways with the page colour fading in over the edge that hides more.

**Figures set side by side keep their own captions.** Some papers put two figures in one float,
each with its own caption ("Figure 1", "Figure 2"). The parser used to make one figure with no
label or caption from it, which drew a lone "|". Each panel is now its own figure. The first takes
the float's block id and the others add a letter (`S2.B3`, `S2.B3b`), so every block after them
keeps its id and saved progress, notes and narration stay valid without raising
`DOCUMENT_MODEL_VERSION`.

**Example prices are said plainly.** The paywall's "PLACEHOLDER" badge is gone. While prices
come from the stub, the line under the plans adds: "These prices are examples for now. App Store
purchases aren't connected in this version, so you won't be charged." With RevenueCat prices the
line doesn't show.

**Smaller changes.**

- The reader's top bar shortens more than three authors to the first author and "et al.", so the
  byline and year are never cut off mid-name. Lists and the player keep the longer byline.
- The progress rule on the processing screen is worked out from the same steps that are ticked,
  and moves on the native driver, so it keeps up while the paper is being parsed.
- Scan pages uses a light status bar over the camera.
- The link field's placeholder is "arXiv link or ID", which is what the import reads.
- "id" reads "ID" in the two arXiv error messages.
- The code field already asked iOS for a one-time code. The "AutoFill" bubble in the captures came
  from the capture flow tapping the field after it had focused itself, which opens the edit menu.
  The flows no longer tap it, and the new code boxes (in the entry above) keep the same field.
- The release bundle check also looks for the demo account names, addresses and the development
  code note.

## 14 November 2026: the app ships the open journal icon and an opening splash

**Decision.** The app icon is the open journal from the logo page: white pages on an ink blue
tile, with one line lit in the wash and ink blue. The dark icon keeps the same pages on `#111317`,
and the tinted icon is a grey version for iOS to tint. Android gets an adaptive icon (the same
pages on ink blue) and a monochrome layer. The launch splash shows the mark on the page colour,
light or dark, with its pages a few degrees short of flat. When the JavaScript starts,
`src/splash.tsx` takes over on the same frame, opens the pages, draws the lines in reading order,
lights the one line and fades as the first screen appears.

**Why.** The old icon was the sound-wave lines from before the logo was chosen. The splash plays
the app's idea, a sentence being read, once and quietly. The fade starts once the drawing is
done (0.66 s after JavaScript starts) and the first screen is ready, and lasts 0.26 s. A quick
launch sees it for about 0.9 s; a slower one keeps the finished mark until loading is done. The
overlay never takes touches. With Reduce Motion on, the lines fade in
and the mark fades out, with no movement.

**Watch.** The dark icon's lit line stays ink blue on the pale wash, as on the logo page. iOS 26
also has a clear (glass) icon style, which the system makes from these images; check it on a
device. Android isn't built yet, so its icons are configured but not seen.

## 14 November 2026: the first build is finished

**Decision.** The first build is done on `build/v1` and ready to try in the simulator: the whole
Journal design, signed in to four demo accounts holding fifteen real arXiv papers, narrated on the
phone with the system voices. `.docs/demo-accounts.md` says how to run it and what to try, and
`.docs/backend-contracts.md` is the starting point for the backend.

**What builders decided along the way.**

- arXiv's HTML is parsed into the core document model by `packages/arxiv`, which runs both in the
  demo build and on the phone, so any arXiv paper can be added live without a server. Other
  sources end in an honest "not in this version yet".
- Each section is rendered with `AVSpeechSynthesizer` into AAC audio plus word timings, in parts
  of up to 60 sentences so the first audio is ready quickly. Word markers arrive through the
  synthesizer's delegate rather than the write callback, and the module relies on that.
- Playback uses `AVAudioEngine` with a time-pitch unit for 0.5x to 4x, and skips captions,
  footnotes and references by leaving their time out of the schedule, so only the citations
  switch, which changes the words, needs a new render.
- Time estimates use each voice's measured speaking rate once it has rendered, and 165 words a
  minute until then.
- The reading page hyphenates the shown text with soft hyphens (never the spoken text), since iOS
  doesn't hyphenate justified React Native text.
- Maths is read with core's `texToSpeech`, which never reads raw TeX; anything it can't read
  becomes "an equation".
- The fakes live in their own SQLite database, apart from the app's, so the app only sees what a
  server would send. Sync is last-writer-wins by record, and the server owns every library item
  field except folder and favourite.
- Demo fixtures, the demo picker and the developer tools sit behind `__DEV__` and are checked out
  of the release bundle on every `pnpm check`.

**Consequences.** Still open: which voices ship, a run on an iPhone for the lock screen and
interruptions, the name and its domain, and the smaller items listed at the end of `plan-v1.md`.

## 14 November 2026: legal links and the email-in domain

**Decision.** Nothing in the app points at readaloud.app, which belongs to another company's
text-to-speech extension. Terms opens Apple's standard licence agreement, Privacy opens
GalleoApp, Inc.'s policy on galleo.app, and forwarding addresses use `inbox.example.com`. All three
are labelled placeholders in `apps/app/src/brand.ts`. Settings links to Privacy and Terms as well
as the paywall.

**Consequences.** The app needs its own privacy policy and domain before release.

## 14 November 2026: the website

**Decision.** The website is the "fan" design from the marketing explorations (`p-fan.html`): a
centred introduction over five phones, then the features in words beside or under their screens.
It's built as `apps/site`, an Astro site in LingerCam's layout, and described in `.docs/site.md`.

- **Background:** the "Margin notes" art only, drawn at build time, with no switcher.
- **Light only:** a white page in the app's light tokens, with no theme switch and no dark CSS.
  Every phone shows a light screenshot, and the lock screen shot has a Journal paper wallpaper.
- **Wider sections:** the reader, the player, "what is read" and the questions sit text beside
  phone or table across the fan's width, so no section is a thin column at desktop width.
- **iOS and Android:** the app is coming to both, so the site says iPhone and Android and shows
  the App Store and Google Play badges side by side. Screenshots stay iPhone.
- **Our own `/get/` page:** every badge goes there until its store link is set. Until launch it
  takes email addresses for a list, posted to an endpoint set by `PUBLIC_WAITLIST_URL`; once a
  store link is set, phones on that platform go straight to their store.
- **Plain copy:** no draft or placeholder wording. Prices are the paywall's ($59.99 a year,
  $9.99 a month, seven days free, three papers without a plan), stated plainly.

**Why.** Naib chose the fan with text, the Margin notes art and the light, white page from the
explorations, and asked for both platforms. A page of our own behind the badges means the links
work before launch and nothing on the site has to change when the listings go live.

## 13 November 2026: how the first build is put together

**Decision.** The first build runs entirely on the phone, signed in to demo accounts built from
public arXiv papers. Every server concern is an interface in `packages/core` with a fake in the
app, chosen in `apps/app/src/backend.ts`. Narration uses the system voices through a local module.
The contracts are in `.docs/plan-v1.md`.

**Why.** It lets the reading and voice experience be tried and refined before any backend exists,
and an HTTP implementation can replace each fake later without touching a screen.

**Smaller choices made with it.**

- Sheets are native form sheets with the design's corner radius and grabber, so they behave like
  every other iOS sheet.
- The theme follows the system, with Light and Dark in Settings as an override.
- The design's Ghanaian English voice slot moves to South African English, since iOS has no
  Ghanaian English voice. Which voices ship is still open.
- A few lines of design copy change where they described things this build can't do yet (the
  forwarding address, the trial reminder email, PDF and scan reading); the plan lists each one.

## 13 November 2026: a deeper blue for solid controls in dark

**Decision.** Dark theme gets a `fill` token, `#3a62a8`, for solid controls (play buttons, the
add button, primary buttons, selected chips, toggles) with a white glyph. The pale `#9fb8e3`
stays for text, links and thin marks such as the scrubber and progress.

**Why.** The pale blue as a large solid shape glowed on the dark page. The deeper blue sits
quieter. White on it is 6.0:1, and it's 3.1:1 against the page, enough for a control.

## 13 November 2026: Journal is the design

**Decision.** Journal is the design system: EB Garamond with small capitals, a masthead and
rules, a justified reading page with a running head, and a deep ink blue accent (`#1f3d6b`
light, `#9fb8e3` dark).

**Context.** The comparison covered four styles, each with a full clickable demo:

- Editor calm
- Reading room
- Journal, plus a green variant of it
- Press

All four shared the same behaviour and differed in type, reader layout, current-sentence
marker, library and player.

**Why Journal.**

- It looks like the papers the audience reads and cites.
- Rules and small capitals give structure without boxes.
- The ink blue is calm in both themes and stays clear of Listening's colours and of our other
  apps.

**Not chosen.**

- Editor calm: precise but austere.
- Reading room: comfortable but generic.
- Journal, green: green sits close to Reading room.
- Press: its margin column costs too much width on a phone.

**Consequences.**

- `.scratchpad/index.html` is now a single Journal-only page.
- The comparison and the earlier demo are in `.scratchpad/archive/`.
- `.docs/design-system.md` describes Journal.
- Press's sidenotes stay a candidate for a tablet layout.
