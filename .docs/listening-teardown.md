# Listening (listening.com) teardown

Read on 13 November 2026. This covers the marketing site, its app demo section, the iOS app's
App Store listing and reviews, and a quick look at four competitors. Browser automation wasn't
available, so the app itself wasn't run: screens are described from the site's demo images and
the store screenshots, and anything I couldn't see is marked as not observed.

Downloads are kept in `.ref/` as untrusted reference data:

- `.ref/site/index.html`, `pricing.html`, `pricing-www.html`, `features.html`,
  `academic-paper-reader.html`, `apps.html`: server-rendered pages.
- `.ref/site/*.css`: three stylesheets from the home page.
- `.ref/site/img/slider-*.jpg`, `save-time-chapters-*.jpg`: the phone mockup frames from the
  "How the app works" section.
- `.ref/site/js/funnels-*.js`, `grid-background-*.js`: two small bundles, read for the
  onboarding order and the background motif.
- `.ref/store/lookup.json`, `search.json`, `reviews_*.json`, `shots/iphone_0..8.jpg`,
  `shots/icon.jpg`: iTunes API data, the nine iPhone screenshots and the icon.

Each claim cites its source. Text marked **Judgement** is my opinion; everything else is
observed.

## 1. The product in one paragraph

Listening turns documents into audio with natural-sounding voices, aimed at students and
researchers. You add a PDF, a web page, an email, pasted text or photographed pages; it
extracts the text, groups academic papers into sections, skips citations, footnotes and
references, and plays it back with a read-along view and one-tap notes. It runs on iOS,
Android, web, a desktop app and a Chrome extension (`.ref/site/pricing.html`, "Listen on the
go on any device you own").

- App Store: "Listening: Text to Speech", seller The Listening App Inc., id 1635430768,
  Productivity and Education, 4.46 from 1,479 ratings, version 6.0.5 released 28 Oct 2026,
  first released 23 Sep 2022, iOS 16.4+, 134 MB (`.ref/store/lookup.json`).
- Google Play: package `io.listening.main`, 4.2 from about 7.4K reviews, 100K+ downloads
  (https://play.google.com/store/apps/details?id=io.listening.main, read by a research
  subagent on 13 Nov 2026; not saved locally).
- The site claims "50,000+ students and researchers" (`.ref/site/index.html`); a store
  screenshot claims "1M+ users" (`.ref/store/shots/iphone_0.jpg`). The two figures don't
  agree and neither is verifiable.

## 2. Features and flows, screen by screen

### 2.1 Home

From the demo frame `.ref/site/img/slider-mobile-overview-BfzR1a76.jpg`:

- Top bar: the "l" logo mark left, an account icon right.
- **Source tiles.** Four large white tiles in a 2×2 grid, each with a pastel circular icon:
  Upload a document (green), Scan pages (orange), Use web page (blue), Forward an email (pink).
  Below them, a row of four smaller tiles: Paste Text, Google Drive (brand logo), Dropbox
  (brand logo), More.
- **Continue listening.** A list of rows, each with a square thumbnail showing a tinted
  waveform glyph, a truncated title, a duration with a clock icon (all "24:34" in the mock),
  a heart and a vertical "more" menu. The playing row shows "Playing" with a pause glyph in
  blue instead of a duration.
- **Mini player** above the tab bar: thumbnail, title, a subtitle line, a "reading view"
  toggle icon, play and next. A thin blue progress line sits along its bottom edge.
- **Tab bar:** Home, Discovery, a blue circular + button in the centre, My Files, Settings.

The real app's current home (store screenshot `.ref/store/shots/iphone_7.jpg`) is different
from the marketing mock: a "Listening" wordmark with search and settings icons, an "Add
Folders" button, a highlighted file card with a cover image, then a "Files" list with
document thumbnails, date and page count. **Judgement:** the marketing demo shows an older or
idealised layout; the shipping app has moved to a file-list home.

### 2.2 Adding a source

- **Sources supported:** PDF, Word, MOBI, EPUB, pasted text, website URL, Chrome extension
  and scanned physical pages (`.ref/site/index.html`, "Listen to anything, anywhere"). The
  features page adds emails (`.ref/site/features.html`). Pricing lists a Zotero integration
  (`.ref/site/pricing.html`). The latest release notes say cloud file pickers now open
  directly when adding content (`.ref/store/lookup.json`, `releaseNotes`).
- **Add sheet** in the store screenshot `.ref/store/shots/iphone_3.jpg`: four list rows with
  icon, title and subtitle: "Upload a PDF / Select a file from your phone", "Link to web page
  or PDF / Paste the URL of a website or pdf", "Scan pages / Take photos of physical pages to
  listen", "Forward an email / We'll turn emails and newsletter into audio".
- **Upload progress** (`.ref/site/img/slider-upload-Bl794ZUs.jpg`): a sheet titled "Uploads
  in progress" with "Most uploads are processed in 2 to 4 minutes", one row per file with a
  type badge (PDF, HTML), size, percentage and a spinner, a footer line "Your upload will be
  ready in a couple minutes" and a full-width "Convert to audio" button.
- **Forward an email:** the flow beyond the tile and row wasn't observed.

### 2.3 Scanning

`.ref/site/img/slider-scan-DcUkWUpf.jpg` shows a full-screen camera titled "Scan pages" with a
back arrow, white corner brackets framing the page, a Gallery button, a white shutter and a
"2 Pages" counter with a blue badge. The store screenshot `.ref/store/shots/iphone_4.jpg`
("Turn Physical Books Into Audio / Just take a photo") shows a hand holding a phone over a
printed book. Edge detection, auto-capture and per-page retake weren't observed.

### 2.4 Processing and choosing sections

- The site says you can "select which sections of a paper to listen to... only listen to the
  abstract? Or skip to the results first?" (`.ref/site/index.html` and
  `.ref/site/features.html`, "Jump to the part you want to listen to").
- `.ref/site/img/save-time-chapters-7_E7-ZLJ.jpg` shows a **Chapters** panel: "Section 1:
  Introduction / 00:00 / Continue in 12:03", then Methods, Experiment and Results each marked
  "Completed" with a green check, and "Section 5: Discussion / 1:03:10 / 5:37 remaining" with a
  skip-to icon. Sections show start time and status; there's no visible on/off switch per
  section in this image.
- **Skipping citations:** the home page animates a paragraph with inline citations, footnotes
  and references being removed (`.ref/site/index.html`, "Automatically skip citations,
  references, and footnotes"). Whether skipping is a per-document toggle or a global setting
  wasn't observed. One reviewer says "you can turn off citations so the text reads smoothly"
  (testimonial by Róisín Hennessy, `.ref/site/index.html`).
- There's no step where you choose sections before listening in any image I saw. **Judgement:**
  section choice happens from the chapters panel while listening, not at import.

### 2.5 Reading view with synced highlight

`.ref/site/img/slider-reading-B3BCVw9H.jpg` and the store screenshot
`.ref/store/shots/iphone_2.jpg`:

- Header: close (×), title and a subtitle (folder or source), a panel toggle (chapters), a
  PDF view toggle, and a more menu.
- Body set in a serif (looks like a Times-style face) on white. The sentence being read is
  coloured blue rather than highlighted with a background.
- Bottom controls: Speed, back 10 s, a large blue play/pause circle, forward 10 s, and Note.
  A thin blue progress line runs above them.
- The store screenshot shows an original-PDF view (a book cover image) with a text strip
  below, so you can switch between the extracted text and the page image.
- Read-along was added after launch: "when they added support for parallel reading along
  with the audio" (testimonial by Meloman F., `.ref/site/index.html`).
- Reading fonts offered: the CSS loads OpenDyslexic, Lexend and Atkinson Hyperlegible Next
  alongside Poppins, Inter and Plus Jakarta Sans (`.ref/site/app-B2JQAqTp.css`,
  `font-family` declarations). Where the picker lives in the app wasn't observed.

### 2.6 Player, voices and speed

- **Voices.** The home page offers Scarlett, Will, Amy and Dan to try (`.ref/site/index.html`).
  The features page says "Choose from our library of 20+ voices" (`.ref/site/features.html`).
  The store screenshot `.ref/store/shots/iphone_5.jpg` shows a "Voices / Select your
  preferred voice" sheet with photo avatars: Scarlett, Will, Emma, Monica, Harvey and Aaron,
  each tagged like "Female • Moderate • English", with a play button per row.
- **Speed.** The App Store description says 0.5× to 4× (`.ref/store/lookup.json`). The site
  says 10% increments and shows chips for 0.75, 1.0, 1.10, 1.15, 1.25, 1.5, 1.75, 1.85 and
  2.5 (`.ref/site/index.html`, "Listen at 3x speed"). The store screenshot
  `.ref/store/shots/iphone_6.jpg` shows a Speed card with a slider, −/+ and a chip grid up to
  4.0.
- **Notes.** "If you hear something interesting, just click the '+note' button... we'll
  record the last 2 sentences you heard" (`.ref/site/index.html`). The Notes sheet
  (`.ref/store/shots/iphone_7.jpg`) has "Add new" and "Export all notes", and per-note edit,
  share, download and delete.
- **Full-screen player:** a separate now-playing screen wasn't observed; the reading view
  doubles as the player.
- Podcast app feed: a testimonial says "Listening also hooks up directly into any podcasting
  app" (Brea T., `.ref/site/index.html`). Not otherwise documented on the pages read.

### 2.7 Folders and library

`.ref/site/img/slider-folder-BmmXqBF3.jpg`: "Folders" with "Create new folder", folder rows
(Academic Documents "Playing", Research "1 file", Study Resources "1 file"), "View 7 more
folders", then "All Files" with rows showing a waveform thumbnail, title, duration and a folder
tag chip. Search sits in the top bar. The tab is called My Files.

### 2.8 Discovery

The tab exists in the demo frames (`slider-mobile-overview`, `slider-folder`), but its content
wasn't observed in any image or page I could read. The site footer links to tools, use-case
pages and a blog, which suggests discovery may surface articles, but that's unconfirmed.

### 2.9 Settings

Not observed. The tab exists in the demo tab bar.

### 2.10 Onboarding and paywall

From the web funnel bundle `.ref/site/js/funnels-BDcXAwcl.js` (the `listening-web` app; the
native app may differ):

- Steps in order: `welcome`, `segment` (options `study`, `articles`, `work`, `else`), `demo`,
  `goals` (options `faster`, `hard`, `eyes`, `focus`), one `benefit-<goal>` page per chosen goal,
  `proof`, `bring-anything`, `daily-goal` (15, 30 or 60 minutes), `recap`, then `signup`,
  `paywall`, `done`.
- Two variants exist: `signup-first` (the default) and `paywall-first`.
- **Judgement:** this is a long, conversion-tuned quiz funnel, about twelve screens before the
  app.

Paywall and trial:

- Pricing page: Yearly "$4.92 USD / month, $59.00 billed yearly, after your trial", labelled
  "SAVE 62%"; Monthly "$12.99 USD / month". Both say "Start 3-day free trial" and "Cancel before
  your trial ends to avoid being charged" (`.ref/site/pricing.html`; same on
  `.ref/site/pricing-www.html`). A research subagent reported $39 a year from the www page;
  my own fetch of both pages shows $59, so I've used $59.
- Every plan has the same features; there's no free tier on the pricing page.
- Reviews mention earlier prices of "$10" a month (review "Kind of usable", 2024-05-17) and
  "$139 for a year's subscription" (review "Big price, Begrudgingly Worth it", 2024-04-11), in
  `.ref/store/reviews_helpful.json`. Prices have come down since.
- "There's absolutely no way to try it before you pay for a subscription" (review "Can't even
  test it without a subscription", 2023-11-14).

## 3. Their design system as it is

**Colour.**

- Brand blue `#0587fb` (39 uses in `app-B2JQAqTp.css`), a deep navy `#102087` for primary
  buttons (9 uses), and `#03314b` as a dark ink (`app-B2JQAqTp.css`, `index.html`).
- Accents: magenta `#ec0c92`, a cyan `#00ffe0`, and a blue-purple-pink gradient
  (`#3b82f6`, `#a855f7`, `#ec4899`) on animated borders (`.ref/site/new-design-C10dVwpw.css`,
  `.gradient-border`).
- The store screenshots use a saturated royal blue background throughout
  (`.ref/store/shots/`).

**Type.**

- Poppins is the main headline face (29 declarations). Inter and Plus Jakarta Sans are used
  for body and pricing (`.ref/site/app-B2JQAqTp.css`).
- The phone mockups use Poppins in the interface and a Times-like serif in the reader.

**Background motif.** A grid of 8 to 16 columns with faint lines. Every other line carries a
short gradient streak, pink `#ff69b4` to royal blue `#4169e1`, sliding along it over 5 s.
Under prefers-reduced-motion the animation is turned off
(`.ref/site/js/grid-background-BJwhGExr.js`).

**Shape.**

- Pills everywhere: `rounded-full` appears 219 times in `index.html`, against 61
  `rounded-2xl`.
- The audio sample chip is a pill that expands into a play control with a progress bar
  (`new-design-*.css`, `.audio-control-container`).
- In the app: white cards with soft shadows, pastel circular icon backgrounds, and a blue
  circular centre button.

**Icon.** A blue "l" made of a rounded vertical bar and a circle (`.ref/store/shots/icon.jpg`).
The wordmark is "Listening" set in a geometric sans.

**Store screenshots.** Bold white Poppins headlines on royal blue, tilted phones, pill labels
("Play as Audio", "Scan Complete") and a "1M+ users" laurel badge (`.ref/store/shots/`).

## 4. What's good (judgement)

- **The academic angle is real and specific.** Section grouping, skipping citations and
  footnotes, and pronouncing technical terms are what reviewers praise most. A sample:
  "designed specifically for academic papers (e.g., organizes into typical paper sections)"
  (Sean Gruber); "It reliably skips footnotes"; "good at translating niche terms into audio"
  (`.ref/site/index.html`). PhD students in the store reviews say the same
  (`reviews_helpful.json`, "Much better than speechify if you want to read journal articles").
- **One-tap notes that capture the last two sentences.** This is a smart fit for listening
  while walking or driving, and reviewers single it out against Speechify (same review).
- **The add-source home.** It puts every input on the first screen, so a new user knows what
  to do.
- **Price.** $59 a year is well under Speechify's $139 and NaturalReader's $79 to $159 (see
  section 6), and reviews cite price as a deciding factor ("Good App. Good Price.",
  2025-05-19).
- **Cross-platform reach:** iOS, Android, web, desktop and an extension, plus Zotero.

## 5. What's weak or generic (judgement, with the evidence behind it)

**Reliability is the biggest complaint by far.** Of the recent reviews in
`reviews_recent.json`, many from Dec 2025 to Nov 2026 report:

- a blank white or black screen after updates ("Blank Screen", "FIX THE UPDATE", "This app is
  a headache now!");
- uploads stuck at 90% ("Fake issue* off line", "Some bugs, No support");
- spinning without playing ("Pretty useless");
- logouts ("Log in issues");
- "Update broke app / Skips all over the page" (2026-11-03).

**Text extraction loses content silently.** "the first or last sentence of a page cut off on
just about every page... paragraphs get rearranged" ("Don't spend money on it", 2023-12-10).
Others report lines skipped at page breaks, sentences split mid-way, superscript citations
read aloud, ligatures broken ("interspeciWic"), and Roman numerals and years misread
(`reviews_helpful.json`). The app gives no way to see or fix what was dropped ("No help
function to fix missing chunks of paper", 2024-04-21).

**Controls and playback gaps:**

- No Bluetooth or headphone controls, and no "back one sentence" ("Kind of usable").
- Notes export in reverse order ("Reading and Note taking").
- No zoom or landscape for PDFs ("Great app", 2026-10-29).
- No document covers in the list, so files get mixed up ("I can't imagine life without it").

**Voices:**

- American voices drop their "r"s intermittently ("Great except accent").
- The voice heard isn't the one chosen ("Not as advertised").
- "only white voices??" (2026-02-28). The voice sheet in `iphone_5.jpg` shows six stock
  portraits.

**Billing and trust.** Hard-to-find cancellation and charges after cancelling ("Scam!",
"Recurring subscription charges despite cancellation", "Barely usable"), and premium features
locked despite an active plan ("A very disappointing experience for a paid product").

**Generic visual identity:**

- Royal blue, Poppins, pastel icon circles, white cards with soft shadows, pill buttons and a
  gradient streak background are the default look of 2023-era AI SaaS sites.
- The store screenshots follow the most common template: big white headline on blue, a
  tilted phone and a laurel badge.
- The marketing site and the shipping app don't match (2.1).
- A reviewer disliked a 2024 rebrand ("I liked it until the supposed logo and branding
  update").

**Reading view is plain.**

- The current sentence is marked only by text colour (blue on white), which is weaker for
  low-vision readers than a background wash.
- Nothing marks skipped citations in the text, so you can't tell what was left out.

## 6. Competitors (features and gaps only)

These figures were gathered by a research subagent from the iTunes API and the pricing pages
listed, on 13 Nov 2026. I haven't re-fetched them.

| App | iOS rating | Price | Relevant features | Common complaints |
|---|---|---|---|---|
| Speechify (id 1209815023) | 4.66 from 528,776 | Free tier with robotic voices up to 1.5×; Premium $29/month or $139/year ([pricing](https://speechify.com/pricing/)) | Word highlighting, photo OCR, notes, skip toggles for headers, footers, footnotes, citations, brackets and URLs ([guide](https://speechify.com/blog/how-to-autoskip-content-in-speechify/)), up to 5× | Trial converting to a full-year charge; reported 150K-word monthly cap on Premium voices (unverified); highlight drift and skipped sentences on academic text |
| ElevenReader (id 6479373050) | 4.72 from 11,340 | Free 10 h/month; Ultra $11/month or $8.25/month yearly ([pricing](https://elevenreader.io/pricing)) | 1,000+ voices, 0.25× to 4×, highlighting, offline (paid), "smart imports that skip headers, footers and filler" | Paywall changes; poor OCR on photos; freezes on long texts |
| NaturalReader (id 1487572960) | 4.55 from 9,239 | $79 to $159/year by tier, with daily character caps on premium voices ([plans](https://help.naturalreaders.com/en/articles/8854700-plans-pricing)) | OCR camera, 200+ voices, 0.5× to 5×, word and sentence highlighting, an "AI filter" for irrelevant text on web | Character limits even on paid tiers; stalls; ligature errors |
| Voice Dream (id 496177674) | 4.48 from 14,463 | Subscription now required, $4.99/month or $39.99 to $79.99/year; premium voices $4.99 each ([listing](https://apps.apple.com/us/app/voice-dream-reader/id496177674)) | Offline voices, on-device OCR, header and footer skipping, highlighting, exportable notes | Moving past buyers to a subscription; worse support since a sale |

**Judgement:**

- Every competitor offers OCR, highlighting and speed. Few offer section-level choice, and
  only Speechify documents citation skipping.
- The academic-paper wedge (sections, citations, references, figure captions, pronunciation)
  is still the clearest gap, and so is reliability.
- Billing trust is a weakness across the whole category, so an honest trial is a
  differentiator in itself.

## 7. What this means for our version (judgement)

Copy the feature set: the source tiles, scan, sections, skipping, read-along, notes, voices,
speed and folders. Then aim at the weaknesses above:

1. **Show what was skipped and what failed.** Mark skipped citations in the text, and flag
   pages or lines that couldn't be read instead of dropping them.
2. **Let people choose sections before the first play,** and again at any time.
3. **Back one sentence and forward one sentence,** plus headphone and lock-screen controls
   from day one.
4. **A background wash for the current sentence** and an underline for the current word, with
   accessible reading fonts.
5. **Document covers drawn from the first page,** so files are easy to tell apart.
6. **Voices with a range of accents,** shown without stock portraits.
7. **A dated trial timeline with a reminder, a small free tier, and cancel instructions in
   Settings.**
8. **A visual identity that doesn't read as generic AI SaaS:** see `.docs/design-system.md`.
