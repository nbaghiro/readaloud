# Decisions

A dated log of product and design decisions. Newest first.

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
