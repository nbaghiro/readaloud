# The website

`apps/site` is the marketing site: an Astro 7 static site in LingerCam's layout. It has no server
code; `pnpm --filter site build` writes plain files to `apps/site/dist/` for any static host.

| Page        | What it is                                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`         | The home page: the fan of five phones, then the reader, adding, the player, speed and the lock screen, what is read, privacy and pricing, and questions. |
| `/get/`     | Where every store badge goes until its listing is live. See "The get page" below.                                                                        |
| `/support/` | Questions, contact, restore purchases, cancelling on each store, refunds, deleting an account. `#get-the-app` holds the badges.                          |
| `/privacy/` | The privacy policy.                                                                                                                                      |
| `/terms/`   | The terms of use, with Apple's required EULA terms and the Google Play terms.                                                                            |
| 404         | `404.astro`, kept out of search results.                                                                                                                 |

`/robots.txt` and `/sitemap.xml` are generated from the site origin.

## Design

Journal, light only: the tokens in `src/site.css` are the app's light theme, with a white page.
There's no theme switch and no dark CSS. The background is the "Margin notes" art from the
marketing explorations, drawn at build time by `src/margin-notes.astro` with a seeded generator
(`src/margin-notes.ts`), one band per section, so no script runs for it. Fonts (EB Garamond and
Public Sans, OFL) are bundled from `@fontsource`, so pages load nothing from other companies.

The phone screenshots in `public/shots/` are the light renders from the marketing explorations at
750 px wide, as WebP. `lock.webp` was re-rendered with a wallpaper in the app's light surface
colours (white to the cool grey `#f1f2f4`, a faint typeset page with one line in the reader's
blue, margin notes, an ink blue clock) and iOS's light lock screen material, so it matches the
other screens. `og.png`
(1200×630) and the icons were rendered with headless Chrome from the same design.

## Configuration

Everything that changes with the name, the domain or launch is in one place:

| Variable                | Default                  | Where it's read                  | Effect                                                                                       |
| ----------------------- | ------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`       | `https://readaloud.live` | `astro.config.ts` (`site`)       | Canonical URLs, Open Graph URLs, the sitemap and robots.txt.                                 |
| `PUBLIC_SUPPORT_EMAIL`  | `support@readaloud.live` | `src/site.ts`                    | Every support address on the site, including the legal pages and the waitlist's error state. |
| `PUBLIC_APP_STORE_URL`  | unset                    | `src/site.ts`                    | App Store badges link here. Unset, they go to `/get/`.                                       |
| `PUBLIC_PLAY_STORE_URL` | unset                    | `src/site.ts`                    | Google Play badges link here. Unset, they go to `/get/`.                                     |
| `PUBLIC_WAITLIST_URL`   | unset                    | `src/site.ts`, `src/waitlist.ts` | The endpoint the `/get/` form posts to. Unset, the form shows its error state.               |

They're read at build time, so set them in the build environment and rebuild. The `PUBLIC_*`
values other than the origin can also go in `apps/site/.env`, which git ignores. The name, wordmark and publisher are constants in `src/site.ts`.

## The get page

Store badges link to `/get/` until their store URL is set.

- Neither store URL set: the page invites people to join the list to hear when Readaloud is
  available, with an email field, an optional iPhone or Android choice and "Join the list".
- One or both set: the badges for the live stores show at the top. The form stays for the store
  that isn't live yet, with that platform chosen.
- A visitor on an iPhone is sent to the App Store straight away when `PUBLIC_APP_STORE_URL` is set,
  and an Android visitor to Google Play when `PUBLIC_PLAY_STORE_URL` is set, by user agent
  (`src/waitlist.ts`). Anyone else, or anyone whose store isn't set, sees the page.

## Waitlist endpoint contract

`src/waitlist.ts` sends one request per submission:

```http
POST ${PUBLIC_WAITLIST_URL}
Content-Type: application/json

{ "email": "name@example.com", "platform": "ios", "source": "/get/" }
```

- `email`: string, trimmed, already checked against `x@y.z` in the browser. Validate it again.
- `platform`: `"ios"`, `"android"` or `null` when the visitor didn't choose.
- `source`: the path of the page the form was sent from.

Responses the page understands:

| Status        | Meaning                                    | What the visitor sees                                                       |
| ------------- | ------------------------------------------ | --------------------------------------------------------------------------- |
| any 2xx       | Added, or already on the list              | "Thank you. We'll email … when it's available." Return 2xx for a repeat.    |
| 400 or 422    | The address isn't a valid email            | "Please enter a full email address, such as name@example.com."              |
| anything else | Not added (including network errors, CORS) | The error state: try again, or email the support address and we'll add you. |

The body of the response is ignored. The site is on another origin, so the endpoint must answer
the CORS preflight (`OPTIONS`) and the `POST` with `Access-Control-Allow-Origin` set to the site's
origin, `Access-Control-Allow-Methods: POST` and `Access-Control-Allow-Headers: Content-Type`. It
should rate limit by IP address, store the email, platform, source and time, and delete an entry
once the launch email has been sent or on request, as the privacy policy says. The API's `POST /v1/waitlist` (`apps/api/src/waitlist.ts`) does all of this, and production
builds the site with `PUBLIC_WAITLIST_URL=https://api.readaloud.live/v1/waitlist`. If
`PUBLIC_WAITLIST_URL` is unset, the page never pretends to succeed: every submission shows the
error state with the support address.

## Legal pages

Effective 14 November 2026. They describe the service as designed in `.docs/plan-v1.md` and the
contracts in `packages/core/src` (account, library sync, ingest, email-in, narration, voices,
purchases), not only what the current build's fakes do. Revisit them when a server concern lands
differently from the plan, when cloud voices replace the system voices (narration text would then
leave the phone), when push notifications are added, or when analytics or crash reporting is
turned on.
