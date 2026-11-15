# Demo accounts

How to run the first build in the simulator, sign in to the demo accounts and try the reading and
voice experience. Everything here works only in a development build: the demo accounts, their
papers and the developer tools are left out of a release bundle (`apps/app/release-check.sh`
checks this on every `pnpm check`).

## Running the app from a clean checkout

You need macOS with Xcode 26 and the iOS 26.5 simulator runtime, Node 26, pnpm 10.33, CocoaPods
and Maestro (only for the flows).

1. Install the workspace. This also points git at `.githooks/`, whose pre-commit hook runs
   `pnpm check`.

    ```sh
    pnpm install
    ```

2. Create the simulator once, if it doesn't exist yet:

    ```sh
    xcrun simctl create "Readaloud iPhone 17 Pro" \
        com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro \
        com.apple.CoreSimulator.SimRuntime.iOS-26-5
    ```

3. Build, install and launch. `apps/app/ios/` isn't in git, so the first run generates it with
   Expo's prebuild and installs the pods, which takes several minutes. Metro starts on port 8153.

    ```sh
    pnpm --filter app ios
    ```

    Later runs only need Metro, unless native code or a dependency changed:

    ```sh
    pnpm --filter app start
    ```

Use only ports 8150 to 8159 and only this simulator. Oncesaid may be building on the same Mac,
with its own simulator and ports 8160 to 8169.

## Signing in

The sign-in screen of a development build has a dashed line under the form, "Development build ·
Demo accounts", which opens a sheet of the demo accounts. Tapping a row signs in to that account
in one tap. To sign in by hand, enter the account's email,
tap Continue and enter `000000`; in a development build every code is `000000`, and the screen
says so. Any other email creates a new, empty account.

The first sign-in to a demo account seeds it from the fixtures: its folders, papers, progress,
notes and settings, with added and opened times set relative to that moment so the library looks
recent. The fake server keeps the account after you sign out, as a server would, so signing in
again brings back whatever you changed.

Switching without the sign-in screen:

- Settings, then "Developer tools" at the bottom: switch account, set the plan state, clear the
  narration cache, reset everything to the fixtures, simulate being offline or a slow network,
  and see which system voice each of the six voice slots resolved to.
- Deep links, which also work from a terminal:

    ```sh
    xcrun simctl openurl "Readaloud iPhone 17 Pro" "readaloud://dev/researcher"
    xcrun simctl openurl "Readaloud iPhone 17 Pro" "readaloud://dev/maths?reset=1&plan=trial"
    ```

    The account is `researcher`, `systems`, `maths`, `new` or `out` (signs out). `reset=1` starts
    the account fresh from the fixtures, and `plan=` sets `free`, `trial`, `active` or `expired`.
    The Maestro flows use these links.

## What each account holds

| Account    | Email                           | Name          | Plan                   | Voice, speed, theme |
| ---------- | ------------------------------- | ------------- | ---------------------- | ------------------- |
| researcher | `researcher@demo.readaloud.app` | Amara Okafor  | Trial, two days in     | Theo, 1.6x, system  |
| systems    | `systems@demo.readaloud.app`    | Daniel Brandt | Active yearly          | Maren, 2.2x, dark   |
| maths      | `maths@demo.readaloud.app`      | Mei Sato      | Expired three days ago | Priya, 1.2x, light  |
| new        | `new@demo.readaloud.app`        | none          | Free, not onboarded    | Theo, 1x, system    |

**researcher** has two folders, "Reading group, week 9" and "Thesis: related work", and six papers:

| Paper                                          | arXiv      | Folder                | Progress    | Also                                 |
| ---------------------------------------------- | ---------- | --------------------- | ----------- | ------------------------------------ |
| Mamba: Linear-Time Sequence Modeling           | 2312.00752 | Thesis: related work  | 42%         | Favourite, one note                  |
| Attention Is All You Need                      | 1706.03762 | Reading group, week 9 | Finished    |                                      |
| LoRA: Low-Rank Adaptation                      | 2106.09685 | Thesis: related work  | 15%         | "Related Works" section switched off |
| Denoising Diffusion Probabilistic Models       | 2006.11239 | Reading group, week 9 | 68%         | One note                             |
| Training Compute-Optimal Large Language Models | 2203.15556 | Thesis: related work  | Not started |                                      |
| Llama 2: Open Foundation and Fine-Tuned Chat   | 2307.09288 | none                  | 5%          |                                      |

**systems** has "Systems" and "Inference serving", and five papers:

| Paper                                        | arXiv      | Folder            | Progress    | Also                |
| -------------------------------------------- | ---------- | ----------------- | ----------- | ------------------- |
| FlashAttention                               | 2205.14135 | Systems           | Finished    |                     |
| FlashAttention-2                             | 2307.08691 | Systems           | 55%         | An algorithm block  |
| Efficient Memory Management (PagedAttention) | 2309.06180 | Inference serving | 30%         | Favourite, one note |
| ZeRO: Memory Optimizations                   | 1910.02054 | Systems           | Not started |                     |
| Efficiently Scaling Transformer Inference    | 2211.05102 | Inference serving | 80%         |                     |

**maths** has "Convex optimisation" and "Geometry", and four papers on an expired plan, which
shows that papers already in the library stay open while adding another, the locked voices and
speeds over 2x ask for a plan:

| Paper                                             | arXiv        | Folder              | Progress    | Also     |
| ------------------------------------------------- | ------------ | ------------------- | ----------- | -------- |
| Adam: A Method for Stochastic Optimization        | 1412.6980    | Convex optimisation | 60%         | One note |
| Neural Ordinary Differential Equations            | 1806.07366   | Convex optimisation | 25%         |          |
| The entropy formula for the Ricci flow (Perelman) | math/0211159 | Geometry            | 10%         |          |
| Deep Residual Learning for Image Recognition      | 1512.03385   | none                | Not started |          |

**new** has nothing. It starts with onboarding (what you'll listen to, a voice, what to skip, then the
paywall), and shows the empty states.

Every paper is the real arXiv paper: title, authors, abstract and the full text parsed into
sections, sentences, maths, figures, tables, algorithms, citations, footnotes and references, with
a cover rendered from page 1 of the PDF. The fixtures are in `apps/app/fixtures/demo/` (about
11 MB). The papers' licences are recorded in each fixture; most are arXiv's non-exclusive
distribution licence, which is why the fixtures are for development only.

## Rebuilding the fixtures

The accounts and papers are defined in `scripts/demo-manifest.ts`. The build needs `magick`
(ImageMagick) and `pdftoppm` and `pdfinfo` (Poppler), both from Homebrew.

```sh
pnpm demo:build                       # rebuild every paper from the download cache
pnpm demo:build --only 1706.03762     # rebuild one paper
pnpm demo:build --refresh             # download everything again
```

Downloads are cached in `scripts/.cache/` (ignored by git), so a rebuild after a parser change
downloads nothing. Uncached requests wait three seconds between each other, as arXiv asks, so a
full refresh takes a few minutes. The output (`manifest.json`, `index.ts`, and each paper's
`document.json`, `cover.webp` and figures) is committed. After a rebuild, use "Reset to fixtures"
in the developer tools, or a `reset=1` deep link, so the accounts pick up the new papers.

## Things worth trying

The voices are the system's English voices on the simulator, so how they sound says little about
the voices that will ship (that's still open). The premium and enhanced system voices are much
better than the compact defaults; download them in the simulator's Settings, Accessibility, Spoken
Content, Voices, then reopen the voice sheet.

- **Resume and follow along.** As researcher, open Mamba from Home (the Library tab) and press play. It starts at
  the saved sentence; watch the word highlight across sentences, maths and section changes.
- **Maths read aloud.** As maths, play Adam's update rule, Neural ODEs, and Perelman's Ricci flow
  paper, which is dense with notation. Listen for whether the equations are followable.
- **Algorithms and tables.** As systems, FlashAttention-2's algorithm block and the tables in the
  PagedAttention paper are announced rather than read line by line.
- **Speed.** In the speed sheet, try 0.5x, 1.6x, 2.5x and 4x. The pitch stays put and the change is
  immediate. On the maths account anything over 2x opens the paywall.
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
- **Adding.** Add a paper by arXiv link (for example `https://arxiv.org/abs/2401.04088`), which is
  fetched and parsed on the phone; turn on "Slow network" to watch the steps. Paste some text.
  Try a DOI, a web link, a PDF and a scan to see the honest "not in this version yet" messages.
- **Plans.** Switch the plan in the developer tools and open the paywall in each state.
- **Background audio** needs a real iPhone to judge: the simulator has no lock screen controls,
  headphones or phone calls. Those paths are built but haven't been tried on a device yet.
