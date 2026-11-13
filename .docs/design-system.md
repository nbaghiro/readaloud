# Design system: Reading room

This is the design system for the paper-listening app (working name readaloud). It takes the
feature set from the Listening teardown (`.docs/listening-teardown.md`) and gives it its own
face. The demo in `.scratchpad/index.html` is built from these tokens, so the page and this
document should agree; if they drift, the page is the more recent one.

## Brief

- **Purpose.** Long reading and listening sessions with academic text, in daylight and at
  night.
- **Tone.** Calm, clean and scholarly-modern, with nothing decorative competing with the
  text.
- **Must not copy from Listening:** the name, logo, wording, illustrations, exact colours
  (navy `#102087`, blue `#0587fb`, magenta), or the grid with sliding streaks.
- **Must stay clearly apart from our other apps,** for App Store guideline 4.3:
  - **LingerCam:** night palette, film look, Newsreader and Pretendard.
  - **Voice journal:** warm squared paper with a 20 px grid, one red, Kalam. Its alternative
    directions also use Literata, Instrument Sans, Fraunces and DM Sans, with terracotta and
    amber (`voicejournal-tmp/.scratchpad/directions.html`).
  - **lumischool:** hand-drawn, on 5 mm squared paper.

## Two directions

**A. Reading room (chosen).** A cool stone page, a deep library green and a serif for the
text being read. The only marks are the section sign (§) and a thin rule in the left margin
beside the paragraph being read. There's no background pattern.

**B. Graphite.** Near-monochrome graphite, a single lime signal colour, monospaced numbers
everywhere and a waveform as the main motif. I didn't choose it for three reasons:

- The lime can't carry text on light backgrounds without darkening into olive.
- The waveform is the motif most TTS apps already use, Listening's thumbnails included.
- It feels like a developer tool more than a place to read for an hour.

**Why A:**

- Green separates it from Listening's blue and from each of our apps: LingerCam's night film,
  the journal's red on squared paper and lumischool's crayon.
- A serif for the reading text suits papers.
- The calm surfaces work in both themes.

## Colour

Tokens are defined for both themes. Ratios are WCAG 2.x contrast, calculated with the
standard relative-luminance formula (script kept outside the repo). Unless noted, the ratio
is measured against the theme's `bg`.

### Light

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#f3f4ef` | Page, a cool stone | |
| `surface` | `#fbfbf8` | Cards, sheets, grouped lists | |
| `sunk` | `#e8eae3` | Scrubber tracks, search wells, secondary buttons | |
| `raised` | `#ffffff` | Mini player, document covers | |
| `ink` | `#17201c` | Text and reading text | 15.08 on bg, 16.08 on surface |
| `ink2` | `#46534d` | Secondary text | 7.29 |
| `ink3` | `#66726c` | Tertiary text, labels, captions | 4.54 on bg, 4.84 on surface |
| `line` | `#d6dad1` | Hairlines | 1.28 (decorative only) |
| `accent` | `#1e5a49` | Library green: primary buttons, active tab, links | 7.27 on bg, 6.62 on sunk |
| `on-accent` | `#ffffff` | Text on accent | 8.03 on accent |
| `wash` | `#d7e9dc` | Background of the sentence being read | ink 13.16 on it, accent 6.34 on it |
| `skip` | `#76807b` | Skipped citations, footnotes, references | 3.69 |
| `note` | `#8a5a12` | Notes, saved passages, small tags | 5.35 on bg, 4.96 on `note-wash` `#f6ead2` |

### Dark

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#0f1513` | Page, a green-black | |
| `surface` | `#161e1b` | Cards, sheets | |
| `sunk` | `#0b100e` | Tracks | |
| `raised` | `#1d2622` | Mini player, covers | |
| `ink` | `#e6ece8` | Interface text | 15.42 on bg, 14.19 on surface |
| `read` | `#d3dbd6` | Reading text, softened for night | 13.08 |
| `ink2` | `#a8b4ae` | Secondary | 8.62 on bg, 5.77 on wash |
| `ink3` | `#86928c` | Tertiary | 5.72 on bg, 5.26 on surface |
| `line` | `#28322e` | Hairlines | 1.39 (decorative only) |
| `accent` | `#86d1b2` | Mint | 10.36 on bg, 8.71 on raised |
| `on-accent` | `#0b1a14` | Text on accent | 10.05 |
| `wash` | `#1d3a30` | Sentence being read | ink 10.31 on it, accent 6.93 on it |
| `skip` | `#66716c` | Skipped text | 3.64 |
| `note` | `#e0b262` | Notes, tags | 9.42 |

**Contrast notes:**

- All body, secondary and tertiary text passes AA (4.5:1) in both themes.
- Reading text in dark is deliberately below full white (13.1 rather than 15.4) to cut glare.
- `skip` passes 3:1 only. That's enough for large text and non-text marks, but not for
  normal body text. The text it marks isn't read aloud and is shown as an extra rather than
  as content, so the lower ratio is intended. If accessibility review disagrees, raise it to
  `ink3`, which costs some of the visual difference.

**Document tints.** Six pairs, each a background and a foreground, used for covers and
folders.

| Tint | Light band / ink | Dark band / ink |
|---|---|---|
| sage | `#cfe2d4` / `#2f6b55` | `#1f3a30` / `#9fd4bd` |
| slate | `#d3dbe6` / `#3b5470` | `#22303f` / `#a9bfd8` |
| ochre | `#ecdcbc` / `#8a5a12` | `#3a2f1a` / `#e0b262` |
| plum | `#e2d5e1` / `#6b4565` | `#352536` / `#d2b2cd` |
| clay | `#e8d6cc` / `#85503a` | `#3a2822` / `#deae99` |
| stone | `#dfe0d8` / `#4d5a55` | `#262c29` / `#b9c2bd` |

Clay is kept muted and brown so it doesn't read as the journal's red.

## Type

| Role | Face | Size / line height | Notes |
|---|---|---|---|
| Display | Source Serif 4, 600 | 30/1.1, tracking -1.5% | Screen titles, sheet titles at 21 |
| Reading | Source Serif 4, 400 | 19/1.6 default | User-adjustable from 15 to 26, spacing 1.45, 1.6 or 1.8 |
| Body | Geist, 400 | 15/1.4 | Interface text |
| Row title | Geist, 600 | 15 | Truncates with an ellipsis |
| Label | Geist Mono, 500 | 11.5, uppercase, +6% tracking | Section labels such as CONTINUE LISTENING |
| Data | Geist Mono, 400 to 500 | 12 to 14 | Times, speed, section numbers (§2), file sizes |

**Why these faces:**

- **Source Serif 4** has optical sizes and was designed for continuous reading on screen.
- **Geist** is neutral and narrow enough for dense rows.
- **Geist Mono** keeps numbers aligned, so times don't jitter as they count.
- **None of them overlap our other apps:** LingerCam uses Newsreader and Pretendard, the
  journal uses Kalam, Literata, Schibsted Grotesk, Instrument Sans, Fraunces and DM Sans, and
  Listening uses Poppins and Inter.

**Reading fonts offered in the reader,** as Listening does:

1. Source Serif (default).
2. Geist, for people who prefer a sans.
3. Atkinson Hyperlegible Next, from the Braille Institute, for low vision.
4. Lexend, with wide spacing, which some readers find easier.
5. OpenDyslexic, downloaded when chosen. It isn't on Google Fonts, so the demo lists it
   without loading it.

All five are free to bundle under the SIL Open Font License; OpenDyslexic's licence should be
checked before shipping.

## Spacing, radius, elevation

| Token | Value | Use |
|---|---|---|
| space | 4, 8, 12, 16, 20, 28 | 20 px screen gutter, 10 px between tiles, 26 px above section labels |
| `r-xs` | 6 | Document cover thumbnails |
| `r-sm` | 10 | Small source tiles, fields |
| `r-md` | 14 | Source tiles, grouped lists, the "now reading" card |
| `r-btn` | 16 | Primary buttons, mini player |
| `r-lg` | 20 | Onboarding demo card |
| `r-sheet` | 28 | Bottom sheets, top corners only |
| pill | 999 | Chips, speed chip, play button |
| elevation | one level | Only the mini player, sheets and large covers cast a shadow. Everything else is flat with 1 px hairlines. |

**Minimum touch target:** 40 × 40 (`ibtn`), with 44 recommended for anything used while
walking. The reader's main controls are 64 px (play) and 40 px (the rest).

## Components

Each component is in the demo's screens and in the Components card on the page.

- **Source tiles.**
  - Four large tiles in a 2×2 grid, 104 px tall, with a 36 px icon square in `accent-soft`,
    a title and a one-line sub caption that names what's accepted ("PDF, Word, EPUB").
  - Then four small 70 px tiles: Paste text, Google Drive, Dropbox, More.
  - Hairline border, no shadow. Pressing scales to 98% and turns the border green.
  - Generic glyphs rather than brand logos.
- **Document cover.**
  - A miniature first page: a tinted band across the top with a small § in the tint ink,
    then grey text lines.
  - The large version (player, discovery) prints the short title in the serif inside the
    band.
  - It replaces Listening's identical waveform thumbnails and answers a reviewer's request to
    see the document's cover.
  - **Planned:** in the real app the band and title come from the document, and the lines
    could become a real render of page one.
- **Library row.**
  - Cover (38×50), title in 600, then a meta line in mono: time left, source, or "Playing"
    with a three-bar level meter.
  - A 3 px progress bar when partly heard, then a heart and a more button.
- **Folder row.** A tinted 36 px square with the folder glyph, the name, then the item count
  and total time in mono.
- **Mini player.**
  - A raised card above the tab bar: cover, title, "§1 Introduction · 1:15 left",
    previous-sentence and play.
  - A 2 px green progress line runs along the top edge.
  - Tapping the card opens the reader.
- **Reader.**
  - Serif text with section headers in sans, each showing the § number in green and the
    section's length on the right.
  - The **sentence being read** gets the `wash` background, with box-decoration-break so it
    wraps cleanly. The **word being read** gets a 2 px `accent` underline. A 2 px **margin
    rule** in `accent` sits beside the current paragraph.
  - **Skipped citations** stay in the text as small dashed pills in `skip`. **Footnote
    markers** are solid pills. Footnotes and references are set small in `skip` at the end.
  - A **skipped section** collapses to a well that says so and turns it back on when tapped.
  - Tap any sentence to jump there. If you scroll away while playing, a "Back to the current
    sentence" chip appears.
  - Highlight can be Word, Sentence or Off.
- **Reader dock.**
  - A scrubber with a tick at each section boundary, then elapsed time, the current section
    and time remaining, all in mono.
  - Controls: speed chip, previous sentence, play (64 px), next sentence, save to notes.
  - A chevron opens the full player.
- **Full player.**
  - Large cover, title and authors, then a **now reading** card that shows the current
    sentence in the serif. The player is still a reading surface.
  - The scrubber has section ticks.
  - Transport: previous section, previous sentence, play (72), next sentence, next section.
  - A row of four tiles: Speed, Voice, Sleep timer, Sections.
- **Speed picker.**
  - A sheet with a large mono readout (1.20×), the words per minute and the finish time.
  - −/+ steps of 0.05, a slider from 0.5 to 4, and presets at 0.8, 1, 1.2, 1.5, 1.8, 2, 2.5
    and 3.
- **Voice picker.**
  - A sheet with region filter chips, then one row per voice.
  - Each row has a tinted initial avatar, the name, an accent and a short description, a
    sample play button and a radio.
  - Initials replace stock portraits. They avoid implying a real person, and the voice
    lineup should cover a range of accents.
- **Section picker.**
  - At import, "Choose what to hear" lists each section with § number, length and a toggle,
    then "Skip while reading" toggles for inline citations (with a count found in this paper),
    footnotes, the reference list, figure and table captions, and page headers and numbers.
  - The CTA shows the resulting length ("Start listening · 3 min").
  - The same list opens as a sheet from the reader, where tapping a name jumps there.
- **Processing.** Named steps with done, current and pending states and a progress bar,
  rather than a bare spinner. A standing note says unreadable pages are marked in the text,
  not dropped.
- **Tab bar.**
  - Home, Discover, Add, Library, Settings.
  - The Add button is a 54×40 rounded rectangle in accent. Listening uses a circle.
  - Labels are 10.5 px, and the active tab is in accent.
- **Buttons.**
  - Primary: 52 px tall, 16 radius, accent fill, 600 weight.
  - Secondary uses `sunk`. Ghost is accent text.
  - Small buttons are 38 px. Chips are 34 px pills, and selected chips fill with accent.
- **Toggles and radios.** The toggle is 46×28 and turns accent when on. The radio fills with
  accent and shows a check.

## Icons

- 24 px grid, 1.7 px stroke, round caps and joins, `currentColor`.
- Transport glyphs (play, pause, previous, next, section skip) are filled so they read at a
  glance while moving. Everything else is outlined.
- The set is drawn for this app: home, compass, library, sliders, upload, scan, link, mail,
  paste, transport, list, type, voice, moon, note, skip, folder, search, check, heart, flag.
- For production, map these to SF Symbols on iOS and Material Symbols on Android at the same
  weight, or keep the custom set if the two platforms should match.

## Motion

Motion confirms what changed and nothing else.

| Event | Duration | Curve |
|---|---|---|
| Sentence wash in | 250 ms | cubic-bezier(.2, .7, .2, 1) |
| Word underline | 120 ms | linear |
| Sheet in | 320 ms, rising 40 px | cubic-bezier(.2, .7, .2, 1) |
| Press | 120 ms, scale .98 | same |
| Reader follow | smooth scroll | Keeps the current sentence about a third of the way down |

- The only loop is the three-bar level meter on the playing item.
- With Reduce Motion on, transitions become instant and the reader jumps rather than
  scrolls.

## App icon

- A cream page on library green, with three text lines. The middle line is drawn as a sound
  wave. Rounded corners follow the platform mask.
- Variants:
  - **Default:** green `#1e5a49` with a stone page.
  - **Dark:** green-black with a mint wave.
  - **Tinted:** monochrome for iOS 18 tinted icons.
- It stays legible at 60 px and below because it's three strokes on a single shape.
- It doesn't share a silhouette with Listening's "l" mark, LingerCam's camera, the journal or
  lumischool.

## Store screenshots

- Five portrait panels alternate between the green, a light stone and the night palette.
- Each has one plain serif headline, one sans line and a real screen from the app, upright
  and untilted:
  1. "Listen to the papers you need to read" (Home)
  2. "Follow along, one sentence at a time" (Reader)
  3. "Citations and references are skipped" (Choose what to hear)
  4. "Comfortable at night" (Player, dark)
  5. "Choose the voice and the speed" (Speed sheet)
- No laurels, badges or user counts.
- The demo page shows them at reduced size. Production sizes are 1290×2796 for 6.9-inch
  iPhones and 1242×2688 for 6.5-inch.

## What this system is weak at

- **Green is a common "calm" choice.** Other study and wellness apps use it, so the § mark,
  the serif and the margin rule have to carry recognition. Without them the look could feel
  generic in a different way.
- **Serif reading text at small sizes.** Below about 16 px, Source Serif loses clarity on
  older Android screens. The size control starts at 15, and the sans options cover people who
  prefer them.
- **Dark wash contrast.** The `wash` on dark is a quiet band. For some low-vision users the
  current sentence may not stand out enough. A stronger option (accent underline on the whole
  sentence) should be tested.
- **Skipped-text contrast** is below AA for body text by design (see Colour). It needs an
  accessibility review.
- **Tints are hand-picked.** Six tints repeat quickly in a large library. A real cover render
  or a title-hash variation would help.
- **Brand logos.** Using generic glyphs for Google Drive and Dropbox avoids trademark issues
  but makes them slower to recognise. The official marks may be allowed under each company's
  integration guidelines; check before shipping.
- **Not yet tested on devices.** All of this was checked in a desktop browser at 375×812.
  Dynamic Type, right-to-left languages and Android navigation bars haven't been worked
  through.
