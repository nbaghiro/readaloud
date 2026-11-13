# Design system: Editor calm

This is the design system for the paper-listening app (working name readaloud). It's for a
technical audience: researchers, engineers and grad students who read maths, figures and code
alongside prose.

- **Feature set:** comes from the Listening teardown (`.docs/listening-teardown.md`).
- **Demo:** `.scratchpad/index.html` is built from these tokens. If the page and this document
  drift apart, the page is the more recent one.
- **Earlier work:** the four-way style comparison is in `.scratchpad/styles.html`, and the first
  direction, Reading room, is kept as a full clickable demo in `.scratchpad/reading-room.html`.

## Update: teal accent and four-style demo

Editor calm now uses a muted teal instead of amber. Light: accent `#17656c` (6.5:1 on the page, 5.7:1 on the band, white on it 6.7:1) with the band `#e0eeee` (ink 14.4:1). Dark: accent `#6cc4c9` (8.9:1 on the page, 6.9:1 on the band) with the band `#173032` (ink 10.9:1) and `#0b1c1d` for text on the accent. The colour tables below still record the earlier amber values; everything else in this document still applies.

The clickable demo in `.scratchpad/index.html` now runs in four styles, chosen with `?style=editor|reading-room|journal|press` alongside `?theme=light|dark`: Editor calm, Reading room, Journal and Press. Their tokens and type are listed on `.scratchpad/styles.html` and in the demo's design system section for each style.

## Brief

- **Purpose.** Long reading and listening sessions with technical papers, by day and at night.
- **Priority.** A clean interface comes first: few colours, few borders, no decorative
  gradients or glows, generous spacing, and type doing the work.
- **Must not copy from Listening:** the name, logo, wording, illustrations or colours (navy
  `#102087`, blue `#0587fb`, magenta), or the grid with sliding streaks.
- **Must stay clearly apart from our other apps,** for App Store guideline 4.3:
  - **LingerCam:** night palette, film look, Newsreader and Pretendard.
  - **Oncesaid** (formerly the voice journal): warm squared paper, one red, Kalam. Its
    explorations also use Literata, Schibsted Grotesk, Instrument Sans, Fraunces and DM Sans.
  - **lumischool:** hand-drawn, on 5 mm squared paper.

## The idea

A paper typeset in a STIX serif, opened in a quiet code editor.

- **Every sentence has a number in a 40 px margin,** like line numbers. Numbers give each
  sentence an address: you can find your place, jump back, and refer to "s14" in a note.
- **The sentence being read gets a full-width band,** and its number turns amber.
- **One amber accent** marks what's active: the current number, the play state, toggles,
  progress and links. Everything else is ink on a near-white or near-black page.
- **Monospace is kept to labels, times, sentence numbers and code.** The interface doesn't
  become a terminal.
- **The full player shows a page overview,** borrowed from the Paper-native option, so people
  who think in pages can see where the sentence sits on the original layout.

**Why this direction.** It suits how technical readers work. Equations, captions and code each
look native in it. It has the fewest surfaces of the four options, and its tokens are unlike
Listening's blue SaaS look and unlike all three of our other apps.

## Colour

Ratios are WCAG 2.x contrast, calculated with the standard relative-luminance formula. Unless
noted, each ratio is against the theme's `bg`.

### Light

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#fafaf8` | Page | |
| `surface` | `#ffffff` | Sheets | ink 17.2 |
| `sunk` | `#efefeb` | Search wells, secondary buttons | accent 5.3 |
| `ink` | `#1b1b1d` | Text, titles, reading text | 16.46 |
| `ink2` | `#4d4d55` | Secondary text | 8.01; 7.03 on wash |
| `ink3` | `#6b6b73` | Labels, sentence numbers, captions | 5.05 on bg, 5.28 on surface, 4.43 on wash |
| `line` | `#e4e4e0` | Rules between rows | 1.22 (decorative) |
| `line2` | `#d2d2cc` | Control borders, page thumbnail edge | 1.45 (decorative) |
| `accent` | `#8f5400` | Amber: current number, play, toggles, links, progress | 5.85 on bg, 6.11 on white, 5.13 on wash |
| `on-accent` | `#ffffff` | Text on accent | 6.11 |
| `wash` | `#f5ead6` | The band on the current line, the playing row | ink 14.43 |
| `skip` | `#7c7c84` | Struck-through citations, footnotes, references | 3.96; 4.14 on white |

### Dark

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#16171b` | Page | |
| `surface` | `#1c1d22` | Sheets | ink 13.14 |
| `raised` | `#212228` | Page thumbnails | |
| `ink` | `#e3e3e6` | Interface text | 13.98 |
| `read` | `#d6d6da` | Reading text, softened for night | 12.36; 10.27 on wash |
| `ink2` | `#a9a9b2` | Secondary | 7.68; 6.38 on wash |
| `ink3` | `#85858f` | Labels, sentence numbers | 4.90 on bg, 4.61 on surface |
| `line` | `#26272d` | Rules | decorative |
| `line2` | `#33343b` | Control borders | 1.45 (decorative) |
| `accent` | `#e8b45a` | Amber | 9.47 on bg, 8.90 on surface, 7.87 on wash |
| `on-accent` | `#1b1406` | Text on accent | 9.66 |
| `wash` | `#2c2719` | Current line | ink 11.62 |
| `skip` | `#6c6c75` | Skipped text | 3.45 |

**Contrast notes:**

- **Text that has to be read passes AA (4.5:1).** That covers body, secondary text, labels and
  sentence numbers, in both themes.
- **One near miss: light `ink3` on the band is 4.43.** No `ink3` text sits on the band today,
  because the current number switches to `accent` (5.13). Keep it that way.
- **`skip` is deliberately quieter.** It's 3.96 in light and 3.45 in dark, which is AA for
  large text and non-text marks only. The skipped text isn't read aloud and stays visible
  struck through, so it's supplementary.
- **The amber is tuned for AA in light.** It's dark enough to carry text on white (6.1). Anything
  lighter than about `#9a5c00` falls below 4.5:1.

## Type

The app bundles two typefaces, STIX Two Text and JetBrains Mono. Controls use the platform's
system font, which adds nothing to the bundle.

| Role | Face | Size / line height | Notes |
|---|---|---|---|
| Display | STIX Two Text 500 | 30/1.1 | Screen titles; sheet titles at 22 |
| Reading | STIX Two Text 400 | 18/1.55 default | Adjustable 14 to 26; spacing 1.4, 1.55 or 1.75 |
| Row title | STIX Two Text 400 | 17/1.3 | Document titles in lists and the tree |
| Maths | STIX Two Text italic | inherits | Variables italic, operators upright; display equations get a mono equation number |
| Control | System sans 500 to 600 | 15 to 16 | Buttons, options, menu rows (SF Pro on iOS, Roboto on Android) |
| Label | JetBrains Mono 500 | 11.5, lowercase, `// ` prefix | Section labels such as `// continue`, tab labels |
| Data | JetBrains Mono 400 | 11 to 13.5 | Sentence numbers, times, speed, §, file names, locale codes |
| Code | JetBrains Mono 400 | 12/1.65 | Algorithms and listings; keywords in accent |

**Why these faces:**

- **STIX Two Text** is the open Times-derived face that many journals and LaTeX setups use. It
  matches the papers people read, and its italic suits inline maths.
- **JetBrains Mono** is clear at small sizes, and its numerals don't jitter as times count.
- **The system sans** keeps controls native and readable.
- **None of them overlap** LingerCam (Newsreader, Pretendard), Oncesaid (Kalam, Literata,
  Schibsted Grotesk, Instrument Sans, Fraunces, DM Sans) or Listening (Poppins, Inter).

**Reading fonts in the reader:**

1. STIX Two (default).
2. System sans.
3. Atkinson Hyperlegible Next, for low vision.
4. Lexend, with wide spacing.
5. OpenDyslexic, downloaded when chosen. It isn't on Google Fonts, so the demo lists it
   without loading it. Check its licence before shipping.

## Spacing, radius, rules

| Token | Value | Use |
|---|---|---|
| space | 4, 8, 12, 16, 22, 28 | 22 px screen gutter |
| number column | 40 px | Sentence numbers right-aligned with 10 px before the text |
| `r-xs` | 2 | Page thumbnails |
| `r-sm` | 6 to 8 | Chips, icon buttons, speed presets, voice initials |
| `r-md` | 9 to 10 | Primary buttons, fields, plans, the mini player's play button |
| `r-play` | 14 to 16 | Main play button: a rounded square, not a circle |
| `r-sheet` | 18 | Bottom sheets, top corners only |
| rules | 1 px `line` | Rows are divided by rules; nothing is boxed |
| elevation | none | Only sheets and toasts sit above the page |

The minimum touch target is 40 × 40. Play is 60 px in the reader and 68 px in the player.

## Components

All of these are in the demo screens. Several also appear on the page's Components card.

**Home and library**

- **Source list.**
  - Four rows: Upload a file, Scan pages, Paste a link, Forward an email.
  - Each row has an amber line icon, a system-font label and a mono hint on the right
    (`pdf docx epub`, `arxiv doi url`).
  - Below them, small outlined chips: Paste text, Zotero, Google Drive, Dropbox, More.
  - This replaces the tile grid. It does the same job with no boxes.
- **Continue row.**
  - A 16 px mono marker column: `▸` playing, `‖` paused, `·` unstarted, `✓` finished.
  - A STIX title, and a mono meta line such as `playing · §2 Method · 0:42 left`.
  - The playing row sits on the band and its meta turns amber. There are no covers.
- **Folder tree.**
  - Folder names are lowercase, set in the system font with a trailing slash
    (`thesis-related-work/`). Each has an
    amber caret that rotates when open, and the count and total time in mono.
  - Open folders show their documents indented on a 1 px guide line, in STIX. The playing one
    is amber with its sentence number.
  - Recent files follow as continue rows.
- **Page thumbnail.**
  - A miniature page drawn with rules: a title bar, an abstract block, two text columns and an
    optional figure box.
  - Used in Discover and in the player's page overview.
  - **Planned:** the real app would render the first page or the current page of the PDF.

**Reader**

- **Numbered lines.**
  - One row per sentence, with its number in the 40 px margin in `ink3` mono.
  - The current row gets the full-width `wash` band, its number turns amber and bold, and the
    word being spoken gets a 2 px amber underline.
  - Tap any row to jump there.
  - Section headers are mono (`§2 Method`, `2.1 Routing`), with the section's length on the
    right.
- **Citations and footnotes.**
  - A skipped citation stays in place, struck through, in small mono `skip`.
  - Footnote markers are small mono superscripts. Footnotes and references are set small at
    the end and labelled as skipped.
- **Displayed equation.**
  - Centred in STIX with a mono equation number, and a `read as:` line under it in mono that
    shows how the voice says it.
  - The whole equation is one numbered row and is banded as one unit.
- **Algorithm or code.**
  - A mono block with its caption in bold and keywords in amber, then
    `announced: "Algorithm 1, routed attention, four lines."`
  - The voice says that one sentence instead of reading the code.
- **Figure and caption.**
  - The figure and its caption sit in a row whose number is `–` while captions are skipped,
    with the note "caption skipped · change in settings".
  - When caption skipping is off, the row gets a number and is read after the paragraph.
- **Skipped section.** It collapses to a mono line, "Method is skipped. Tap to include it."
- **Reader dock.**
  - A 3 px scrubber with section ticks and a square knob.
  - A mono times row: elapsed, `§2 Method · s9`, remaining.
  - Controls: speed chip, previous sentence, play, next sentence, save to notes.
  - A chevron opens the player. If you scroll away while playing, a "Back to s14" chip
    appears.

**Player and pickers**

- **Mini player.**
  - A flat bar with a top rule and a 2 px amber progress line.
  - A STIX title, a mono amber meta line (`▸ §2 Method · s9 · 0:42 left`), previous sentence,
    and an outlined amber play button.
- **Full player.**
  - The page overview: a 150 px page thumbnail with an amber band at the current line, next to
    mono facts (page, section, sentence n of N, voice).
  - Below it, the title and authors, then the current sentence on the band in STIX with its
    number and section.
  - Then the scrubber with section ticks.
  - Transport: previous section, previous sentence, play, next sentence, next section.
  - Settings as ruled key–value rows: Speed, Voice, Sleep timer, Sections.
- **Speed picker.**
  - A large mono readout, words per minute and the finish time.
  - −/+ steps of 0.05, and a slider from 0.5 to 4.
  - Presets at 1, 1.2, 1.4, 1.6, 1.8, 2, 2.5 and 3, which skew faster because technical
    listeners often run above 1.5.
- **Voice picker.** Locale filter chips in mono (`en-GB`, `en-IN`), and rows with an initial
  in a small square, the name, accent and character, a sample button and a radio.
- **Section picker.**
  - At import, "Choose what to hear" reports what was found (sections, equations, algorithms,
    figures, references).
  - It lists sections with § numbers, lengths and toggles, then the skip toggles.
  - The same list opens as a sheet from the reader, with the first sentence number of each
    section.
- **Processing.** Steps marked `✓`, `▸` (blinking) and `·`, with timings, and a standing note
  that unreadable pages are marked in the text, not dropped.

**Settings, navigation and controls**

- **Settings.**
  - Reading font with a live two-line preview in the numbered-line style.
  - Size, spacing, highlight (Word, Line, Off) and theme.
  - Skip toggles, then a Maths and code group: equations read in words, code announced.
  - Voice, speed and account.
- **Tab bar.** Mono lowercase labels, the active tab in amber, and a 50×36 amber rounded
  rectangle for Add.
- **Buttons.**
  - Primary: 50 px, radius 10, amber fill. Secondary uses `sunk`, and ghost is amber text.
  - Chips are 32 px, radius 7, outlined; selected chips fill amber.
- **Toggles.** 44×26, amber when on.

## Icons

- 24 px grid, 1.7 px stroke, round caps and joins, `currentColor`.
- Transport glyphs are filled.
- Two icons were added for this direction: sigma for equations and angle brackets for code.
- Map to SF Symbols and Material Symbols at the same weight for production, or keep the set so
  both platforms match.

## Motion

| Event | Duration | Curve |
|---|---|---|
| Line band | 250 ms fade | cubic-bezier(.2, .7, .2, 1) |
| Word underline | immediate | none |
| Page overview band | 300 ms slide | same |
| Sheet in | 320 ms, rising 40 px | same |
| Reader follow | smooth scroll | Keeps the current line about a third of the way down |

- The only loop is the blinking `▸` while a paper is being processed.
- With Reduce Motion on, everything changes instantly.

## App icon

- Three lines of text with a numbered gutter of dots. The middle line sits in a band and is
  drawn as a sound wave.
- Variants:
  - **Default:** near-white `#fafaf8` with ink lines, a `#f5ead6` band and an amber `#8f5400`
    wave.
  - **Dark:** `#16171b` with an amber `#e8b45a` wave.
  - **Tinted:** monochrome for iOS 18 tinted icons.
- It's legible at 60 px.
- It shares no silhouette with Listening's "l", LingerCam's camera, Oncesaid's journal or
  lumischool's drawings.

## Store screenshots

- Five panels on near-white, ink and night backgrounds. Each has one STIX headline, one line
  of system text and a real, upright screen:
  1. "Listen to the papers you need to read" (Home)
  2. "Every sentence numbered and banded" (Reader)
  3. "Equations read in words, code announced" (Choose what to hear)
  4. "Comfortable at night" (Player, dark)
  5. "See the line on the page" (Player with the speed sheet)
- No badges or user counts.
- Production sizes are 1290×2796 (6.9-inch) and 1242×2688 (6.5-inch).

## What this system is weak at

- **It can read as a developer tool.** Mono labels, `//` prefixes, slashes on folder names and
  locale codes are a taste. Keeping mono to labels and data helps, but people outside
  computing and maths may find it cold. Test with humanities grad students before committing.
- **The amber band is warm.** It sits closer to Oncesaid's warm paper than the green did. The
  difference rests on the cool near-white page, the absence of a grid and the STIX and mono
  type. Keep the page cool and never add paper texture.
- **Sentence numbers depend on segmentation.** If sentence splitting is wrong (abbreviations,
  "et al.", decimals), the numbers expose it. The extraction pipeline has to be good before the
  numbers can be trusted, and numbers must stay stable when the user changes skip settings.
  The demo numbers every sentence in the document, whether or not it's skipped.
- **Light-theme amber is at the edge.** `#8f5400` passes AA with little room. Any change to the
  page colour needs a recheck.
- **The page overview is drawn, not real.** It approximates the page from the sentence
  position. The real app needs page geometry from the PDF, and has no page view for links,
  email or pasted text.
- **Reading equations aloud is hard.** The `read as` line promises a spoken form that needs
  real maths-to-speech work (LaTeX or MathML to words). Until that exists, simpler fallbacks
  like "equation 1" may be needed.
- **Not yet tested on devices.** Everything here was checked in desktop Chrome at 375×812.
  Dynamic Type, right-to-left languages and Android system fonts haven't been worked through.

## Recorded alternative: Reading room

This was the first direction, kept for reference, with its full demo at
`.scratchpad/reading-room.html`.

- **Look:** a cool stone page (`#f3f4ef`), a deep library green (`#1e5a49`, 7.3:1) with a mint
  `#86d1b2` in dark, and a sage band (`#d7e9dc`) on the current sentence.
- **Type and marks:** Source Serif 4 for reading, Geist for controls and Geist Mono for times.
  A 2 px margin rule sits beside the current paragraph, with § as the mark.
- **Components:** source tiles, tinted first-page covers and a raised mini player card.
- **Strengths:** comfortable for long sessions and familiar to non-technical readers.
- **Why it wasn't chosen:**
  - It's the least distinctive once simplified, since green and a serif is a common study-app
    look.
  - Code and maths sit apart from the serif body.
  - It uses three typefaces and more surfaces.
- **Other options considered:** Swiss and Paper-native, both in `.scratchpad/styles.html`.
