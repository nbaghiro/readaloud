# Architecture

## Folder map

| Path                | What it holds                                                                                                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `apps/app`          | The Expo app: Expo SDK 58, Expo Router. Routes in `app/` only pick a screen from `src/`.                                            |
| `apps/app/src`      | Screens, the Journal kit, the local database, the fake backend and `backend.ts`, which picks each service.                          |
| `apps/app/modules`  | Local native modules (Swift, iOS): `narrate`. See `.docs/plan-v1.md`.                                                               |
| `apps/app/fixtures` | `demo/`: the demo accounts' papers, built by `scripts/`. Development builds only.                                                   |
| `packages/core`     | Plain TypeScript with tests: the document model, speech text, maths in words, skip rules, plan gating, contracts.                   |
| `packages/arxiv`    | Plain TypeScript with tests: arXiv ids, and fetching and parsing arXiv's HTML into the core document model.                         |
| `scripts`           | The demo data build (`pnpm demo:build`). Downloads are cached in `scripts/.cache/`, which git ignores.                              |
| `brand/`            | The icon and splash sources (SVG) and `render.sh`, which renders them into `apps/app/assets`.                                       |
| `.docs/`            | Architecture, decisions, the design system, the Listening teardown, the v1 plan, the backend contracts and the demo accounts guide. |
| `.scratchpad/`      | `index.html`, the clickable Journal design with all 23 screens. Earlier explorations are in `archive/`.                             |

There's no API yet. Every server concern is a TypeScript interface in `packages/core` with a fake
in the app, chosen in `apps/app/src/backend.ts`; an HTTP implementation replaces each fake there
later. The fakes keep their data in their own SQLite database on the phone and behave like a
server: async calls, small delays, real errors.

`.docs/backend-contracts.md` lists each service, what its fake does today and what a server must
do to replace it, in the order to build them. `.docs/demo-accounts.md` says how to run the app in
the simulator, sign in to the demo accounts and rebuild their papers.

`.docs/design/` is the screen gallery: every screen of the app in light and dark, captured from the
development build with the demo accounts, for product shots and creative work. `index.html` shows
them in phone frames and `shots/` holds the PNGs at the simulator's native size. To regenerate them,
start Metro on 8153 and run `sh .docs/design/flow/shots.sh`; the Maestro flow beside it captures
both themes, then resets every demo account to its fixtures and plan.

## Builds

- **Development** (`pnpm --filter app ios`, Metro on 8153): the fakes, the demo accounts and
  their fixtures, the "Demo accounts" sheet on sign-in and the developer tools (`/dev`).
- **Release** (`xcodebuild -configuration Release`): the same fakes, without any of the above.
  Each is required inside `if (__DEV__)`, which Metro removes from a production bundle.
  `apps/app/release-check.sh` exports a production bundle and fails on fixture titles or
  development strings; `pnpm check` runs it. A release build can't sign in until the HTTP account
  service exists: `requestCode` answers that signing in isn't available in this version yet.

## Rules

- `packages/core` imports nothing from the repo and nothing from React or Expo. ESLint enforces it.
- `packages/arxiv` imports only `@readaloud/core`, and runs in Node (the demo build, tests) and in
  React Native (live arXiv imports on the phone).
- Screens reach the backend only through `backend` from `src/backend.ts`.
- One file per concept. No `utils`, `helpers`, `types` or `components` folders, no barrel files.
  Tests sit beside the file they test.
- Platform code sits behind module interfaces. Android isn't built, but nothing in TypeScript
  should assume iOS beyond the module's own folder.
- Demo fixtures load only in development builds and never ship in a release bundle.

## Versions

iPhone only, iOS 26.0 minimum, portrait. Pinned in `pnpm-workspace.yaml` and kept in step with
`../oncesaid` and `../lingercam`: Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6.0,
Node 26, pnpm 10.33. `npx expo install --check` asks for `react-native-safe-area-context` 5.11;
the shared catalog pins 5.10.1, which builds and runs.

## Ports

| Port                       | Use                                        |
| -------------------------- | ------------------------------------------ |
| 8153                       | Metro                                      |
| 8150 to 8152, 8154 to 8159 | Reserved: API, database and storage, later |

The simulator is "Readaloud iPhone 17 Pro" (iOS 26.5). Oncesaid builds on the same Mac: never
use its simulator, its ports (8160 to 8169) or its DerivedData.

## Brand

- **Name:** readaloud is a working name. The display name, bundle id (`app.readaloud`), scheme and
  email-in domain all live in `apps/app/src/brand.ts`, so a rename changes one file. Internal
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
