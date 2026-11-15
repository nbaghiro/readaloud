# Design system: Journal

This is the chosen design system for the paper-listening app (working name readaloud). Journal
was picked on 13 November 2026; see `.docs/decisions.md`.

The app is for a technical audience: researchers, engineers and grad students who listen to
papers with maths, figures and code. Journal makes the app look like the journal those papers
come from.

The clickable design is `.scratchpad/index.html`. It's built from the tokens below. If the page
and this document disagree, the page is the more recent of the two. Earlier explorations are
kept in `.scratchpad/archive/`.

## Brief

- **Purpose.** Long listening and reading sessions with technical papers, by day and at night.
- **Priority.** A clean interface first: few colours, no boxes where a rule will do, no
  decorative gradients, generous spacing, and type doing the work.
- **Distinct from Listening.** No copying of its name, logo, wording, illustrations, colours
  (navy `#102087`, blue `#0587fb`, magenta), or its grid with sliding streaks.
- **Distinct from our other apps**, which matters for App Store guideline 4.3:
  - LingerCam: night palette, film look, Newsreader and Pretendard.
  - Oncesaid: warm squared paper, one red, Kalam.
  - lumischool: hand-drawn, on squared paper.

## The idea

A printed journal on a phone.

- **Home** opens on a masthead with a double rule, small-capital section heads, and a reading
  list set like a table of contents with folios.
- **The reader** is a typeset page: EB Garamond justified with hyphenation, a running head with
  the page number, numbered section heads in small capitals, rules above and below the
  algorithm, and a Nature-style "Fig. 2 |" caption.
- **One colour.** A single deep ink blue marks what's active. Everything else is ink and rules.

## Colour

Ratios are WCAG 2.x contrast, measured against the theme's background unless noted.

### Light

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg`, `surface` | `#ffffff` | Page, sheets | |
| `sunk` | `#f1f2f4` | Search wells, secondary buttons | |
| `ink` | `#16181d` | Text, titles, reading text | 17.8 |
| `ink2` | `#474b55` | Secondary text, italic bylines | 8.7 |
| `ink3` | `#6a6e78` | Labels, folios, metadata | 5.1 |
| `rule` | `#16181d` | Heavy rules: masthead, running head, algorithm | |
| `line` | `#e1e3e8` | Hairlines between rows | decorative |
| `line2` | `#c9ccd3` | Control borders | decorative |
| `accent` | `#1f3d6b` | Deep ink blue: current marker, play, progress, links | 10.8; white on it 10.8 |
| `fill` | `#1f3d6b` | Solid controls (same as `accent` in light) | white on it 10.8 |
| `wash` | `#e6ecf5` | Band behind the sentence being read | ink 15.0, accent 9.1 |
| `skip` | `#7d818a` | Struck-through citations, footnotes, references | 3.9 |

### Dark

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `bg` | `#111317` | Page | |
| `surface` | `#171a1f` | Sheets | |
| `raised` | `#1b1e24` | Page thumbnails | |
| `ink` | `#e4e6ea` | Text and reading text | 14.9 |
| `ink2` | `#a8adb6` | Secondary | 8.3 |
| `ink3` | `#868b95` | Labels, folios | 5.4 |
| `rule` | `#e4e6ea` | Heavy rules | |
| `line` | `#2a2d33` | Hairlines | decorative |
| `accent` | `#9fb8e3` | Pale ink blue for text, links and thin marks | 9.2 |
| `fill` | `#3a62a8` | Deeper ink blue for solid controls: play, add, buttons, selected chips, toggles | 3.1 against the page; white on it 6.0 |
| `wash` | `#1f2a3b` | Band on the sentence | ink 11.6, accent 7.2 |
| `skip` | `#6b7079` | Skipped text | 3.7 |

### Notes

- **Body and labels pass AA.** All body, secondary and label text passes AA (4.5:1) in both
  themes.
- **Skipped text is deliberately quiet.** It's only shown, never read aloud. At 3.9 and 3.7 it
  meets AA for large text but not for body text.
- **The accent stays clear of Listening.** Ink blue is a long way from Listening's saturated
  navy and sky blue: it's greyer, darker in light and paler in dark. Keep it there.

## Type

| Role | Face | Size / line height | Notes |
|---|---|---|---|
| Masthead | EB Garamond 500 | 30/1.05 | Centred, over a 3 px double rule |
| Display | EB Garamond 500 | 24 to 32 | Screen titles, article title in the player |
| Section heads | EB Garamond 600, small capitals | 15 | Numbered (`2 METHOD`); subsections in italic (`2.1 Routing`) |
| Reading | EB Garamond 400 | 18.5/1.5 default | Justified with hyphenation; paragraphs after the first are indented 1.2 em |
| Labels | EB Garamond, all small capitals | 13, tracking +7% | Section labels, the player's key-value labels |
| Bylines, notes | EB Garamond italic | 13 to 15 | Authors, captions of lists, "announced" notes |
| Controls, metadata | Public Sans 500 to 600 | 11 to 16 | Buttons, folios, times, sources |
| Captions | Public Sans | 13/1.45 | "Fig. 2 \|" in 600 |
| Algorithm lines | EB Garamond | 14.5/1.45 | Keywords in 600, maths drawn, nested lines indented |
| Code | System monospace | 12/1.6 | A code listing inside the ruled block |

- **EB Garamond** gives the bookish, published look and has true small capitals. It needs a
  slightly larger default size (18.5) than a modern text face.
- **Public Sans** is plain and legible at small sizes, and keeps controls from feeling
  antique.
- **Reading fonts offered:** EB Garamond (default), Public Sans, Atkinson Hyperlegible Next,
  Lexend, and OpenDyslexic. OpenDyslexic downloads when chosen; check its licence before
  shipping.
- **No overlap with our other apps' fonts.** None of these are used by Listening, LingerCam,
  Oncesaid or lumischool.

## Structure: masthead, rules, page

- **Masthead.** Every top-level screen (Library, Folders) starts with a centred EB Garamond
  title. Under it are two small-capital notes ("reading list", "four in progress") and a 3 px
  double rule.
- **Section heads.** A small-capital label with a 1 px ink rule underneath and a sans link on
  the right.
- **Contents rows.** Each row has:
  - a number;
  - an EB Garamond title (two lines at most);
  - an italic byline, or "Playing · §2 Method" in accent for the current paper;
  - the time in minutes as a right-aligned folio.

  Hairlines separate the rows.
- **Folders.** Roman numerals, the folder name, a dotted leader and a count. A caret rotates
  when a folder opens, and its papers appear indented in italic.
- **Rules instead of boxes.** Cards and borders are avoided. Rows, tables and the algorithm are
  separated by rules; only sheets and toasts sit above the page.

## The reader

- **Running head.** It sits under the top bar: the short title in small capitals, the page
  number on the right, and an ink rule below.
- **Title block.** Centred, with a kicker, the title and an italic byline.
- **Body.** Justified EB Garamond. Inline maths is set in italic serif.
- **Current sentence.** A pale wash (`wash`) with a 1.5 px accent underline, and the spoken word
  in accent colour. With highlighting off, both are removed.
- **Citations.** Kept in place, small, in Public Sans, struck through in `skip`. Footnote
  markers are small superscripts.
- **Displayed equation.** Centred, with its number right-aligned. It's read in words, and the
  whole equation gets the wash while it's read.
- **Algorithm.** Ruled above and below with heavier rules, titled "Algorithm 1 Routed
  attention", and followed by an italic note that it's announced, not read.
- **Figure.** A drawn chart, then a "Fig. 2 |" caption. While captions are skipped, the caption
  shows "(caption skipped)"; turning skipping off makes the caption a readable sentence.
- **Skipped section.** It collapses to an italic line: "Method is skipped. Tap to include it."
- **Dock.** Below the page:
  - a six-cell section strip (done cells in accent, skipped cells hatched) with section
    numbers under it;
  - the speed, previous sentence, play (round, accent) and next sentence;
  - the time remaining.

  A chevron opens the player.

## Components

- **Player.** From the top:
  - an article header under a double rule: a kicker with the current section, the title, the
    byline, and an 84 px page overview with an accent band at the current line;
  - the current sentence as a pull quote between rules, with "sentence 9 of 23 · page 4 of 14"
    in small capitals;
  - the section strip, a scrubber with section ticks, and five-button transport (previous
    section, previous sentence, play, next sentence, next section);
  - a ruled table of speed, voice and skipping.
- **Mini player.** A ruled bar with "now reading · §2 Method · 0:42 left" in small capitals,
  the title in EB Garamond, previous sentence and a round accent play button.
- **Sheets.**
  - Speed: a large readout, words per minute, the finish time, −/+ in 0.05 steps, a slider
    from 0.5× to 4×, and presets.
  - Voice: accent filters, initials instead of portraits, and a sample button.
  - Sections: jump to a section or switch it off.
  - Also: text and display, add, email, paste and account.
- **Buttons.** 50 px tall with a 4 px radius, accent fill. Secondary buttons use `sunk`. Chips
  have a 3 px radius and are outlined; the selected chip fills with accent.
- **Toggles.** 44×26, accent when on.

## Icons

- 24 px grid, 1.7 px stroke, round caps and joins, `currentColor`.
- Transport glyphs are filled.
- Sigma and angle-bracket icons mark the maths and code settings.
- For production, map them to SF Symbols and Material Symbols at the same weight.

## Motion

| Event | Duration | Curve |
|---|---|---|
| Sentence wash | 250 ms fade | cubic-bezier(.2, .7, .2, 1) |
| Word colour | immediate | none |
| Page overview band | 300 ms slide | same |
| Sheet in | 320 ms, rising 40 px | same |
| Folder caret | 200 ms rotate | same |
| Reader follow | smooth scroll | Keeps the sentence about a third of the way down |

With Reduce Motion on, everything changes instantly.

## App icon

- **The mark.** The open journal: two pages seen from above, with one line on the right-hand
  page lit in the wash and the accent.
- **Default.** White pages on ink blue `#1f3d6b`, grey lines `#b7c0cf`, the wash `#cfdcf1` and an
  ink blue lit line.
- **Variants.** Dark (the same pages on `#111317`) and tinted (grey on `#1c1c1f`, for iOS to tint).
- **Small sizes.** The lit line is what makes it ours, so it has to stay visible at 29 points.
- **Splash.** The mark on the page colour in light and dark, opening as described in
  `.docs/architecture.md`.

## Store screenshots

Five portrait panels alternate white and ink blue, each with one EB Garamond headline, one line
of text and a real, upright screen:

1. "Listen to the papers you need to read" (Home)
2. "A page set like the journal" (Reader)
3. "Equations read in words, code announced" (Choose what to hear)
4. "Comfortable at night" (Player, dark)
5. "Your papers, in folders" (Library)

There are no badges or user counts. Production sizes are 1290×2796 and 1242×2688.

## What this system is weak at

- **Garamond on a phone is small and delicate.** The default is 18.5 px and should be tested
  with Dynamic Type at the smaller sizes. Public Sans and Atkinson are offered as alternatives.
- **Justified text can leave wide gaps on narrow screens.** Hyphenation helps. A "ragged right"
  setting is worth adding if testing shows rivers.
- **It can feel formal.** Outside academia the journal look may read as old-fashioned. It
  suits the target audience; it would need softening for a general audience.
- **Small capitals depend on the font.** Where EB Garamond hasn't loaded, browsers fake small
  capitals, which look thin. The app should bundle the font.
- **The page overview is drawn, not real.** It approximates the page from the sentence
  position. The real app needs page geometry from the PDF, and has no page view for links,
  email or pasted text.
- **Reading equations aloud is hard.** "Read in words" needs real maths-to-speech work.
  Simpler fallbacks such as "equation 1" may be needed at first.
- **Not yet tested on devices.** All of this was checked in desktop Chrome at 375×812.

## Alternatives considered

All are kept in `.scratchpad/archive/styles.html`, with the first full demo in
`.scratchpad/archive/reading-room.html`.

- **Editor calm** (STIX, numbered sentences, teal band): precise, but austere and closer to a
  developer tool than a reading app.
- **Reading room** (Source Serif, library green, tiles and covers): comfortable, but generic
  once simplified and busy with bordered surfaces.
- **Journal, green** (Journal with bottle green and sage): pleasant, but green sits close to
  Reading room and reads less clearly as a link colour than ink blue.
- **Press** (Alegreya, sidenotes): the best idea for citations and captions, but the margin
  column costs width on a phone. Its sidenotes remain a candidate for tablets.
