# Decisions

A dated log of product and design decisions. Newest first.

## 14 November 2026: legal links and the email-in domain

**Decision.** Nothing in the app points at readaloud.app, which belongs to another company's
text-to-speech extension. Terms opens Apple's standard licence agreement, Privacy opens
GalleoApp, Inc.'s policy on galleo.app, and forwarding addresses use `inbox.example.com`. All three
are labelled placeholders in `apps/app/src/brand.ts`. Settings links to Privacy and Terms as well
as the paywall.

**Consequences.** The app needs its own privacy policy and domain before release.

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
