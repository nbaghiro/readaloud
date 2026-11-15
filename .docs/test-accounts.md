# Test accounts

How to run the API and the app on this Mac, and the accounts to sign in with. The accounts are
regular accounts on the local API, created by its seed script with real arXiv papers, folders,
progress, notes, settings and plans. The app has nothing specific to them: you sign in through the
sign-in screen with an email and a code, as anyone would.

## What you need

macOS with Xcode 26 and the iOS 26.5 simulator runtime, Node 26, pnpm 10.33, CocoaPods, Docker
Desktop, and Maestro for the flows. Use only ports 8150 to 8159 and only the "Readaloud iPhone 17
Pro" simulator. Oncesaid may be building on the same Mac, with its own simulator and ports 8160 to 8169.

## Running the API

```sh
pnpm install
pnpm api
```

`pnpm api` copies `.env.example` to `.env` the first time, starts Postgres (8151) and RustFS, the
S3-compatible storage (8152), in Docker, and runs the API on 8150 with its migrations applied. It
restarts when a file in `apps/api/src` changes. Then, in another terminal:

```sh
pnpm seed
```

The seed creates the four accounts below, or puts them back as they're defined if they exist.
Everything it defines is written again with times relative to now, so libraries look recent;
anything else in those accounts (a folder you made, a paper you added) is deleted with a tombstone,
so a phone that's signed in sees it go. Covers, figures and paper bodies are uploaded to storage
only when they changed, so a run takes about a second. Other accounts aren't touched.

`curl localhost:8150/health` says whether the API reaches the database and storage.

## Running the app

1. Create the simulator once, if it doesn't exist yet:

    ```sh
    xcrun simctl create "Readaloud iPhone 17 Pro" \
        com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro \
        com.apple.CoreSimulator.SimRuntime.iOS-26-5
    ```

2. Build, install and launch. `apps/app/ios/` isn't in git, so the first run generates it and
   installs the pods, which takes several minutes. Metro starts on 8153.

    ```sh
    pnpm --filter app ios
    ```

    Later runs only need Metro, unless native code or a dependency changed:

    ```sh
    pnpm --filter app start
    ```

The app finds the API through `EXPO_PUBLIC_API_URL`. Development builds use
`http://localhost:8150` when it isn't set, which the simulator reaches directly. For a real iPhone
on the same network, use this Mac's LAN address in both places, so the covers and figures load
too: `PUBLIC_API_URL` in `.env` for the API, and `EXPO_PUBLIC_API_URL` when starting Metro, for
example `EXPO_PUBLIC_API_URL=http://192.168.1.20:8150 pnpm --filter app start`.

## Signing in

Enter the account's email, tap Continue and type the code. The four accounts are listed in
`REVIEW_EMAILS` in `.env`, so they take the fixed `REVIEW_CODE`, `246810`, and no email is sent.
The same setting gives App Review its login in production. Any other email creates a new, empty
account; locally its code is written to the API's log, on a line like
`{"message":"email (development transport)", "subject":"123456 is your readaloud code", ...}`.

| Email                       | Name          | Plan                   | Voice, speed, theme |
| --------------------------- | ------------- | ---------------------- | ------------------- |
| `amara.okafor@example.org`  | Amara Okafor  | Trial, two days in     | Theo, 1.6x, system  |
| `daniel.brandt@example.org` | Daniel Brandt | Active yearly          | Maren, 2.2x, dark   |
| `mei.sato@example.org`      | Mei Sato      | Expired three days ago | Priya, 1.2x, light  |
| `leo.martin@example.org`    | none          | Free, not onboarded    | Theo, 1x, system    |

The plans are the server's entitlement mirror, stored with each account. Without a RevenueCat key
the app reads the plan from the API, and the paywall's purchase goes to a development stand-in for
the store (`POST /v1/entitlement/dev-purchase`, only with `DEV_ROUTES=1`): the first purchase starts
the trial and a later one a paid year or month. To try another plan state, sign in to the account
that has it, or run `pnpm seed` to put the plans back.

**Amara** has two folders, "Reading group, week 9" and "Thesis: related work", and six papers:

| Paper                                          | arXiv      | Folder                | Progress    | Also                                 |
| ---------------------------------------------- | ---------- | --------------------- | ----------- | ------------------------------------ |
| Mamba: Linear-Time Sequence Modeling           | 2312.00752 | Thesis: related work  | 42%         | Favourite, one note                  |
| Attention Is All You Need                      | 1706.03762 | Reading group, week 9 | Finished    |                                      |
| LoRA: Low-Rank Adaptation                      | 2106.09685 | Thesis: related work  | 15%         | "Related Works" section switched off |
| Denoising Diffusion Probabilistic Models       | 2006.11239 | Reading group, week 9 | 68%         | One note                             |
| Training Compute-Optimal Large Language Models | 2203.15556 | Thesis: related work  | Not started |                                      |
| Llama 2: Open Foundation and Fine-Tuned Chat   | 2307.09288 | none                  | 5%          |                                      |

**Daniel** has "Systems" and "Inference serving", and five papers:

| Paper                                        | arXiv      | Folder            | Progress    | Also                |
| -------------------------------------------- | ---------- | ----------------- | ----------- | ------------------- |
| FlashAttention                               | 2205.14135 | Systems           | Finished    |                     |
| FlashAttention-2                             | 2307.08691 | Systems           | 55%         | An algorithm block  |
| Efficient Memory Management (PagedAttention) | 2309.06180 | Inference serving | 30%         | Favourite, one note |
| ZeRO: Memory Optimizations                   | 1910.02054 | Systems           | Not started |                     |
| Efficiently Scaling Transformer Inference    | 2211.05102 | Inference serving | 80%         |                     |

**Mei** has "Convex optimisation" and "Geometry", and four papers on an expired plan, which shows
that papers already in the library stay open while adding another, the locked voices and speeds
over 2x ask for a plan:

| Paper                                             | arXiv        | Folder              | Progress    | Also     |
| ------------------------------------------------- | ------------ | ------------------- | ----------- | -------- |
| Adam: A Method for Stochastic Optimization        | 1412.6980    | Convex optimisation | 60%         | One note |
| Neural Ordinary Differential Equations            | 1806.07366   | Convex optimisation | 25%         |          |
| The entropy formula for the Ricci flow (Perelman) | math/0211159 | Geometry            | 10%         |          |
| Deep Residual Learning for Image Recognition      | 1512.03385   | none                | Not started |          |

**Leo** has nothing. He starts with onboarding (what you'll listen to, a voice, what to skip, then
the paywall), and shows the empty states.

Each account gets suggestions from the API, ranked from its own library: Amara's lean to language
models in cs.CL and cs.LG, Daniel's to cs.LG (categories can't tell systems papers apart yet), and
Mei's mix cs.LG with Perelman's other Ricci flow papers. Leo's empty library gets one well-known paper per
field, or overviews first if he picks textbooks or technical articles in onboarding. The seed
clears every account's suggestion history, so dismissed and added suggestions come back.

Every paper is the real arXiv paper: title, authors, abstract and the full text parsed into
sections, sentences, maths, figures, tables, algorithms, citations, footnotes and references, with
a cover rendered from page 1 of the PDF. The parsed papers are in `apps/api/papers/` (about 11 MB).
Each paper's licence is recorded in it; most are arXiv's non-exclusive distribution licence, which
lets the people who added a paper read it but isn't a licence to serve it to anyone else. These
papers are for the test accounts and local development only.

## Rebuilding the papers

The accounts and their papers are defined in `apps/api/src/test-accounts.ts`. The build needs
`magick` (ImageMagick), `pdftoppm` and `pdfinfo` (Poppler) and `rsvg-convert` (librsvg), all from
Homebrew.

```sh
pnpm papers:build                       # rebuild every paper from the download cache
pnpm papers:build --only 1706.03762     # rebuild one paper
pnpm papers:build --refresh             # download everything again
```

Downloads are cached in `apps/api/tools/.cache/` (ignored by git), so a rebuild after a parser
change downloads nothing. Uncached requests wait three seconds between each other, as arXiv asks,
so a full refresh takes a few minutes. The output (`manifest.json`, and each paper's
`document.json`, `cover.webp` and figures) is committed. Run `pnpm seed` afterwards to store the
new papers.

## The Maestro flows

With the API, Metro and the simulator running:

```sh
pnpm flows                        # every flow
pnpm flows flows/amara            # one folder
pnpm flows flows/sign-in/code.yaml
```

`apps/app/flows/run.sh` runs `pnpm seed` before each flow, then the flow launches the app with its
data cleared and signs in through the sign-in screen with the account's email and the fixed code.
Output goes to `.scratchpad/qa/flows/`. `sh .docs/design/flow/shots.sh` recaptures the screen
gallery the same way.

## Developer tools

Development builds have "Developer tools" at the bottom of Settings. They don't touch accounts or
data on the server:

- **Simulate offline** and **Slow network** make every API call, and fetching from arXiv, fail as
  they would without a connection or take 1.5 to 3 seconds.
- **Clear narration cache** deletes the rendered audio on the phone.
- **Narration check** and **Merge checks** render a sample with the best English voice, narrate a
  paper, add one from arXiv and show what the current plan allows.
- **Voices** lists the system voice each of the six voice slots resolved to.

On a simulator without a camera, Scan pages photographs one of three sample pages (page 1 of three
CC BY 4.0 papers, in `apps/app/assets/dev/`). Like the developer tools, they're left out of a
release bundle; `apps/app/release-check.sh` checks it on every `pnpm check`.

## Things worth trying

The voices are the system's English voices on the simulator, so how they sound says little about
the voices that will ship (that's still open). The premium and enhanced system voices are much
better than the compact defaults; download them in the simulator's Settings, Accessibility, Spoken
Content, Voices, then reopen the voice sheet.

- **Resume and follow along.** As Amara, open Mamba from Home and press play. It starts at the
  saved sentence; watch the word highlight across sentences, maths and section changes.
- **Maths read aloud.** As Mei, play Adam's update rule, Neural ODEs, and Perelman's Ricci flow
  paper, which is dense with notation. Listen for whether the equations are followable.
- **Algorithms and tables.** As Daniel, FlashAttention-2's algorithm block and the tables in the
  PagedAttention paper are announced rather than read line by line.
- **Speed.** In the speed sheet, try 0.5x, 1.6x, 2.5x and 4x. The pitch stays put and the change is
  immediate. As Mei, anything over 2x opens the paywall.
- **Skips.** In Settings, turn citations, footnotes, captions and references on and off, then go
  back to a paper. Citations change the spoken words, so the section is rendered again from the
  current sentence; the others take effect without a new render.
- **Sections.** In the sections sheet, switch off a section part-way through listening. LoRA
  already has one switched off and shows the collapsed "is skipped" line in the reader.
- **Display.** Try each reading font, sizes and line spacing in the display sheet, in light and
  dark. Check the justified text and the running head.
- **Notes.** Hold a sentence in the reader to save a note, then open the notes from the player.
- **Mini player.** Start a paper, go to Home, Discover, Folders and Settings, and pause and resume
  from the mini player.
- **Suggestions.** As Leo, finish onboarding and add a suggestion with its plus, dismiss another,
  and open "All suggestions" to see why each was picked. Collapse Continue and Suggestions from
  their heads; they stay collapsed for that account on this phone.
- **Adding.** Add a paper by arXiv link (for example `https://arxiv.org/abs/2401.04088`), which is
  fetched and parsed on the phone and then stored by the API; turn on "Slow network" to watch the
  steps. Paste some text. Try a DOI, a web link, a PDF and a scan to see the honest "not in this
  version yet" messages.
- **Two phones, one account.** Sign in to the same account on the simulator and a real iPhone:
  folders, progress, notes and settings sync through the API.
- **Plans.** Open the paywall as each account to see each plan state.
- **Background audio** needs a real iPhone to judge: the simulator has no lock screen controls,
  headphones or phone calls. Those paths are built but haven't been tried on a device yet.
