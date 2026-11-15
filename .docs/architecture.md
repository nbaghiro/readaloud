# Architecture

## Folder map

| Path               | What it holds                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/app`         | The Expo app: Expo SDK 58, Expo Router. Routes in `app/` only pick a screen from `src/`.                                                        |
| `apps/app/src`     | Screens, the Journal kit, the local database, the HTTP client (`api.ts`) and `backend.ts`, which picks each service.                            |
| `apps/app/modules` | Local native modules (Swift, iOS): `narrate`. See `.docs/plan-v1.md`.                                                                           |
| `apps/api`         | The API: Hono on Node, Drizzle with Postgres, S3-compatible storage. `src/` holds the routes and the seed, `drizzle/` the migrations.           |
| `apps/site`        | The website: Astro 7, static, light only. Pages, the waitlist page, legal pages. See `.docs/site.md`.                                           |
| `apps/api/papers`  | The test accounts' parsed arXiv papers, built by `apps/api/tools/` and stored by `pnpm seed`.                                                   |
| `packages/core`    | Plain TypeScript with tests: the document model, speech text, maths in words, skip rules, plan gating, contracts.                               |
| `packages/arxiv`   | Plain TypeScript with tests: arXiv ids, and fetching and parsing arXiv's HTML into the core document model.                                     |
| `brand/`           | The icon and splash sources (SVG) and `render.sh`, which renders them into `apps/app/assets`.                                                   |
| `.docs/`           | Architecture, decisions, the design system, the Listening teardown, the v1 plan, the backend contracts, the test accounts guide and deployment. |
| `.scratchpad/`     | `index.html`, the clickable Journal design with all 23 screens. Earlier explorations are in `archive/`.                                         |

The API follows LingerCam's: Hono on Node 26 (TypeScript run directly), Drizzle migrations,
postgres.js, zod, Vitest integration tests against the Docker services, and the same error JSON
and email code sign-in with sessions. It serves account, library sync, document bodies with their
covers and figures, the plan's entitlement mirror and email-in. Papers are still fetched and
parsed on the phone; the phone hands the parsed document to the API, which stores it and adds it
to the library. Narration and voices run on the phone. Each service is a TypeScript interface in
`packages/core`, implemented in the app and chosen in `apps/app/src/backend.ts`.

`.docs/backend-contracts.md` lists each service, what's built and what's left, in the order to
build it. `.docs/test-accounts.md` says how to run the API and the app, and lists the test
accounts, which `pnpm seed` creates as regular accounts.

`.docs/design/` is the screen gallery: every screen of the app in light and dark, captured from the
development build signed in to the test accounts, for product shots and creative work. `index.html` shows
them in phone frames and `shots/` holds the PNGs at the simulator's native size. To regenerate them,
start the API (`pnpm api`) and Metro on 8153 and run `sh .docs/design/flow/shots.sh`; it seeds the
accounts before each Maestro flow and captures both themes.

## Builds

- **Development** (`pnpm --filter app ios`, Metro on 8153): talks to the local API on 8150 unless
  `EXPO_PUBLIC_API_URL` says otherwise, and has the developer tools (`/dev`: simulate offline and
  slow network, clear the narration cache, the narration and merge checks, the voice slots) and
  sample pages for scanning on a simulator. Each is required inside `if (__DEV__)`, which Metro
  removes from a production bundle.
- **Release** (`xcodebuild -configuration Release`): needs `EXPO_PUBLIC_API_URL` at build time.
  Without it every API call answers that signing in isn't available in this version yet.
  `apps/app/release-check.sh` exports a production bundle and fails on developer tool strings, the
  local API address or the sample pages; `pnpm check` runs it.

## Rules

- `packages/core` imports nothing from the repo and nothing from React or Expo. ESLint enforces it.
- `packages/arxiv` imports only `@readaloud/core`, and runs in Node (the papers build, tests) and
  in React Native (arXiv imports on the phone).
- Screens reach the backend only through `backend` from `src/backend.ts`.
- One file per concept. No `utils`, `helpers`, `types` or `components` folders, no barrel files.
  Tests sit beside the file they test.
- Platform code sits behind module interfaces. Android isn't built, but nothing in TypeScript
  should assume iOS beyond the module's own folder.
- Nothing for development (the developer tools, the sample scan pages, the local API address)
  ships in a release bundle.
- The app has nothing specific to any account. Test accounts are regular accounts on the API.

## Versions

iPhone only, iOS 26.0 minimum, portrait. Pinned in `pnpm-workspace.yaml` and kept in step with
`../oncesaid` and `../lingercam`: Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6.0,
Node 26, pnpm 10.33. `npx expo install --check` asks for `react-native-safe-area-context` 5.11;
the shared catalog pins 5.10.1, which builds and runs.

## Ports

| Port         | Use                                    |
| ------------ | -------------------------------------- |
| 8150         | The API                                |
| 8151         | Postgres (Docker)                      |
| 8152         | RustFS, S3-compatible storage (Docker) |
| 8153         | Metro                                  |
| 8154 to 8157 | Reserved                               |
| 8158         | Previews of other docs                 |
| 8159         | The website's dev and preview server   |

The simulator is "Readaloud iPhone 17 Pro" (iOS 26.5). Oncesaid builds on the same Mac: never
use its simulator, its ports (8160 to 8169) or its DerivedData.

## Brand

- **Name:** readaloud is a working name. The display name, bundle id (`app.readaloud`) and scheme live in
  `apps/app/src/brand.ts`, so a rename changes one file; the email-in domain is the API's
  `EMAIL_IN_DOMAIN`. Internal
  names (the `@readaloud/` workspace scope, the repo folder) aren't seen by anyone and can wait.
- **Design:** Journal (`.docs/design-system.md`, `.scratchpad/index.html`). A printed journal on a
  phone: a masthead over a double rule, small-capital section heads, contents rows with folios,
  and a justified reading page with a running head.
- **Colour:** one deep ink blue, `#1f3d6b` in light and `#9fb8e3` in dark, with `#3a62a8` for
  solid controls in dark. Everything else is ink and rules. Tokens in `apps/app/src/theme.ts`.
- **Type:** EB Garamond with small capitals for headings and reading, Public Sans for controls and
  metadata, and Atkinson Hyperlegible Next and Lexend as reading fonts. All are OFL, embedded by
  the `expo-font` plugin from `apps/app/assets/fonts/` as static instances of the Google Fonts
  variable files (made with fontTools, so `smcp` and `c2sc` survive), and referred to by
  PostScript name through `FONT` in `apps/app/src/fonts.ts`.
- **Theme:** light and dark follow the system, with an override in Settings.
- **Icon:** the open journal, white pages on ink blue with one line lit (`brand/icon.svg`), with
  dark and tinted versions for iOS and an adaptive and monochrome icon for Android. The splash
  images are `brand/splash-light.svg` and `brand/splash-dark.svg`. Run `sh brand/render.sh` after
  changing any of them; `app.config.ts` points at the PNGs it writes.
- **Splash:** the native splash shows the mark with its pages almost flat, and `src/splash.tsx`
  takes over on the same frame: the pages open, the lines draw in, one line lights, and the mark
  fades once the first screen is ready. When that screen is sign-in, the mark doesn't fade: sign-in
  takes it over and moves it up into its masthead. `SPLASH_SIZE` in `src/brand.ts` sets its size
  for both, and `src/journal-mark.tsx` draws the mark for the splash and sign-in.
- Must not share a look with Listening, LingerCam, Oncesaid or lumischool (App Store guideline
  4.3); see the brief in `.docs/design-system.md`.
