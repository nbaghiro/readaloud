# Plan: v1

The contracts every builder of the first build follows. The product and the design are decided
(`decisions.md`, `design-system.md`, `.scratchpad/index.html`); this file says how the app is put
together, what each piece promises the others and who owns which file. If something here turns out
to be wrong, fix it here first, in the same commit as the code, so the next builder reads the
truth. Where a contract file in code and this document disagree, the code is the contract and this
document is updated to match.

## Goal and scope

The goal of this build is the whole mobile app running on the simulator, signed in to test
accounts full of real papers, so the reading and voice experience can be tried and refined. The
first version ran on fakes in the app; the API in `apps/api` now replaces them for account, library
sync, document bodies, the plan's entitlement mirror and email-in (decided 15 November 2026).

- iPhone only, iOS 26.0 minimum, portrait. Android comes later behind the same module interfaces;
  nothing for Android is built and `app.config.ts` lists only `ios`.
- Each server concern is a TypeScript interface in `packages/core`, implemented in the app and
  chosen in `apps/app/src/backend.ts`: over HTTP to the API, or on the phone for ingest, narration
  and voices. The app has nothing specific to any account; test accounts are regular accounts that
  `pnpm seed` creates on the API.
- Narration is on the device: the `narrate` module renders each section with
  `AVSpeechSynthesizer` into cached audio with word timings, the same shape a cloud voice will
  return later.
- Nothing in user-facing copy pretends a server exists. A source that needs the server ends in an
  honest "not available yet" state.
- The name is a placeholder. The display name and bundle id live in `apps/app/src/brand.ts`, and
  the email-in domain is the API's `EMAIL_IN_DOMAIN`.
- Voices are an open decision. The six slots from the design map to the best English system voices
  on the phone for now (see "Voices"). The app doesn't mention that; this document does.

## What exists now

The first build is complete on `build/v1`: every screen in the design's `GRID`, the API for
account, library sync, documents, the entitlement mirror and email-in, the `narrate` module, the
four test accounts with fifteen real arXiv papers, and Maestro flows that sign in to each account
through the sign-in screen. `pnpm check` and the 17 flows pass. The builder notes below record how
it got there and what's still open. `.docs/backend-contracts.md` says what each service does now
and what's left, and `.docs/test-accounts.md` says how to run the API and the app and which accounts
to sign in with.

The setup step's stand-ins, `src/placeholder.tsx` and `src/not-built.ts`, are gone now that every
screen and service exists.

## Conventions

- Ids are ULIDs made on the phone (`src/ids.ts`, `ulid` with `expo-crypto` randomness). Document
  model ids inside a parsed document are deterministic instead (see the model).
- Times are milliseconds since 1970 (`number`). Durations are milliseconds unless a name says
  otherwise.
- Every synced or stored row has `createdAt`, `updatedAt` and `deletedAt` (a tombstone, null while
  alive).
- Services reject only with `ServiceError` (`packages/core/src/service-error.ts`). Its `message`
  may be shown as is, so it's written for the person using the app.
- File arguments to native code are absolute paths, not `file://` URIs.
- Hooks that read the database use `useSyncExternalStore` over a small store; no state library.
- Copy comes from `.scratchpad/index.html` word for word, except where this document lists a
  change. New copy follows `~/.claude/writing-voice.md`.

## The document model

`packages/core/src/document.ts` is the contract. Every source (arXiv HTML, pasted text, and later
PDFs and scans) is parsed into it.

- **Document:** title, `shortTitle` (the running head), authors, `byline`, published date,
  abstract, `source` (with the arXiv id, HTML URL, licence and categories for arXiv), `pageCount`,
  `cover`, `sections`, `footnotes`, `references`.
- **Section:** a top-level section only (`kind` abstract, body, acknowledgements or appendix), with
  `number`, `title`, `short` (the label under the section strip), a `heading` sentence and
  `blocks`. Deeper levels are `heading` blocks inside it, so choosing sections stays one level.
  The reference list is not a section; it's `document.references`.
- **Blocks:** `paragraph` (sentences), `heading` (2.1 Routing), `equation` (TeX, number, one
  sentence whose `spoken` is the equation in words), `figure` (label, image, caption sentences),
  `table` (cells as spans, caption, an announcement sentence), `algorithm` (label, title, lines,
  an optional `layout` with each line's spans and nesting depth, announcement), `code` (lines, announcement), `list` (items of sentences).
- **Sentence:** `id`, `role` (body, heading, caption, footnote, reference, pageHeader), `spans`,
  and an optional `spoken` that replaces the spoken text derived from spans.
- **Spans:** text, emphasis, code, link, `math` (TeX, read with `texToSpeech`), `citation` (shown
  text, reference ids and how it's read when citations aren't skipped), `footnoteMark` (never
  read).
- **Ids:** sections `S<n>`, blocks `S<n>.B<m>` (a float's second and later captioned panels add a
  letter, `S<n>.B<m>b`, so the blocks after them keep their numbers), sentences `S<n>.B<m>.<k>`;
  heading sentences use `S<n>.H`, caption sentences `S<n>.B<m>.C<k>`, footnotes `F<n>`, references
  `R<n>`. They're stable for one parse. Progress, notes and the narration cache point at them, so a
  parser change that renumbers them raises `DOCUMENT_MODEL_VERSION`; a document with an older
  version is parsed again from its source when opened, and progress maps by section and fraction.
- **Shown versus spoken:** spans are what's drawn. The speech functions below derive what's read
  from the same spans, and return a map from every spoken word back to the span and word it came
  from, so the word being spoken is always the one highlighted. Equations, algorithms, code and
  tables carry their own spoken text: an equation is read in words, the others are announced
  ("Algorithm 1, routed attention, four lines.").

### Pure functions in core

The core builder writes these, each in its own file with tests beside it. Signatures may grow; keep
this list in step.

| File                   | Exports                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `skip.ts`              | `DEFAULT_SKIPS`, `isSkipped(sentence, skips): boolean`                                                                                                           |
| `fields.ts`            | `FIELDS` (onboarding's ten arXiv fields and their categories), `knownFields`, `fieldCategories(ids)`, `fieldsPhrase(ids)`                                        |
| `first-papers.ts`      | `FIRST_PAPERS` (verified arXiv papers tagged by field), `SAMPLE_ARXIV_ID`, `firstPapers(fields, count)`: the sample's paper, then matches in editorial order     |
| `sections.ts`          | `defaultSelection(doc): SectionSelection` (all on), `toggleSection(selection, id)` (never leaves none on), `selectedSections(doc, selection)`                    |
| `reading-order.ts`     | `readingOrder(doc, selection, skips): SentenceRef[]`, `nextSentence`, `previousSentence`, `nextSection`, `previousSection`, `firstSentenceOf(doc, sectionId)`    |
| `speech.ts`            | `SPEECH_VERSION`, `spokenSentence(sentence, skips): { text, words: SpokenWord[] }` where `SpokenWord` has its range in `text` and its source span and word index |
| `tex-speech.ts`        | `texToSpeech(tex): string`                                                                                                                                       |
| `tex-display.ts`       | `texToRuns(tex): MathRun[]` (`{ text, italic, script: "sub" \| "sup" \| null }`) for drawing maths with fonts, and `isSimpleTex(tex)`                            |
| `sentences.ts`         | `splitSentences(text): string[]`, aware of "et al.", "e.g.", "i.e.", "Fig.", "Eq.", "Sec.", initials, decimals and numbered lists                                |
| `paste.ts`             | `documentFromText(text, options: { id, title? }): Document`                                                                                                      |
| `timing.ts`            | `WORDS_PER_MINUTE = 165`, `minutes(words, speed, wpm?)`, `formatClock(ms)` ("0:42"), `finishTime(now, msLeft)`                                                   |
| `progress.ts`          | `wordsBefore(doc, at, selection, skips)`, `progressFraction(...)`, `sectionWords(doc, sectionId, skips)`, `sentenceNumber(...)` ("sentence 9 of 23")             |
| `page-estimate.ts`     | `estimatePage(fraction, pageCount): number` (the running head and "page 4 of 14")                                                                                |
| `stats.ts`             | `documentStats(doc): IngestFindings` ("Found 6 sections, 1 equation, ...") and `findingsSentence(findings): string`                                              |
| `narration-version.ts` | `settingsVersion({ speechVersion, citations, engineVoiceId }): string`, a short stable hash                                                                      |
| `plan.ts`              | `effectiveState(entitlement, now)`, `capabilities(state)`, `canAddDocument(state, count)`, `canUseVoice`, `maxSpeed`, `trialTimeline(startedAt, trialDays)`      |
| `email-address.ts`     | `forwardingLocalPart(accountId, name): string` ("amara.k4p9")                                                                                                    |
| `roman.ts`             | `roman(n): string` for the folder list (I, II, III)                                                                                                              |

**Skip rules.** `SkipSettings` has `citations`, `footnotes`, `references`, `captions` and
`headers`, all on by default, matching the five rows in the design. A sentence is skipped when its
role's switch is on: `caption` by `captions`, `footnote` by `footnotes`, `reference` by
`references`, `pageHeader` by `headers`. Citations are spans, not sentences: with `citations` on
they're dropped from the spoken text (and the punctuation around them tidied, as the design's demo
does); with it off they're read as their `spoken` text ("Arora and Lin, 2023"). Footnote markers
are never read. With `footnotes` off, a footnote is read after the paragraph that marks it. With
`captions` off, a caption is read where the figure sits. With `references` off, the reference list
is read after the last selected section. Headings are read ("Section 2, Method."), equations in
words, and algorithms, code and tables are announced, whatever the skips.

**Section selection** is per document, kept in its progress record. Turning a section off removes
its sentences from the reading order; the reader collapses it to "Method is skipped. Tap to
include it." At least one section stays on, as in the design.

**Maths in words.** `texToSpeech` turns the TeX in arXiv's `alttext` into English a listener can
follow. It must handle, with tests for each:

- Greek letters, upper and lower case, and variants (`\varepsilon` reads "epsilon").
- Subscripts and superscripts: `x_i` "x sub i", `x^2` "x squared", `x^3` "x cubed", `x^n` "x to the
  n", `x_{t-1}` "x sub t minus 1", `W^\top` and `K^T` "W transpose", `x^{-1}` "x inverse",
  `\hat{x}` "x hat", `\bar{x}` "x bar", `\tilde{x}` "x tilde", `x'` "x prime".
- Fractions: `\frac{a}{b}` "a over b", and "the fraction a plus b, over c" when either side has
  more than one term. `\sqrt{d}` "the square root of d", `\sqrt[3]{x}` "the cube root of x".
- Sums, products and integrals with limits: `\sum_{i=1}^{n} x_i` "the sum from i equals 1 to n of
  x sub i", `\prod`, `\int_0^1 f(x)\,dx` "the integral from 0 to 1 of f of x, d x", `\lim_{x \to
0}`, `\max_\theta`, `\arg\min`.
- Operators and relations: `= \neq < > \leq \geq \approx \sim \propto \in \notin \subset \cup \cap
\to \mapsto \Rightarrow \iff \pm \times \cdot \circ \otimes \nabla \partial \infty`, `\mathbb{E}`
  "the expectation", `\mathbb{R}^d` "R d", `\log`, `\exp`, `\sin`, norms `\|x\|_2` "the 2 norm of
  x", absolute value, `\mathcal{O}(n^2)` and `O(n^2)` "O of n squared", function application
  `f(x)` "f of x", `\text{softmax}` and `\operatorname{...}` read as words.
- Grouping noise is dropped: `\left`, `\right`, `\,`, `\;`, `\mathrm`, `\mathbf`, `\boldsymbol`,
  `\displaystyle`, `&`, `\\`.
- Anything it can't read becomes "an equation" plus its number when it has one, never raw TeX
  read letter by letter. `texToSpeech` never throws.

The design's own example is a test: `softmax(QK_b^\top/\sqrt{d})V_b` reads "softmax of Q K sub b
transpose, over the square root of d, times V sub b" (the design wording, "Q K b transpose", is a
shortened mock-up; read the sub).

## Backend services

Each interface file in `packages/core/src/` is the contract; read it for the full types. All
methods are async and reject with `ServiceError`. The HTTP services share `src/api.ts`, which finds
the API through `EXPO_PUBLIC_API_URL` (`http://localhost:8150` in development builds), sends the
session token, maps the API's `{ code, message, retryAfter }` errors into `ServiceError`s, and
applies the dev tools' "Simulate offline" (every call rejects with `network`, "You're offline.
Check your connection and try again.") and "Slow network" (1.5 to 3 seconds per call). What the API
does for each service is in `.docs/backend-contracts.md`.

### Account (`account.ts`, over HTTP in `src/http-account.ts`)

| Method                    | Returns         | Errors                                                          |
| ------------------------- | --------------- | --------------------------------------------------------------- |
| `requestCode(email)`      | `CodeRequest`   | `invalid` (not an email), `rate_limited` (within 30 s)          |
| `verifyCode(email, code)` | `Session`       | `invalid` (wrong code; five tries per code), `expired` (10 min) |
| `currentSession()`        | `Session\|null` | none; reads the phone only                                      |
| `getAccount()`            | `Account`       | `unauthorized`                                                  |
| `updateAccount({ name })` | `Account`       | `unauthorized`, `invalid`                                       |
| `signOut()`               | `void`          | none                                                            |
| `deleteAccount()`         | `void`          | `unauthorized`                                                  |

Email and a six digit code, as LingerCam signs in. The API emails the code, or writes it to its log
locally; emails listed in its `REVIEW_EMAILS` take the fixed `REVIEW_CODE` instead, which is how the
test accounts and App Review sign in. The session (an opaque token) is kept in the app database.

### Library sync (`library-sync.ts`, over HTTP in `src/http-library-sync.ts`)

The app reads and writes its own SQLite copy of the library, so every screen works from local
data, and `src/sync.ts` keeps it in step with the service.

- `pull(cursor)` returns records changed since the cursor (all of them for null), at most 200 a
  page, with `more` when there's another page. `push(records)` stores them last-writer-wins by
  `updatedAt` and returns the ids it rejected because it kept a newer version. A pushed item only
  changes `folderId` and `favourite`; the server owns the rest of it (title, cover, categories and
  so on), so a stale copy on the phone never overwrites what the server filled in after ingest.
  Times are the phone's clock, so two phones editing the same favourite or folder settle on the
  later clock; a server version per record would replace this if that matters.
- When a cursor can't be used any more (deletions compacted, an account restored), `pull` rejects
  with `conflict`. The app then pulls everything from a null cursor and removes local rows the
  service no longer has, keeping edits it hasn't pushed.
- Record kinds: `item` (a library row: title, byline, source, folder, cover, spoken word count,
  added time, favourite, arXiv categories and `bodyRevision`), `folder`, `progress` (current sentence, fraction, listened time, the
  section selection, last opened, finished), `note`, and one `settings` record per account (reading
  font, size, line spacing, highlight, theme, skips, speed, voice, fields, onboarded).
- `getDocument(id, { modelVersion })` returns the full parsed `Document` in the model version the
  app reads, or rejects with `needs_update` when the server can't serve it. Bodies aren't records
  because they're large; the app saves each one as
  `library/<accountId>/<documentId>/document.json` in the document directory the first time it's
  opened, with the item's `bodyRevision`, and fetches it again when the revision changes.
- Errors: `unauthorized`, `network`, `not_found` (a document deleted elsewhere), `needs_update`,
  and `conflict` from `pull`.

The API keeps records with a per-account sequence number; the cursor is the last sequence number
the app has seen. `src/sync.ts` pulls after sign-in (all pages before Home
shows), on returning to the foreground and every five minutes; it pushes local rows whose
`updatedAt` is later than `syncedAt`, two seconds after the last change and on going to the
background. A rejected record is replaced by the next pull.

### Ingest (`ingest.ts`, on the phone in `src/device-ingest.ts`)

Every source goes through `start(input)`, which validates and returns a job; `watch(jobId,
listener)` reports each change until the job ends; `get`, `list`, `cancel` and `retry` do what they
say. A job has named steps with timings (the Processing screen draws them), a progress fraction,
and ends `done` (with `documentId` and `findings` for "Choose what to hear"), `failed` or
`needs_server` (with a message), or `cancelled`. Jobs run in the app process and are kept in memory
and in the app's `ingest_jobs` table; a job running when the app quits is reported as failed
afterwards.

What happens to each input:

| Input                         | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| arXiv id, link or arXiv DOI   | Fetched live on the phone. Metadata from `export.arxiv.org/api/query?id_list=` (title, authors, dates, categories) and the licence from arXiv's OAI-PMH record. Full text from `arxiv.org/html/<id>`, falling back to `ar5iv.labs.arxiv.org/html/<id>` when there's no HTML or it parses to under 500 words. Parsed by `packages/arxiv`. Figures stay remote (`https://` image refs). No PDF cover on the phone: the app draws a title page instead. Steps: "Downloading the paper", "Reading the text", "Finding sections and equations", "Marking citations and references", each timed for real. |
| Pasted text                   | `documentFromText` on the phone. A first short line becomes the title; otherwise "Pasted text, 13 Nov". Steps: "Reading the text", "Finding sections", with no download step.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Other DOI                     | `needs_server`: "Papers by DOI can't be added in this version yet. If it's on arXiv, paste its arXiv link instead."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Other web link                | `needs_server`: "Web pages can't be added in this version yet. You can paste the article's text instead."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PDF upload                    | `needs_server`: "PDFs can't be read in this version yet. If the paper is on arXiv, paste its arXiv link instead."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Scan                          | `needs_server`: "Scanned pages can't be read in this version yet. You can add a paper by its arXiv link, or paste its text."                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Zotero, Google Drive, Dropbox | The screen doesn't start a job; it shows the same `needs_server` style message: "Zotero can't be connected in this version yet." (and likewise).                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Errors from `start`: `invalid` ("That doesn't look like an arXiv link, a DOI or a web address.")
and `plan_limit` when the plan's document limit is reached (the screen opens the paywall). From a
running arXiv job: `not_found` ("arXiv has no paper with that ID."), `network` ("The paper couldn't
be downloaded. Check your connection and try again.") and a parse failure ("This paper's HTML
couldn't be read. You can try again, or paste the text instead."). The parsed document goes to
`POST /v1/documents`, which checks the plan again, stores the body and adds the `item` record, so
the paper reaches the library through the next pull, as it would from server-side ingest.

### Narration (`narration.ts`, device implementation in `src/narration-device.ts`)

`render(request)` returns `NarrationAudio`: an audio file and the start and end of every utterance
and word. `cached(request)` returns the cached copy or null without rendering; `cancel`, `stats`
and `clear` manage the cache. The device implementation calls the `narrate` module and records
each render in the `narration_cache` table.

- **Key:** `documentId/sectionId/voiceId/settingsVersion`, from `narrationKey` in core.
  `settingsVersion` hashes `SPEECH_VERSION`, the citations switch (the only skip that changes a
  sentence's words) and the resolved engine voice id. Speed isn't part of it: rate is applied at
  playback. A section longer than 60 utterances is rendered in parts of up to 60, each with
  `#<part>` appended to the section id in its key, so the first audio is ready quickly.
- **What's rendered:** every sentence of the section in reading order, including captions and
  footnotes, so switching those skips needs no new render; playback skips their time ranges. The
  reference list is rendered as its own item, only when it's being read.
- **Cache layout:** `<Caches>/narration/<documentId>/<sectionId>/<voiceId>/<settingsVersion>/`
  holding `audio.m4a` and `timings.json`. The cache is kept under 1 GB by removing the sections
  played longest ago. Clearing it is safe at any time; it's in the dev tools.
- **Pauses:** 250 ms after a sentence, 500 ms after a paragraph, 800 ms after a heading.

### Voices (`voices.ts`, device implementation in `src/voices-device.ts`)

`list()` returns six slots. `src/voice-slots.ts` holds the slot table: the design's names and a
preferred locale and gender for each. Each slot resolves to the best installed English system voice
with `Narrate.listVoices()`:

1. same locale and gender, highest quality first (premium, enhanced, default);
2. same locale, any gender;
3. another English locale not used by an earlier slot.

| Slot  | Name  | Preferred locale | Gender | Note                                                                 |
| ----- | ----- | ---------------- | ------ | -------------------------------------------------------------------- |
| theo  | Theo  | en-GB            | male   |                                                                      |
| maren | Maren | en-US            | female |                                                                      |
| priya | Priya | en-IN            | female |                                                                      |
| kofi  | Kofi  | en-ZA            | male   | iOS has no Ghanaian English voice, so the design's en-GH slot moves. |
| ada   | Ada   | en-US            | female | A second US voice, different from Maren's.                           |
| lin   | Lin   | en-AU            | female |                                                                      |

The `accent` shown under each name describes the voice that actually plays ("South African
English"), and the design's tone words ("low, measured") are dropped until a voice choice confirms
them. The voice sheet's chips filter by the resolved locales. `sample(voiceId)` renders one fixed
sentence ("Each query attends only to the blocks a router selects.") to the cache and returns its
path; the sheet plays it with `Narrate.playSample`. A slot with no voice installed shows as
unavailable with "Download more voices in Settings, Accessibility, Spoken Content." The premium
system voices are downloads the person chooses; the app can't install them.

**Open decision:** which voices ship. Cloud voices would replace the device implementation behind
the same `NarrationService` and `VoicesService`, and the slots would map to them.

### Purchases (`purchases.ts`, `src/purchases-revenuecat.ts` and `src/purchases-stub.ts`)

`backend.ts` picks RevenueCat when `EXPO_PUBLIC_REVENUECAT_IOS_KEY` is set and the stub otherwise.

- `identify(accountId)` after sign-in (RevenueCat `logIn`) and `identify(null)` on sign-out
  (`logOut`). `entitlement()` returns the state (free, trial, active, expired), product, expiry,
  renewal and trial start. `offers()` returns the monthly and yearly offers with localised prices.
  `buy`, `restore`, `manageUrl()` (the App Store subscriptions page) and `onChange`.
- RevenueCat: entitlement `full`, offering `default` with `$rc_monthly` and `$rc_annual`, each with
  a 7 day free trial as an introductory offer. A trial is an active entitlement with period type
  `TRIAL`; expired means the entitlement was active before and isn't now.
- The stub reads the plan from the API's entitlement mirror (`GET /v1/entitlement`), which the
  seed sets for each test account. Prices are the design's placeholders, `$59.99` a year (`$5.00 a month`) and `$9.99` a month,
  with `placeholder: true`, so the paywall says under the plans that the prices are examples and
  that nothing is charged. `buy` goes to the API's development stand-in for the store
  (`POST /v1/entitlement/dev-purchase`), which starts a 7 day trial the first time and a paid period
  after that; `restore` returns the current state.
- Errors: `cancelled` is never thrown for a cancelled purchase (it resolves unchanged); `network`,
  and `unknown` with the store's message.

### Email-in (`email-in.ts`, over HTTP in `src/http-email-in.ts`)

`getAddress()` returns the account's forwarding address, `<local part>@<EMAIL_IN_DOMAIN>` (the
API's setting, a placeholder for now),
with the local part from `forwardingLocalPart` ("amara.k4p9"), the allowed senders (the account's
email) and `receiving: false`. `rotate()` makes a new local part. Nothing receives mail yet, so the
sheet says so (see the copy changes).

## The narrate module

Swift, iOS only, Expo Modules API, in `apps/app/modules/narrate/`. `narrate.ts` is the contract;
the native side implements exactly what it declares. Pod and JavaScript module are both named
`Narrate`; the pod targets iOS 26.0 with Swift 5 language mode.

```ts
listVoices(): Promise<SystemVoice[]>;
renderSection(options: { key; directory; voice; utterances: { id; text; pauseAfterMs }[] }): Promise<RenderedSection>;
cancelRender(key: string): Promise<void>;
load(options: { queue: QueueItem[]; start: { key; utteranceId }; rate; nowPlaying; autoplay }): Promise<void>;
append(items: QueueItem[]): Promise<void>;
setSkips(key: string, skip: string[]): Promise<void>;
play(); pause(); stop();
seek(target: { key; utteranceId }): Promise<void>;
step(unit: "sentence" | "section", delta: number): Promise<void>;
setRate(rate: number): Promise<void>; // 0.5 to 4
setNowPlaying(meta: { title; artist; artworkFile }): Promise<void>;
getStatus(): PlayerStatus;
playSample(audioFile: string); stopSample();
// events: renderProgress, state, utterance, word, progress, itemChange, remote, interruption, route, error
```

How it works:

- **Rendering.** One `AVSpeechSynthesizer` per render. Each utterance is an `AVSpeechUtterance`
  with the slot's voice at the default rate, written with `write(_:toBufferCallback:
toMarkerCallback:)`. Buffers are converted to 22.05 kHz mono and appended to one
  `AVAudioFile` with AAC settings (`audio.m4a`, 48 kbps); the pause after each utterance is written
  as silence. Word markers (`AVSpeechSynthesisMarker`, mark `.word`) give each word's sample offset
  and its character range in the utterance; utterance start and end come from the running sample
  count. `timings.json` holds the `UtteranceTiming[]` from core. `renderProgress` fires after each
  utterance. A cancelled or failed render deletes its folder.
- **Playback.** `AVAudioEngine` with an `AVAudioPlayerNode` into an `AVAudioUnitTimePitch`, so the
  rate goes from 0.5 to 4 with the pitch kept and changes apply without a gap. Each queue item is
  scheduled as segments that leave out the time ranges of its `skip` utterances. Each queue item
  carries its `utterances` (the `NarrationAudio.utterances` the narration service returned), so
  the player never reads a timings file and a cloud voice plays the same way. The module emits `utterance` and `word` as playback crosses their start
  times (from the player node's sample time), and `progress` about four times a second.
- **Queue.** Items play in order across sections; `append` adds items while playing, so JavaScript
  can render the next section while the current one plays. `step("sentence", ±1)` and
  `step("section", ±1)` move within and across items, skipping skipped utterances. Back by one
  sentence more than 1.5 seconds into the current one restarts it.
- **Audio session.** `.playback`, mode `.spokenAudio`, route-sharing policy `.longFormAudio`,
  activated on `load` and deactivated on `stop`. `UIBackgroundModes` includes `audio` (already in
  `app.config.ts`), so playback continues with the screen locked.
- **Now Playing and remote commands.** `MPNowPlayingInfoCenter` gets the title, byline (artist),
  section title (album title), cover artwork, elapsed time and duration of the current item, and
  the rate. `MPRemoteCommandCenter`: play, pause, toggle, next track (next sentence), previous track
  (previous sentence), change playback position (seek within the current item) and change playback
  rate (0.75, 1, 1.25, 1.5, 2, 3). Headphone double and triple presses arrive as next and previous
  track. Each command is carried out natively and then reported as a `remote` event. A play
  after the queue has played to its end isn't carried out: it's reported with `atEnd: true`, and
  JavaScript either waits for the next part or starts the paper over. Now Playing's elapsed time
  and duration cover the whole section, from each item's `sectionOffsetMs` and `sectionMs`
  (estimated from word counts), though only a few parts are queued at a time; a lock screen scrub
  lands inside the queued audio.
- **Interruptions.** On an interruption that begins (a call, Siri, another app's audio), playback
  pauses with reason `interruption`. When it ends with `shouldResume`, playback resumes; otherwise
  it stays paused. A media services reset rebuilds the engine and reloads the queue at the current
  utterance.
- **Route changes.** When the old output goes away (headphones unplugged, AirPods out), playback
  pauses with reason `routeChange`, as Apple's guidelines ask. A new device doesn't start playback.
- **Samples.** `playSample` pauses the queue and plays the file with its own player node; the
  queue stays paused afterwards.

JavaScript side, `src/playback.ts` (the playback builder): a store with the current document,
sentence, word, state, rate and time left. Opening a document and pressing play renders the current
section (or its first part) if it isn't cached, loads it starting at the progress sentence, and
renders the next selected section in the background and appends it. Toggling a section rebuilds the
queue at the current sentence. Changing caption, footnote or reference skips calls `setSkips`.
Changing the citations skip or the voice changes the key: the current section is rendered again and
playback continues from the current sentence. Progress is saved on every sentence change (at most
once every two seconds) and on pause. Words per minute for time estimates are measured from each
voice's first render (spoken words over audio time) and stored in settings, with 165 until then.

## Local database

`expo-sqlite`, one database per install, `readaloud.db`, opened and migrated by
`src/database.ts` before the first screen. Migrations are numbered SQL strings in that file;
`PRAGMA user_version` records the last applied. Every row belongs to an account so signing out
can clear one account's data, and switching accounts never mixes libraries.

```sql
CREATE TABLE accounts (
    id TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT, token TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
CREATE TABLE documents (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL,
    title TEXT NOT NULL, byline TEXT NOT NULL, source_kind TEXT NOT NULL, arxiv_id TEXT,
    folder_id TEXT, cover_uri TEXT, page_count INTEGER, spoken_words INTEGER NOT NULL DEFAULT 0,
    favourite INTEGER NOT NULL DEFAULT 0, added_at INTEGER NOT NULL,
    body_path TEXT, model_version INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
);
CREATE INDEX documents_by_account ON documents (account_id, deleted_at, added_at);
CREATE TABLE folders (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
);
CREATE TABLE progress (
    document_id TEXT PRIMARY KEY, account_id TEXT NOT NULL,
    section_id TEXT, block_id TEXT, sentence_id TEXT, fraction REAL NOT NULL DEFAULT 0,
    listened_ms INTEGER NOT NULL DEFAULT 0, sections_json TEXT NOT NULL DEFAULT '{}',
    last_opened_at INTEGER, finished_at INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
);
CREATE TABLE notes (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, document_id TEXT NOT NULL,
    sentence_ids_json TEXT NOT NULL, quote TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
);
CREATE INDEX notes_by_document ON notes (document_id, deleted_at, created_at);
CREATE TABLE settings (
    account_id TEXT PRIMARY KEY, value_json TEXT NOT NULL,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, synced_at INTEGER
);
CREATE TABLE ingest_jobs (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, input_json TEXT NOT NULL, state TEXT NOT NULL,
    steps_json TEXT NOT NULL, progress REAL NOT NULL DEFAULT 0, document_id TEXT,
    findings_json TEXT, error_code TEXT, error_message TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
CREATE TABLE narration_cache (
    key TEXT PRIMARY KEY, document_id TEXT NOT NULL, section_id TEXT NOT NULL,
    voice_id TEXT NOT NULL, engine_voice_id TEXT NOT NULL, settings_version TEXT NOT NULL,
    directory TEXT NOT NULL, duration_ms INTEGER NOT NULL, bytes INTEGER NOT NULL,
    last_played_at INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
CREATE INDEX narration_by_document ON narration_cache (document_id);
CREATE TABLE sync_state (
    account_id TEXT PRIMARY KEY, cursor TEXT, last_pull_at INTEGER, last_push_at INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER
);
```

`accounts.token` holds the session; at most one row has a token. `ingest_jobs` mirrors the
service's jobs for the Processing screen and the "added" notification. The narration cache is per
install, not per account, because audio for the same document and voice is the same.

Signing out clears the account's rows in `readaloud.db` and its saved document bodies; the API
keeps its data, so signing in again brings it back. The API's own schema is in
`apps/api/src/db.ts`, with its migrations in `apps/api/drizzle/`.

## Test accounts

Three personas and one new account, in `apps/api/src/test-accounts.ts`, which `pnpm seed` creates on
the API as regular accounts. `.docs/test-accounts.md` has their emails, the fixed code and what
each holds. The papers were checked against
arXiv's OAI-PMH metadata on 13 November 2026; all fifteen have full text on `arxiv.org/html` and on
ar5iv. Adam (1412.6980) is short on `arxiv.org/html` (about 21 KB) and may need the ar5iv
fallback.

| Email                       | Name          | Plan                | Folders                                     |
| --------------------------- | ------------- | ------------------- | ------------------------------------------- |
| `amara.okafor@example.org`  | Amara Okafor  | Trial, 2 days in    | Reading group, week 9; Thesis: related work |
| `daniel.brandt@example.org` | Daniel Brandt | Active yearly       | Systems; Inference serving                  |
| `mei.sato@example.org`      | Mei Sato      | Expired 3 days ago  | Convex optimisation; Geometry               |
| `leo.martin@example.org`    | none          | Free, not onboarded | none                                        |

Mei has four papers on an expired plan, which shows that existing papers stay open
while adding a fourth is blocked. The new account has nothing, for onboarding and the empty states.

| Paper                                                                            | arXiv        | Licence                  | Account |
| -------------------------------------------------------------------------------- | ------------ | ------------------------ | ------- |
| Attention Is All You Need                                                        | 1706.03762   | arXiv non-exclusive 1.0  | Amara   |
| Denoising Diffusion Probabilistic Models                                         | 2006.11239   | arXiv non-exclusive 1.0  | Amara   |
| LoRA: Low-Rank Adaptation of Large Language Models                               | 2106.09685   | arXiv non-exclusive 1.0  | Amara   |
| Training Compute-Optimal Large Language Models                                   | 2203.15556   | arXiv non-exclusive 1.0  | Amara   |
| Llama 2: Open Foundation and Fine-Tuned Chat Models                              | 2307.09288   | arXiv non-exclusive 1.0  | Amara   |
| Mamba: Linear-Time Sequence Modeling with Selective State Spaces                 | 2312.00752   | CC BY 4.0                | Amara   |
| FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness      | 2205.14135   | arXiv non-exclusive 1.0  | Daniel  |
| FlashAttention-2: Faster Attention with Better Parallelism and Work Partitioning | 2307.08691   | arXiv non-exclusive 1.0  | Daniel  |
| Efficient Memory Management for Large Language Model Serving with PagedAttention | 2309.06180   | CC BY 4.0                | Daniel  |
| ZeRO: Memory Optimizations Toward Training Trillion Parameter Models             | 1910.02054   | arXiv non-exclusive 1.0  | Daniel  |
| Efficiently Scaling Transformer Inference                                        | 2211.05102   | CC BY 4.0                | Daniel  |
| Adam: A Method for Stochastic Optimization                                       | 1412.6980    | arXiv non-exclusive 1.0  | Mei     |
| Neural Ordinary Differential Equations                                           | 1806.07366   | arXiv non-exclusive 1.0  | Mei     |
| The entropy formula for the Ricci flow and its geometric applications            | math/0211159 | none recorded (pre-2004) | Mei     |
| Deep Residual Learning for Image Recognition                                     | 1512.03385   | arXiv non-exclusive 1.0  | Mei     |

arXiv's non-exclusive licence lets arXiv distribute a paper; it gives us nothing. That's why these
papers are for the test accounts and local development only, and are never bundled with the app.
Each paper's licence is recorded in it (`source.license`).

Progress, favourites, notes and sections switched off are set per paper in that file, so each
account opens part-way through a few papers with a note or two. Times (added, last opened) are
relative to the moment the seed runs, so the library always looks recent. Running the seed again
puts each account back as defined: ids are derived from the email, so the same rows are written
again, and anything else in the account is deleted with a tombstone.

## Test papers

`apps/api/papers/`, built by `pnpm papers:build` (`apps/api/tools/build-papers.ts`) and committed,
so nobody else needs to run it.

```
apps/api/papers/
  manifest.json            papers: arXiv id, title, licence, HTML URL, page count, spoken words,
                           files, and when it was built
  <id>/document.json       the core Document; the seed gives it the account's document id
  <id>/cover.webp          page 1 of the PDF, 600 px wide
  <id>/fig-<n>.webp        figures, at most 1200 px wide
```

`<id>` is the arXiv id with `/` replaced by `_` (`math_0211159`). Images are referred to as
`asset:cover.webp`; the seed stores them in object storage with the body, and the API turns the
refs into `/v1/files/<document id>/<name>` URLs when it serves them.

What the script does, for each paper the test accounts hold:

1. Metadata from `export.arxiv.org/api/query?id_list=<id>` and the licence from
   `oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=oai:arXiv.org:<id>`.
2. Full text from `arxiv.org/html/<id>`, falling back to `ar5iv.labs.arxiv.org/html/<id>` when the
   page is missing or parses to under 500 words; parsed with `packages/arxiv`, exactly as the phone
   does when a paper is added.
3. Figure images downloaded and resized to WebP with `magick` (`-resize '1200x>' -quality 80`).
4. The PDF from `arxiv.org/pdf/<id>`, page 1 rendered with `pdftoppm -f 1 -l 1 -r 110 -png` (both
   are in Homebrew on this Mac) and converted to `cover.webp`; the page count from `pdfinfo`.
5. Writes `document.json`, then `manifest.json` for all papers, and checks that every note's text
   and switched-off section exists in the parsed paper.

Downloads are cached in `apps/api/tools/.cache/<id>/` (git ignores it), so a rerun downloads
nothing and rebuilds the output from the cache. `--refresh` downloads again and `--only <arxivId>`
builds one paper. The script waits three seconds between uncached requests to arXiv and sends a
`User-Agent` naming the project, as arXiv asks. It fails with a clear message when a tool is
missing.

**Nothing for development in a release bundle.** Each `app/dev*` route requires its screen inside
`if (__DEV__)`, which Metro removes from production bundles along with the require, and so are the
sample scan pages. `apps/app/release-check.sh` exports a production bundle and fails on developer
tool strings, the local API address or the sample pages; `pnpm check` runs it.

## Screens and routes

Every screen in the design's `GRID` has a route or a sheet. Routes in `app/` only re-export a
screen from `src/`. Sheets are native form sheets (`presentation: "formSheet"`, grabber, 10 pt
corners, fit to contents), set up in `src/root.tsx`.

| Design (`GRID` key)                     | Route             | Screen file                    | Notes                                                                                      |
| --------------------------------------- | ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------ |
| Sign-in (`.scratchpad/sign-in.html`, A) | `/sign-in`        | `sign-in.tsx` `SignIn`         | Title page: email, then the 6 digit code in six boxes.                                     |
| Hear a page (`onboard0`)                | `/onboarding`     | `onboarding.tsx` `Onboarding`  | Three steps in one screen; `hear-a-page.tsx` plays the bundled sample.                     |
| Your fields (`onboard1`)                | `/onboarding`     | same                           | `field-grid.tsx`. Sets `fields`, which Discover uses.                                      |
| Your first paper (`onboard2`)           | `/onboarding`     | same                           | `first-paper.tsx`. Adds the paper through `arxiv-add.ts` before the plan.                  |
| Paywall (`paywall`)                     | `/paywall`        | `paywall.tsx` `Paywall`        | Modal once onboarded. Names the first paper and opens it playing.                          |
| Home (`home`)                           | `/` (tab)         | `home.tsx` `Home`              | Masthead, sources, Continue. Tab label "Library".                                          |
| Add sheet (`add`)                       | `/sheet/add`      | `add-sheet.tsx` `AddSheet`     | Opened by the centre tab button.                                                           |
| Forward an email (`email`)              | `/sheet/email`    | `email-sheet.tsx` `EmailSheet` |                                                                                            |
| Paste text (not in GRID)                | `/sheet/paste`    | `paste-sheet.tsx` `PasteSheet` | From Home's "Paste text" and the add sheet.                                                |
| Scan pages (`scan`)                     | `/scan`           | `scan.tsx` `Scan`              | Full-screen. `expo-camera`; the simulator has no camera, so it shows the drawn page.       |
| Paste a link (`link-link`)              | `/link?mode=link` | `link.tsx` `AddLink`           |                                                                                            |
| Upload a file (`link-file`)             | `/link?mode=file` | same                           | Files and iCloud Drive open `expo-document-picker`.                                        |
| Processing (`proc`)                     | `/job/[id]`       | `processing.tsx` `Processing`  | Steps from `ingest.watch`.                                                                 |
| Choose what to hear (`pick`)            | `/job/[id]`       | same                           | When the job is done: sections, skips, "Start listening · 31 min".                         |
| Reader (`reader`)                       | `/reader/[id]`    | `reader.tsx` `Reader`          | The typeset page and the dock.                                                             |
| Sections (`sections`)                   | `/sheet/sections` | `sections-sheet.tsx`           | Jump or switch off, for the current document.                                              |
| Text and display (`display`)            | `/sheet/display`  | `display-sheet.tsx`            | Font, size, theme.                                                                         |
| Player (`player`)                       | `/player`         | `player.tsx` `Player`          | Modal from the dock chevron or the mini player.                                            |
| Speed (`speed`)                         | `/sheet/speed`    | `speed-sheet.tsx`              |                                                                                            |
| Voice (`voice`)                         | `/sheet/voice`    | `voice-sheet.tsx`              |                                                                                            |
| Library (`library`)                     | `/library` (tab)  | `library.tsx` `Library`        | "Folders" masthead, folder tree, Recently added. Tab label "Folders".                      |
| Folders open (`folder`)                 | `/library`        | same                           | Open folders are remembered per account in settings.                                       |
| Discover (`discover`)                   | `/discover` (tab) | `discover.tsx` `Discover`      | See below.                                                                                 |
| Settings (`settings`)                   | `/settings` (tab) | `settings.tsx` `Settings`      |                                                                                            |
| Account sheet (not in GRID)             | `/sheet/account`  | `account-sheet.tsx`            | From Settings' Account rows.                                                               |
| Notes (not drawn)                       | `/notes/[id]`     | `notes.tsx` `Notes`            | From the player's "More" button. Built from the design's parts: ruled rows, italic quotes. |
| Mini player                             | none              | `mini-player.tsx` `MiniPlayer` | In the tab dock above the tab bar, whenever something is loaded.                           |
| Dev tools                               | `/dev`            | `dev-tools.tsx` `DevTools`     | Development builds only.                                                                   |

**Guards** (`src/root.tsx` with `Stack.Protected`): signed out shows sign-in; signed in but not
onboarded shows onboarding and the paywall; signed in and onboarded shows everything else. An
existing onboarded account goes straight to Home after sign-in.

**Onboarding** (decided 15 November 2026, `.scratchpad/onboarding.html`, direction A) is three
steps behind "step 1 of 3", a progress bar and Skip:

1. **Hear a page.** The introduction of _Attention Is All You Need_, bundled in
   `src/onboarding-sample.ts` (checked against `apps/api/papers` by its test), drawn by
   `ReaderPage` without its title block and played by `playback.ts` as a sample session: the
   voice, speed and citation switch come from the session, nothing is saved to progress, and a
   change re-renders from the current sentence as a settings change does. The heard line is
   `spokenSentence` for the current sentence with the spoken word marked. All six voices play;
   those outside the plan say so. "I already have an account" signs out to sign-in.
2. **Your fields.** `FIELDS` from core as a grid with category codes.
3. **Your first paper.** `firstPapers(fields)` (the sample's paper first) or an arXiv link or id.
   "Start listening" saves the choices, adds the paper through `addArxivPaper` and waits for the
   job, then opens the paywall with the paper's id and title. The sample's own paper starts at its
   introduction. "Not now" saves the choices and opens the paywall without a paper.

Closing the paywall either way sets `onboarded`, moves a voice outside the plan back to Theo when
the account is still free, and opens Home, then the reader playing the first paper when there is
one. Skip goes to the paywall without saving. "Replay the introduction" opens the first two steps
as a modal that saves on "Done".

**Behaviour from the design** that every screen keeps: tap a sentence to jump there; the reader
follows the current sentence about a third of the way down, and stops following when the person
scrolls, offering "Back to the current sentence"; the dock's previous and next move by sentence; a
skipped section collapses; the speed sheet steps by 0.05 from 0.5 to 4 with presets 0.8, 1, 1.2,
1.5, 2, 2.5 and 3; the folder caret rotates; the section strip hatches skipped sections; with
Reduce Motion on, everything changes instantly. Long-pressing a sentence saves it and the one
before it as a note, with the toast "Saved sentence 9 to notes".

**Discover** isn't a service: it reads arXiv's public API from the phone through
`packages/arxiv` (`listing.ts`). The chips are "For you" and the arXiv categories, with the chosen
fields' categories first. "For you" follows the fields' categories while the library has fewer
than three arXiv papers, then the categories of papers in the library, and cs.LG, cs.CL and
stat.ML when there are neither. An archive code such as "math" searches all its categories. "Under 15 minutes"
shows recent papers whose arXiv comments give 6 pages or fewer, with "about N min" from the page
count. "New in cs.CL this week" lists the newest submissions. The add button starts an arXiv
ingest and shows "Added to your library" when the job is done.

**Copy changes from the design**, all for honesty about what this build does. The design's copy
comes back for each source (PDF, Word, EPUB, scans, DOIs, web pages) once ingest can read it:

| Where                   | Design                                                               | In the app                                                                                                                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Email sheet             | "Sample address. Only mail from your own email address is accepted." | While `receiving` is false: "This is your private forwarding address. Forwarding isn't switched on yet, so mail sent here won't reach your library." and no Copy. Once it's true, the design's intro and "Only mail from <allowedSenders> is accepted." |
| Account sheet           | "Signed in with Apple. Sample account."                              | "Signed in as amara@example.org." (the account's email)                                                                                                                                                                                                 |
| Discover search         | "Search arXiv, PubMed Central, DOI"                                  | "Search arXiv"                                                                                                                                                                                                                                          |
| Paywall timeline, day 5 | "An email and a notification before the trial ends."                 | "A notification before the trial ends." (a local notification; email comes with the backend)                                                                                                                                                            |
| Paste a link            | "Recent downloads" with sample files                                 | "Recently added": the person's recent link and file jobs; hidden when there are none                                                                                                                                                                    |
| Processing, arXiv       | "Downloading the PDF"                                                | "Downloading the paper" (it's the HTML)                                                                                                                                                                                                                 |
| Library masthead        | "four collections · 31 papers"                                       | Counted: "two collections · six papers"                                                                                                                                                                                                                 |
| Home masthead           | "reading list · four in progress"                                    | Counted from progress                                                                                                                                                                                                                                   |
| Settings, Account       | "Free trial, 5 days left"                                            | From the entitlement: "Free trial, 5 days left", "Yearly plan", "Free, 3 papers", "Trial ended"                                                                                                                                                         |
| Home, Upload            | "PDF, Word, EPUB"                                                    | "not in this version yet"                                                                                                                                                                                                                               |
| Upload a file           | "Choose a PDF, Word document or EPUB. Scanned PDFs work too…"        | "Reading PDFs, Word documents and EPUBs is coming. For now, paste the paper's arXiv link or its text."                                                                                                                                                  |
| Paste a link            | "An arXiv or DOI link, a web article, or a direct link to a PDF…"    | "An arXiv link or ID. DOIs, web articles and PDF links can't be added in this version yet; you can paste an article's text instead."                                                                                                                    |
| Paywall benefits        | "…speeds up to 4×, scanning and offline listening"                   | Scanning left out of the benefits until a scan becomes a document                                                                                                                                                                                       |
| Voice descriptions      | "British English · low, measured"                                    | The resolved accent only: "British English"                                                                                                                                                                                                             |

Numbers in mastheads are written as words up to ten, as the design does.

## The Journal kit

Shared building blocks, owned by the kit builder, so the screens look the same everywhere:

- `theme.ts` (tokens, exists), `use-palette.ts` (exists), `fonts.ts` (exists), `motion.ts`
  (durations and the `cubic-bezier(.2, .7, .2, 1)` curve, Reduce Motion aware).
- `type.tsx`: `Masthead`, `Display`, `SmallCaps` (all small capitals: lower-cases the text and sets
  `fontVariant: ["small-caps"]`, since React Native has no `c2sc`), `Label`, `Byline`, `Folio`,
  `Caption`.
- `rules.tsx`: `Rule` (1 pt ink), `DoubleRule` (3 pt, two lines), `Hairline`.
- `icons.tsx`: the design's icon set (24 pt grid, 1.7 pt stroke, round caps, filled transport
  glyphs) with `react-native-svg`.
- `button.tsx` (primary, secondary, ghost), `chip.tsx`, `toggle.tsx`, `segmented.tsx`,
  `option-row.tsx`, `radio.tsx`, `field.tsx`, `top-bar.tsx`, `section-head.tsx` (the `j-hd` head
  with its link), `contents-row.tsx` (the `j-it` row), `folder-row.tsx` (`j-lead` and `j-sub`),
  `sheet-page.tsx` (title and subtitle inside a form sheet), `toast.tsx` (with `useToast`).
- `tab-bar.tsx` and `tabs.tsx` (the Journal tab bar with the add button), `mini-player.tsx` (reads
  the playback store; until it exists, a prop-driven view).
- `page-thumbnail.tsx` (the drawn page with the accent band), `section-strip.tsx`,
  `scrubber.tsx` (section ticks, drag to seek), `speed-slider.tsx` (0.5 to 4, 0.05 steps), and
  `cover.tsx` (the cover image from the API, or a drawn title page).

The reader's own pieces (`reader-page.tsx`, `math-text.tsx` drawing `texToRuns`, `equation.tsx`,
`algorithm-block.tsx`, `figure-block.tsx`, `reader-dock.tsx`) belong to the reader builder.
Justified text uses `textAlign: "justify"`. React Native doesn't hyphenate on iOS, and testing
showed rivers, so `src/hyphenate.ts` inserts soft hyphens into the shown text (never the spoken
text) with the US English patterns from the `hyphen` package (ISC, TeX patterns), words of six
letters or more.

## Purchases and the paywall

- **Plans** (`plan.ts` in core). `free`: up to 3 papers, two voices (Theo and Maren), speeds up to
  2x, no scanning. `trial` and `active`: everything. `expired`: as free, except every paper already
  in the library stays open and playable; only adding a paper beyond three, the other voices,
  speeds over 2x and scanning ask for the plan. A locked control stays visible and opens the
  paywall.
- **Paywall**, as drawn: "Try everything free for 7 days", the subtitle, the dated timeline (Day 0
  today, Day 5 reminder, Day 7 plan starts, each with its date: "13 Nov"), Yearly and Monthly with
  the stub's example prices and a line saying so, "Start free trial", "Continue with 3 free documents", and
  "Restore purchase · Terms · Privacy" as working links (`expo-web-browser` for Terms and Privacy,
  `BRAND.termsUrl` and `BRAND.privacyUrl`).
- **Guideline 3.1.2.** The yearly price is the largest price shown, with "$5.00 a month" smaller
  beside it. Under the plans, in the design's small grey type: "After the free trial, the plan
  renews automatically at the price shown until you cancel. Cancel at least a day before it renews
  in your App Store account settings." The subscription's length, price and trial are on the
  screen before the purchase, and Terms (the EULA) and Privacy open working pages. Settings has
  "Cancel any time" linking to `manageUrl()`.
- **Reminder.** Starting a trial schedules a local notification for day 5 with
  `expo-notifications` ("Your free trial ends in two days. You can cancel in Settings."), asking
  for permission at that moment.
- **Plan states.** The stub reads the plan from the API, so each state is tried by signing in to the
  test account that has it (free, trial day 2, active, expired three days ago).

## Development tools

All of these exist only in development builds (`__DEV__`). None of them is about particular
accounts or data on the server:

- **`/dev`**, reached from a "Developer tools" row at the bottom of Settings: "Simulate offline" and
  "Slow network" (for every API call and for fetching from arXiv), "Clear narration cache" (with its
  size), the narration check (`/dev/narrate`), the merge checks (`/dev/checks`), and the system
  voices list with each slot's resolution.
- **Sample scan pages** on a simulator without a camera: page 1 of three CC BY 4.0 papers, in
  `apps/app/assets/dev/`.

## Dependencies

Added in the setup step, so no builder needs to edit a `package.json`:

| Package                  | Version  | Used for                                                     |
| ------------------------ | -------- | ------------------------------------------------------------ |
| `expo-sqlite`            | ~58.0.17 | The app database                                             |
| `expo-file-system`       | ~58.0.13 | Document bodies, imported files, the narration cache paths   |
| `expo-font`              | ~58.0.12 | Embeds the four font families at build time                  |
| `expo-build-properties`  | ~58.0.12 | iOS deployment target 26.0                                   |
| `expo-camera`            | ~58.0.14 | The Scan screen's camera                                     |
| `expo-document-picker`   | ~58.0.5  | Upload a file (Files, iCloud Drive and other providers)      |
| `expo-clipboard`         | ~58.0.4  | Copy the forwarding address; paste a link                    |
| `expo-image`             | ~58.0.18 | Covers and figures, with caching for remote figures          |
| `expo-image-picker`      | ~58.0.10 | Scan pages: choosing page photos from Photos                 |
| `expo-notifications`     | ~58.1.9  | The trial reminder and "your paper is ready"                 |
| `expo-crypto`            | ~58.0.8  | Random bytes for ULIDs, hashes for `settingsVersion`         |
| `expo-haptics`           | ~58.0.8  | A light tap on play and on saving a note                     |
| `expo-web-browser`       | ~58.0.8  | Terms and Privacy                                            |
| `expo-splash-screen`     | ~58.0.14 | Light and dark splash                                        |
| `expo-system-ui`         | ~58.0.7  | Root background colour                                       |
| `expo-asset`             | ~58.0.21 | Sample scan pages in development builds                      |
| `react-native-svg`       | 15.16.0  | Icons, rules, the page thumbnail, the drawn figure fallback  |
| `react-native-purchases` | 10.16.0  | RevenueCat (matches Oncesaid and LingerCam)                  |
| `ulid`                   | 3.0.2    | ULIDs                                                        |
| `htmlparser2`            | 12.0.0   | `packages/arxiv`: parses arXiv HTML in Node and on the phone |
| `domhandler`             | 6.0.1    | `packages/arxiv`: the DOM types htmlparser2 produces         |

`expo-camera` was chosen over a document scanner because the design draws its own camera screen;
page-edge detection (`VNDetectRectanglesRequest`) can come with the server's scan support.

If a builder needs another package, they say so in their result instead of adding it, and the next
merge step adds it.

## Who owns which file

Shared files change only in the setup step or a merge step: every `package.json`,
`pnpm-lock.yaml`, `pnpm-workspace.yaml`, `app.config.ts`, everything in `app/`, `src/root.tsx`,
`src/backend.ts`, `src/brand.ts`, `eslint.config.js`,
`tsconfig*.json`, `CLAUDE.md`, `.docs/architecture.md`, `.docs/decisions.md` and this file
(builders append under "Builder notes" only). A builder who needs a shared file changed says so in
their result.

| Builder   | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| core      | `packages/core/**` (including its `package.json` exports, as an exception). Extends the contract files only additively, noting it here.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| arxiv     | `packages/arxiv/**` (including its `package.json` exports): `parse.ts` (HTML to `Document`), `metadata.ts` (API and OAI-PMH), `fetch-paper.ts` (html then ar5iv), `listing.ts` (Discover), saved pages in `fixtures/`.                                                                                                                                                                                                                                                                                                                                             |
| narrate   | `apps/app/modules/narrate/**`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| kit       | `src/theme.ts`, `src/use-palette.ts`, `src/fonts.ts`, `src/motion.ts`, `src/type.tsx`, `src/rules.tsx`, `src/icons.tsx`, `src/button.tsx`, `src/chip.tsx`, `src/toggle.tsx`, `src/segmented.tsx`, `src/option-row.tsx`, `src/radio.tsx`, `src/field.tsx`, `src/top-bar.tsx`, `src/section-head.tsx`, `src/contents-row.tsx`, `src/folder-row.tsx`, `src/sheet-page.tsx`, `src/toast.tsx`, `src/tab-bar.tsx`, `src/tabs.tsx`, `src/mini-player.tsx`, `src/page-thumbnail.tsx`, `src/section-strip.tsx`, `src/scrubber.tsx`, `src/speed-slider.tsx`, `src/cover.tsx` |
| purchases | `src/purchases-stub.ts`, `src/purchases-revenuecat.ts`, `src/paywall.tsx`, `src/trial-reminder.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| fixtures  | `apps/api/tools/**`, `apps/api/papers/**`, `apps/api/src/test-accounts.ts`, `apps/api/src/seed.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| data      | `src/database.ts`, `src/ids.ts`, `src/api.ts`, `src/network-flags.ts`, `src/http-account.ts`, `src/http-library-sync.ts`, `src/http-email-in.ts`, `src/session.ts`, `src/library.ts` (queries and hooks), `src/sync.ts`, `src/settings.ts` (hooks, applying the theme with `Appearance.setColorScheme`), `src/document-files.ts`, `src/startup.ts`                                                                                                                                                                                                                 |
| playback  | `src/playback.ts`, `src/narration-device.ts`, `src/voices-device.ts`, `src/voice-slots.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| first run | `src/sign-in.tsx`, `src/onboarding.tsx`, `src/hear-a-page.tsx`, `src/onboarding-sample.ts`, `src/field-grid.tsx`, `src/first-paper.tsx`, `src/account-sheet.tsx`                                                                                                                                                                                                                                                                                                                                                                                                   |
| adding    | `src/device-ingest.ts`, `src/home.tsx`, `src/add-sheet.tsx`, `src/email-sheet.tsx`, `src/paste-sheet.tsx`, `src/link.tsx`, `src/scan.tsx`, `src/processing.tsx`, `src/discover.tsx`, `src/library.tsx`                                                                                                                                                                                                                                                                                                                                                             |
| reader    | `src/reader.tsx`, `src/reader-page.tsx`, `src/reader-dock.tsx`, `src/math-text.tsx`, `src/equation.tsx`, `src/algorithm-block.tsx`, `src/figure-block.tsx`, `src/player.tsx`, `src/notes.tsx`, `src/sections-sheet.tsx`, `src/display-sheet.tsx`, `src/speed-sheet.tsx`, `src/voice-sheet.tsx`                                                                                                                                                                                                                                                                     |
| api       | `apps/api/**` apart from the fixtures row: routes, schema and migrations, storage, mail and their tests                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| settings  | `src/settings.tsx`, `src/dev-tools.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

The order that keeps builders from waiting on code that doesn't exist yet:

1. **First, in parallel:** core, arxiv, narrate, kit, purchases. None imports another's unfinished
   code. Purchases may keep a local copy of the `plan.ts` rules and swap to core's at merge.
2. **Then, in parallel:** fixtures (needs arxiv), data (needs core; works from the fixture format
   above with one hand-made fixture until the real ones land), playback (needs narrate and core's
   speech functions).
3. **Then, in parallel:** first run, adding, reader, settings. They use the kit, data, playback
   and the contracts.
4. **Then QA** on the simulator with Maestro, signed in to each test account.

## Checks

- `pnpm check` (format, lint, typecheck, tests) passes before every commit; the pre-commit hook
  runs it.
- The app builds and launches on "Readaloud iPhone 17 Pro" with Metro on 8153:
  `pnpm --filter app ios`, or `xcodebuild` with `-derivedDataPath apps/app/ios/build/derived`
  and `RCT_METRO_PORT=8153`, then `simctl install` and `launch`.
- `pnpm flows` runs the Maestro flows in `apps/app/flows/` on that simulator against Metro on
  8153 and the API on 8150 (`pnpm flows flows/amara` runs one folder). There's a folder per test
  account plus `sign-in/`; files at the top are shared subflows. Before each flow the runner runs
  `pnpm seed`, and the flow launches the app with its data cleared and signs in through the sign-in
  screen with the account's email and the fixed code, so they run in any order. Maestro's output
  and screenshots go to `.scratchpad/qa/flows/` (ignored by git).
- Native module work is checked on the simulator: render a section, play it at 0.5x, 1x and 4x,
  lock the screen, use Now Playing, and simulate an interruption.
- `apps/api` tests run against the Docker services (`pnpm api` or `docker compose up -d`), so
  `pnpm check` needs Docker running.
- Before any release build: `apps/app/release-check.sh` (part of `pnpm check`) exports a production
  bundle and confirms no developer tool string, local API address or sample scan page is in it.
  The bundle is Hermes bytecode with its strings packed together, so it searches with
  `strings <file>.hbc` rather than `grep -l`.

## Open decisions

- **Voices.** System voices for now; which voices ship (system, licensed or cloud) is open.
- **Name.** readaloud and `app.readaloud` are placeholders. readaloud.app belongs to another
  company, so nothing points at it: the email-in domain is `inbox.example.com`, Terms opens Apple's
  standard licence agreement and Privacy opens GalleoApp, Inc.'s policy on galleo.app. Terms and
  Privacy are placeholders in `src/brand.ts`, the domain is the API's `EMAIL_IN_DOMAIN`, and the
  API's default sender is `hello@example.com` (`MAIL_FROM`). The app needs its own privacy policy and
  domain before release. The test accounts use `example.org` addresses, which never receive mail.
- **Prices.** `$59.99` a year and `$9.99` a month are the design's placeholders.
- **OpenDyslexic.** Offered in Settings as a download when chosen; check its licence before it's
  bundled or downloaded. Until then the row shows and choosing it keeps the current font with the
  note "Not available yet".

## Builder notes

Builders append dated notes here: what they built, what they measured on the simulator, and any
contract they extended.

### 13 November 2026: setup

- Fonts are static instances of the Google Fonts variable files, made with fontTools
  `varLib.instancer` with each PostScript name set to its file name. EB Garamond keeps `smcp`,
  `c2sc` and `tnum`.
- `listVoices` works in the skeleton; everything else in `narrate` throws "isn't built yet".
- `npx expo install --check` asks for `react-native-safe-area-context` 5.11; the shared catalog's
  5.10.1 was kept, as in Oncesaid.

### 13 November 2026: arxiv, TeX speech and the demo fixtures

- **Core.** `tex-speech.ts`, `sentences.ts` and `skip.ts` with tests. `texToSpeech(tex, { number })`
  takes an optional equation number so a fallback reads "equation 3"; `unreadableEquation(number)`
  is exported for the same wording elsewhere. `sentences.ts` also exports `sentenceRanges(text)`,
  which the parser uses to cut spans at sentence boundaries. `skip.ts` is byte for byte the data
  builder's, so the merge is clean. Of the 5,643 maths expressions in the fifteen papers, 99.4% are
  read in words; the rest are bare symbols such as an algorithm's comment marker.
- **arxiv.** `parse.ts` (`parsePaper(html, options)` returns the document, every image of each figure
  and a body word count), `metadata.ts`, `atom-feed.ts`, `fetch-paper.ts` (`fetchPaper(ref, { id,
fetch, onStage })`, html then ar5iv, `ServiceError`s with the plan's messages), `listing.ts` for
  Discover (`newestIn`, `searchArxiv`, `shortReads`, `forYouCategories`, `listeningMinutes`) and
  `request.ts`. A fetch function can be passed in; it defaults to the global `fetch`. Tests run against
  saved pages of an older ar5iv paper (Attention), a recent one (Mamba), a maths-heavy one
  (Perelman) and a PDF-only page (Adam v9), listed in `packages/arxiv/fixtures/README.md`.
- **What the parser does with the awkward parts.** Display maths split across rows or across
  separate displays is joined into one equation when a row starts with a relation or the brackets
  are still open. Textual citations ("Gu et al. (2021)") keep the names in the sentence and only
  the year is a citation span. Theorem and proof labels start their first paragraph. A page with no
  abstract gets one from the API; a plain "References" section becomes the reference list; notes
  above the abstract (permissions, equal contribution) are left out; tables after the references
  go in an "Appendix" section; empty sections are dropped and the rest renumbered. Plain-text
  citations ("[H 1, H 2]") become citation spans when the reference list is plain too. Algorithm
  lines are plain strings, so their maths is written from the MathML with Unicode scripts and
  accents ("mₜ ← β₁·mₜ₋₁", "m̂ₜ").
- **Adam.** Its latest version (v9) replaced the source with an included PDF, so both arxiv.org/html
  and ar5iv have no text. The manifest pins `version: "v8"`, which has full HTML; the fixture's
  `source.version` says so.
- **Fixtures.** `pnpm demo:build` wrote all fifteen papers. `index.ts` follows the data builder's
  format (`MANIFEST`, `DOCUMENTS`, `IMAGES`); `manifest.json` has `accounts` (the demo manifest as is)
  and `papers` (`arxivId`, `version`, `dir`, `title`, `byline`, `license`, `htmlUrl`, `pageCount`,
  `spokenWords`, `categories`, `files`). Figures with several panels are set in rows of up to three
  in one WebP. SVG figures are drawn with `rsvg-convert` (`brew install librsvg`), because
  ImageMagick's own renderer drops the lines from matplotlib plots. Drawings inline in the page
  (TikZ, pgfplots) are saved as SVG with their labels turned into SVG text, then drawn the same
  way. The build checks that every note's `nearText` and every `sectionsOff` title exists in its
  paper. A rerun reads everything from `scripts/.cache/` and takes under a minute.
- **Known faults in arXiv's own HTML**, kept as they are rather than patched in the fixtures:
  Perelman's introduction paragraphs are numbered from 3 instead of 1, and a few LaTeX macros
  arXiv couldn't convert are missing from the text.
- **Not checked here:** the release-bundle search for fixture titles, because nothing on this
  branch imports `fixtures/demo/index.ts` yet; it belongs after the merge with `demo-fixtures.ts`.
- **Spoken words** in the manifest come from `scripts/spoken-words.ts` with the default skips and
  `texToSpeech`; the app can recount with core's progress functions once they land.

### 13 November 2026: narrate

What's built, in `apps/app/modules/narrate/`:

- Rendering (`SectionRenderer.swift`, `AudioSink.swift`, `Timings.swift`) as the contract says:
  one synthesizer per render, AAC at 22.05 kHz mono, 48 kbps (`afinfo` reports about 47 kbps),
  silence for each pause, `timings.json` written last through a temporary name, so a folder with
  both files is a finished render. A folder that already holds a finished render of the same
  utterance ids is returned without rendering again; that's the module's part of the cache, and
  pruning to 1 GB stays with `src/narration-device.ts`. A render checks free space first and
  deletes its folder when it fails or is cancelled. A voice that goes quiet for 20 seconds fails
  the render instead of hanging.
- Two findings about `AVSpeechSynthesizer.write`, measured on macOS 26 and the iOS 26.5
  simulator with the compact Samantha and Eloquence voices: `toMarkerCallback` never fires, and
  word markers arrive through the delegate's `willSpeak marker` instead; and
  `byteSampleOffset` counts bytes (4 a frame for the Float32 the voices produce), as documented.
  The module listens to both and treats offsets as bytes. The empty buffer that ends a write
  arrives twice, and the module ends an utterance once both that buffer and `didFinish` have
  arrived (or 0.3 to 0.4 seconds after either alone).
- Playback (`Player.swift`, `QueueEntry.swift`, `Timeline.swift`): `AVAudioEngine`, a player node
  and `AVAudioUnitTimePitch`. Every item is scheduled as segments that leave out skipped
  utterances together with the pause after each, so the sentences either side join with one
  pause. Appended items are scheduled after the tail without a gap. Position comes from the
  player node's sample time mapped through the scheduled segments; `utterance` and `word` fire
  from a 40 ms timer on main, `progress` every 250 ms. Seek, step, skips and rate changes while
  playing reschedule from the current position. `play` after the queue has ended starts again
  from the first item.
- Now Playing and remote commands (`NowPlaying.swift`), interruptions, route changes, engine
  configuration changes and media services resets are handled as the contract says. Skip
  forward and back and seek forward and back are disabled so the lock screen shows track
  buttons, which move by a sentence.
- `VoiceCatalog.swift` leaves out novelty voices (Bells, Bad News and the like) and sorts the rest
  premium first.
- Errors carry a code and a message written for the person using the app; `narrate-error.ts`
  lists the codes, and `narrateErrorMessage` drops the "Calling the 'play' function has failed"
  line Expo adds in front of the module's message.

Measured on "Readaloud narrate" (iPhone 17 Pro, iOS 26.5 simulator, compact Samantha): the
harness sample, 8 sentences and 27.7 seconds of audio, rendered in 1.1 to 1.4 seconds. Played at
0.5x, 1x, 2x and 4x with the right words underlined, crossed from the first item to an appended
second one, skipped and then read a caption with `setSkips`, stepped by sentence and section
(back by one sentence restarts the current one after 1.5 seconds), kept playing on the home
screen, played a sample over a paused queue, and returned the voice, cancelled, not queued and
empty errors. Not checked on the simulator, which shows no Now Playing controls and has no way to
start a call: the lock screen, Control Center, headphone presses, interruptions and route
changes. They need a run on an iPhone.

Tests: the pure Swift (timings from markers, played ranges, lookups, steps, rate clamping) runs on
the Mac with `sh apps/app/modules/narrate/ios/test.sh` (52 checks), and `narrate-error.test.ts`
runs with `node --test`. Neither runs in `pnpm check` yet.

For the next merge step (shared files this builder didn't change):

- `apps/app/package.json`: add
  `"test": "node --test modules/narrate/*.test.ts && sh modules/narrate/ios/test.sh"`, so
  `pnpm check` runs both.
- The harness is `NarrateHarness` in `modules/narrate/narrate-harness.tsx`. It needs a route, for
  example `app/dev/narrate.tsx` with
  `export { NarrateHarness as default } from "../../modules/narrate/narrate-harness.tsx";`, and a
  "Narration check" row in `src/dev-tools.tsx`. It was tried by pointing `app/dev.tsx` at it
  locally.
- Contract additions, all additive: `narrate-error.ts` (`NarrateErrorCode`, `narrateErrorCode`,
  `narrateErrorMessage`), and `renderSection` returning a finished folder as it is.

### 13 November 2026: app data

Built on `build/v1-app-data`. What exists now:

- `src/database.ts` (`readaloud.db`, migrations by `PRAGMA user_version`), `src/fake-server.ts`
  (`fake-server.db`, `call()` with the offline check, latency and error mapping, `authorize()`
  from the token the app keeps), `src/ids.ts`, `src/fake-account.ts`, `src/fake-library-sync.ts`
  (including `seedAccount`), `src/fake-email-in.ts`, `src/fake-ingest.ts`,
  `src/purchases-stub.ts`, `src/purchases-revenuecat.ts`, `src/library.ts`, `src/sync.ts`,
  `src/settings.ts`, `src/document-files.ts`, `src/session.ts`, `src/startup.ts`,
  `src/sign-in.tsx`, `src/dev-tools.tsx` and `src/demo-fixtures.ts`, with `backend.ts` wired.
- Checked on the "Readaloud app-data" simulator: the demo picker signs in and seeds the account
  (folders, a paper, progress at the right sentence, a note, settings); switching demo accounts
  clears the previous one; email and code sign-in with a wrong code, the 30 second resend wait
  and a new empty account; the dev plan switch; ingest of a fixture paper, pasted text, a repeat
  of a paper already in the library, and DOI and live arXiv inputs ending in `needs_server`.

Contracts added or settled (the code is the contract):

- **Core, additively:** `skip.ts`, `sections.ts` (`isSectionOn`, `selectionWithout`),
  `reading-order.ts` (`OrderedSentence`, `REFERENCES_SECTION_ID = "R"`, `blockSentences`,
  `sectionSentences`, `indexIn`, `sectionStart`, `sentenceIndex`), `progress.ts` (built on a
  `Timeline` made once per document, selection and skips: `timeline`, `wordsBefore`,
  `progressFraction`, `sentenceAtFraction`, `sectionWords`, `sentenceNumber`, `timeLeft` with
  document and section totals, `documentWords`), `spoken-words.ts` (`spokenWordCount`, an
  estimate until `speech.ts` gives exact words), `timing.ts` (`durationMs` added), `plan.ts`
  (`canScan`, `canOpenDocument`, `trialDaysLeft`, `FREE_*` constants), `email-address.ts`,
  `sign-in-code.ts`, `sync-merge.ts`, `ingest-route.ts` (input classification and every
  `needs_server` message), `stats.ts`, `paste.ts`, `note-quote.ts` (`noteQuote`,
  `findSentenceId`), `sentence-text.ts` (`shownText`) and `reading-settings.ts`
  (`DEFAULT_SETTINGS`, `withDefaults`). `previousSection` goes to the previous section's start;
  `sectionStart` gives the current one's, for players that restart first.
- **`paste.ts` splits sentences itself** so it didn't collide with the arxiv builder's
  `sentences.ts`; the merge can switch it to `splitSentences` (its tests cover the same cases).
  `skip.ts` is identical on both branches.
- **Signing in:** in development a demo email takes `000000` at any time without a requested
  code, so the picker calls `verifyCode` only. A release build's `requestCode` rejects with
  `needs_server` ("Signing in isn't available in this version yet."). Signing out keeps the
  fake server's data and clears the account's local rows and saved bodies.
- **Library on the phone:** screens read through hooks in `library.ts` (`useLibraryItems`,
  `useItem`, `useFolders`, `useProgress`, `useAllProgress`, `useNotes`, `useJob`, `useJobs`,
  `useStoredSettings`) and edit with its functions (`addFolder`, `renameFolder`, `deleteFolder`,
  `moveToFolder`, `setFavourite`, `removeDocument`, `saveProgress`, `addNote`, `updateNote`,
  `deleteNote`). Settings go through `settings.ts` (`useSettings`, `updateSettings`, which also
  applies the theme). Bodies load with `useDocument(id)` or `loadDocument(id)`.
- **Adding:** after `backend.ingest.start`, the screen calls `trackJob(job)` from `sync.ts`. It
  mirrors the job into `ingest_jobs` and pulls when the job is done, so `useJob` reports `done`
  only once the paper is in the library. `syncNow()` pulls on demand.
- **Plan limit:** the fake ingest asks `backend.purchases` for the state, as a server would
  learn it from the store. `setStubPlan(state)` in `purchases-stub.ts` is the dev switch.
- **Disk full:** storage failures in the fakes and document files become "Your iPhone is out of
  storage. Free up some space and try again."

For the merge step:

- **Live arXiv papers:** `createFakeIngest` takes `arxivPaper`, null for now (live papers end in
  `needs_server` saying only demo papers and pasted text can be added in this build). With
  `fetch-paper.ts` merged, `backend.ts` passes:
  `async (arxivId, version, { signal, step }) => (await fetchPaper({ id: arxivId, version }, {
id: "live", signal, userAgent: \`${BRAND.name}/0.1\`, onStage: (s) => step(s === "parse" ?
  "structure" : "fetch") })).document`, calling `step("read")`and`step("mark")`around it as
wanted. Parser`ServiceError`s keep their messages in the job.
- **Fixtures:** the hand-made `fixtures/demo/` (one short Attention paper for the researcher) is
  replaced by the generated one. `demo-fixtures.ts` expects `index.ts` to export `MANIFEST`
  (`{ accounts: DemoAccount[], papers: { arxivId, dir, title, pageCount }[] }`), `DOCUMENTS`
  (arXiv id to a lazy require) and `IMAGES` (`<dir>/<file>` to a required asset).
- **Shared files touched:** `backend.ts` (the wiring above). Files owned by other builders that
  this task asked for: `sign-in.tsx`, `dev-tools.tsx` (account switch, plan switch, network
  flags, resets; no styling from the kit yet), `fake-ingest.ts`, the two purchases files and
  `demo-fixtures.ts`. `/dev` is reachable only once onboarded, as the guards say.

### 13 November 2026: merge of demo data, narrate and app data

Merged `build/v1-demo-data`, `build/v1-narrate` and `build/v1-app-data` into `build/v1`. The
generated fixtures replaced the hand-made one; core's exports keep both sets.

- **Live arXiv adding** is wired: `src/live-arxiv.ts` adapts `fetchPaper` to the fake ingest's
  `arxivPaper` seam (metadata starts "fetch", parsing starts "read"; "structure" and "mark" follow
  once the document is back). The fake ingest now runs those step updates one after another so
  they can't overwrite each other.
- **Guards.** Expo Router's fallback for a guarded route picks a route by its own sort order, not
  by declaration, so a new account opened on the paywall instead of onboarding. Every guard in
  `src/root.tsx` now names where the app opens (`/sign-in`, `/onboarding` or `/`), and onboarding
  is guarded to signed in and not onboarded. `dev/checks` and `dev/narrate` are declared inside
  the `__DEV__` guard.
- **Dev routes.** `/dev/narrate` is the narrate builder's harness. `/dev/checks`
  (`src/dev-checks.tsx`) narrates the first section of the newest paper in the library and checks
  the word events against the document's sentences, adds an arXiv paper live, and shows what the
  current plan allows. Its spoken text is a stand-in until core's `speech.ts` exists. Both are
  rows in the dev tools.
- **Tests.** `apps/app` now runs `narrate-error.test.ts` and the Swift checks in `pnpm check`.

Checked on "Readaloud iPhone 17 Pro" (iOS 26.5, Metro on 8153, after a clean prebuild):

- Each demo account signs in from the picker and seeds what the manifest says: researcher 6
  papers, 2 folders, 5 with progress, 2 notes; systems 5, 2, 4, 1; maths 4, 2, 3, 1; new nothing,
  and it opens onboarding. Covers are `fixture:<dir>/cover.webp`. A relaunch restores the session.
- Narration of a fixture paper's first section (Mamba's abstract with Samantha): 10 of 10
  sentences rendered, 99.3 s of audio in 1.1 s, timings in sentence order with every word range
  inside its sentence. Played to the end: 232 word events, none outside their sentence, all 10
  sentences in order. ResNet's abstract gave the same result, and a second render came from the
  cache.
- Adding 2401.04088 (Mixtral, not in the fixtures) fetched and parsed live: all four steps done,
  9 sections, 35 references, then its abstract narrated cleanly.
- The plan switch changes gating: trial allows adding and 4x; free with 7 papers refuses with
  "Your plan includes 3 papers. Start a plan to add more."; maths opens expired with top speed 2x
  and voices theo and maren.
- A production export contains no fixture title, demo email or fixture image.

Left for later builders:

- A word's range from the voice includes trailing punctuation ("evaluation."), so the reader's
  underline will cover it unless the reader trims it.
- On a full free plan, adding a paper that's already in the library is refused by the plan check
  before the fake ingest finds the existing copy (adding builder).
- `paste.ts` still has its own sentence splitter; it can move to `splitSentences`.
- Lock screen, headphone, interruption and route-change handling still need a real iPhone.

### 13 November 2026: the Journal kit and Home

- **Kit.** Every file in the kit row of "Who owns which file" exists: `motion.ts`, `type.tsx`,
  `rules.tsx`, `icons.tsx` (all 45 glyphs from the design), `button.tsx` (`Button`, `IconButton`,
  `PlayButton`), `chip.tsx`, `toggle.tsx`, `segmented.tsx`, `option-row.tsx` (`OptionRow`, `Group`),
  `radio.tsx`, `field.tsx` (`Field`, `SearchField`), `top-bar.tsx`, `section-head.tsx`,
  `contents-row.tsx`, `folder-row.tsx` (`FolderRow`, `FolderPaperRow`, `roman`), `sheet-page.tsx`,
  `toast.tsx` (`useToast` plus `<Toast state>` rendered by the screen, so no provider is needed in
  `root.tsx`), `tab-bar.tsx`, `tabs.tsx`, `mini-player.tsx`, `page-thumbnail.tsx`,
  `section-strip.tsx`, `scrubber.tsx`, `speed-slider.tsx` (`snapSpeed`, 0.5 to 4 in 0.05 steps) and
  `cover.tsx`. Sliders use the responder props rather than `PanResponder`, which the React hooks
  lint rejects when its handlers read a ref.
- **Italics.** EB Garamond Italic shares its family name with the upright face, and React Native
  picks the face from the family plus `fontStyle`, so `fontFamily: FONT.serifItalic` alone renders
  upright. Use `SERIF_ITALIC` from `fonts.ts`, which sets both.
- **Fonts before the first screen.** The `expo-font` plugin embeds the files in the app and lists
  them in `UIAppFonts`, so they're registered at launch; nothing loads at runtime.
- **Section heads** on Home are sentence case ("Add a paper"), as `index.html` draws them. The
  design notes call them small capitals, but the page's `font` shorthand on `.j-hd b` resets the
  `.sc` small capitals, so the approved drawing is sentence case. Flipping it is one line in
  `section-head.tsx`. The masthead notes, mini player meta and labels are small capitals, as drawn.
- **Home** (`home.tsx`, built here although the table lists it under adding): masthead with the
  wordmark and "N in progress" counted from progress (`numberWord` in core's new
  `number-words.ts`), the four sources and the "also" line linking to their routes, and Continue:
  the paper being read, then others part-way through by last opened, then papers not started,
  newest first, four rows, finished papers left out. Folios are minutes left at the account's speed
  for papers in progress, the whole paper otherwise. The design draws no covers in these rows, so
  Home shows none; `cover.tsx` is ready for Discover and the player. With no papers, Continue reads
  "Papers you add will appear here."
- **Now reading** (`now-reading.ts`, new): the most recently opened unfinished paper, its section
  ("§4 Empirical Evaluation") from the saved body, and time left from core's `timeline`. Home marks
  it "Paused · §4 …" and the dock shows it in the mini player. Until `playback.ts` exists the mini
  player never claims to play: its title, previous and play buttons all open the reader. The
  playback builder replaces `useNowReading` in `tabs.tsx` and Home with the playback store.
- **Tab bar** is the kit's own (`tabBar` on `Tabs`), with the mini player above it; the add button
  opens `/sheet/add`.
- **Checked** on "Readaloud iPhone 17 Pro" as the researcher, light and dark, against
  `index.html` rendered in Chrome: masthead, rules, sources, Continue with real papers and the mini
  player match. Tab switching and the add sheet open. Routes for every screen already existed.

### 14 November 2026: the reader, the player and playback

Built on `build/v1-reader-player`. No playback builder had run, so this branch also built the
playback pieces the reader needs.

- **Core, additively:** `speech.ts` (`SPEECH_VERSION`, `spokenSentence` with a map from every
  spoken word back to its span and shown word, `wordAt`, `shownWords`), `tex-display.ts`
  (`texToRuns`, `isSimpleTex`, `texToText`), `narration-version.ts` (`settingsVersion`, an FNV
  hash) and `page-estimate.ts` (`estimatePage`, `pagePosition`), with tests, and their exports in
  core's `package.json`. `NarrationUtterance` gained an optional `pauseAfterMs`, so the pauses
  (250, 500 and 800 ms) travel with the request.
- **Playback:** `voice-slots.ts`, `voices-device.ts`, `narration-device.ts` (cache rows in
  `narration_cache`, pruned to 1 GB) and `playback.ts` (the store, `usePlayback`). Sections render
  in parts of up to 60 sentences; two parts are kept queued ahead. Captions, footnotes and headers
  are rendered and played past with `setSkips`; the voice, the citations switch, the references
  switch and the section selection reload at the current sentence. Words per minute are measured
  from each voice's renders, pauses included (about 141 for compact Samantha on the simulator).
  Opening a paper's reader makes it the current paper, pausing another one that was playing.
- **Reader:** `reader.tsx`, `reader-page.tsx` (one `ScrollView` of rows; sentence positions come
  from `onTextLayout` lines, so following lands on the line, also inside lists), `reader-dock.tsx`,
  `math-text.tsx`, `equation.tsx`, `algorithm-block.tsx`, `figure-block.tsx`, `reading-position.ts`
  (time left, page, strip cells, ticks, section times) and `plan-state.ts`. The sheets, the player
  and notes as drawn. Tapping a sentence plays from it; holding one saves it and the sentence
  before it as a note.
- **Checked** on "Readaloud reader-player" (iOS 26.5, Metro on 8155) as the researcher, light and
  dark: resume at the saved sentence, play, word and sentence highlight, following and "Back to the
  current sentence", tap to play, hold to save a note, Sections jump and switch off (collapsed line,
  hatched cell), speed presets while playing, voice change, sample, the player and notes.

Left for the merge step and later builders:

- `tabs.tsx` (kit) still drives the mini player from `useNowReading`; it can read `usePlayback`
  and call `toggle` and `stepSentence(-1)`. Home's minutes use 165 words a minute while the reader
  uses the measured rate, so the two can differ.
- `root.tsx`: give `notes/[id]` a presentation (it opens from the modal player, and Expo Router
  warns that it falls back to a modal).
- The sentence wash appears without the 250 ms fade: nested text can't be animated.
- `readaloud://dev/<account>` isn't routed yet; sign in from the picker.

### 14 November 2026: adding

- **Screens.** `add-sheet.tsx`, `link.tsx` (Paste a link and Upload a file), `scan.tsx`,
  `email-sheet.tsx`, `paste-sheet.tsx` and `processing.tsx`, with their own pieces:
  `start-ingest.ts` (start a job, follow it with `trackJob`, open `/job/[id]`, or the paywall on
  `plan_limit`), `job-steps.tsx` (the progress rule and the timed steps), `choose-sections.tsx`
  ("Choose what to hear"), `job-notice.ts` and `list-label.tsx` (the small-capital label over a
  group of rows).
- **Choose what to hear** saves the section selection to the paper's progress as each switch
  changes, and the skip switches to the account's settings. Section times are for the whole section
  at the account's speed; the button counts only the sections that are on. "Start listening"
  dismisses to Home and pushes `/reader/[id]` with `play=1`; the reader builder decides what
  `play` does.
- **Ended jobs** say what happened in the job's own message and offer what to do instead: "Try
  again" for a failed job, "Paste text" for a web page, back to the link screen for a DOI, and
  "Paste a link" for scans and PDFs.
- **Scan.** `expo-camera` with a framing guide and "Fit the page inside the frame, then tap the
  shutter." on a phone, since there's no page detection yet. Where the camera has no lenses (the
  simulator), development builds show page 1 of the demo papers as the page to photograph, with
  the design's outline and "Page found." line, and the shutter keeps a copy of it. The free and
  expired plans keep the shutter visible and open the paywall. Pages taken end in `needs_server`.
- **Upload.** The picker accepts PDF, Word and EPUB. A PDF goes to ingest (`needs_server`); Word
  and EPUB files are answered on the screen, because `IngestInput` only has a `pdf` file kind.
  Google Drive, Dropbox and Zotero show `connectorMessage`.
- **Notification.** Leaving Processing while a job runs asks for notification permission then, and
  posts "Ready to listen" when the paper is in the library. It sets a foreground notification
  handler when it posts.
- **Fake ingest.** A paper already in the library is found again before the plan check, so a full
  free plan no longer refuses it.
- **Checked** on "Readaloud add-flow" (iOS 26.5, Metro on 8156) as the researcher, light and dark:
  the add sheet, Paste a link, a live arXiv paper (2310.06825, Mistral 7B) fetched, parsed and
  shown in "Choose what to hear", a fixture paper with its timed steps, a section switched off,
  pasted text, a DOI and a scan ending in `needs_server`, the email address copied, and the free
  plan opening the paywall.

For the merge step:

- `root.tsx` presents `job/[id]` as a page sheet, so Processing starts below the status bar; the
  design draws it full screen. `fullScreenModal` would match the drawing.
- "Choose from photos" on the scan screen picks images from Files; `expo-image-picker` would let it
  open Photos.
- A notification response listener at the root could open the paper when "Ready to listen" is
  tapped.
- `IngestInput` could gain Word and EPUB file kinds so uploads all go through ingest.

### 14 November 2026: sign-in, onboarding, the paywall, Folders, Discover and Settings

Built on `build/v1-account-library`, from the kit on `build/v1`.

- **Sign-in** (`sign-in.tsx`) now uses the kit: `Field`, `Button`, `SectionLabel` and `OptionRow`
  rows with the account's initial for the dev-only "Demo accounts" picker. The back button shows
  only on the code step, since sign-in is the first screen when signed out.
- **Onboarding** (`onboarding.tsx`) is the four steps with the dots. Topics set the skips through
  `skipsForTopics` when the person leaves the topics step having changed them. The last step saves
  topics, voice and skips, then opens the paywall; the paywall sets `onboarded` when it closes
  either way. With the current guards onboarding is only reachable signed in, so Welcome's "I
  already have an account" signs out to the sign-in screen. `replay` opens the same screen in a
  native page sheet from Settings and from the account sheet, saves on its last step and closes;
  a `Modal` is used because the onboarding route is guarded to accounts that aren't onboarded.
- **Paywall** (`paywall.tsx`) has three states: the trial offer as drawn, with dates from
  `trialTimeline` ("Today · 14 Nov") and the day 5 copy change; "Choose a plan" after a trial has
  been used (no trial wording, "Not now" instead of the free path); and "You have full access"
  during a trial or plan. The guideline 3.1.2 terms sit under the plans. Starting a trial
  schedules the day 5 local notification (`trial-reminder.ts`). Restore, Terms and Privacy work.
- **Folders** (`library.tsx`): masthead counted from the library, folders with Roman numerals,
  open folders listing their papers, "New folder", and "Recently added" with "Show all". A
  long-press on a folder renames or deletes it; on a paper it moves it (`native-prompts.ts`, the
  system action sheet and text prompt). Open folders are remembered per account on the phone in
  `expo-sqlite/kv-store` (`open-folders.ts`), not in synced settings, because `ReadingSettings`
  has no field for them and core isn't this builder's.
- **Discover** (`discover.tsx`) reads arXiv's API through `packages/arxiv`. "Under 15 minutes"
  keeps papers whose comment gives 4 pages or fewer, since `listeningMinutes` makes 6 pages about
  22 minutes. Listings are cached for ten minutes, because arXiv answered 429 to this Mac during
  testing. Adding starts an arXiv ingest with `trackJob`, shows a spinner, then a check and "Added
  to your library"; `plan_limit` opens the paywall. Search replaces the lists with results.
- **Settings** (`settings.tsx`): every row in the design, then Restore purchase, Your account,
  Sign out and Delete account (both confirmed), and "Developer tools" in development builds. Theme
  has a third option, Auto, so the person can return to following the system, as the 13 November
  decision describes. OpenDyslexic shows "Not available yet" and keeps the current font.
  "Report a mispronounced word" says it isn't available yet. "Cancel any time" opens
  `manageUrl()`.
- **Account sheet** (`account-sheet.tsx`): "Signed in as <email>.", Plan and "See the
  introduction again".
- **Dev tools** (`dev-tools.tsx`) restyled with the kit; behaviour unchanged.
- New files: `section-label.tsx` (the design's `.sect-h`), `initial.tsx`, `reading-fonts.ts`,
  `reading-sample.tsx` (Welcome's demo card and the Settings preview), `skip-rows.ts`,
  `plan-status.ts` (`useEntitlement`, `planLine`, `restorePurchases`), `voice-choices.ts` (slot
  names and accents until `voices-device.ts` answers, and `playVoiceSample`), `status-backdrop.tsx`,
  `native-prompts.ts`, `open-folders.ts`, `trial-reminder.ts`.

Checked on "Readaloud account-library" (iPhone 17 Pro, iOS 26.5, Metro on 8157), light and dark,
against `index.html` rendered in Chrome: the new account through all four onboarding steps and the
paywall to Home; the researcher's Folders, a paper moved by long-press, Settings top to bottom,
the account sheet and the replayed introduction; the maths account's expired paywall, a Discover
add refused by the plan, the stub's yearly plan bought, and the same paper added live from
arXiv; sign-out and sign-in by email and code.

For the merge step and other builders:

- **Kit:** `PageThumbnail`'s `stripe` shadows `width`, so the text columns draw at about a third
  of their width (Discover's cards show it). Renaming its `width` parameter fixes it.
  `FolderRow`'s dotted leader doesn't render: iOS draws a dotted border only when all four sides
  have it. `ContentsRow` and `FolderPaperRow` take no `onLongPress`; `library.tsx` wraps them in a
  `Pressable` with the row's touches off.
- **Voices:** onboarding's samples call `backend.voices.sample`, which rejects until the playback
  builder's `voices-device.ts` exists; the screen shows the error in a toast.
- **Home** (`home.tsx`) could use `StatusBackdrop` so the list doesn't scroll under the clock.
- Not built here: the `readaloud://dev/<account>` deep link, which needs a route in `app/`.

### 14 November 2026: merge of the reader, adding, and account and library

Merged `build/v1-reader-player`, `build/v1-add-flow` and `build/v1-account-library` into
`build/v1`; only this file conflicted. Shared-file changes the builders asked for:

- **Mini player** (`tabs.tsx`) and Home and Folders follow the playback store through
  `useNowReading`, which now prefers the paper loaded in the player and says whether it's playing.
  Previous sentence and play act on the loaded paper; when nothing is loaded yet, play loads the
  paper the person was part-way through and plays it from their place. Home and Folders say
  "Playing" or "Paused".
- **Reader** reads `play=1` (from "Start listening") and starts playing once the paper opens.
- **`root.tsx`**: `notes/[id]` is a modal (it opens from the modal player), `job/[id]` is a full
  screen modal as drawn (Processing now adds the top inset itself), tapping "Ready to listen"
  opens the paper (`notification-opens.ts`), and `readaloud://dev/<account>` works in any session
  state (`dev/[account]`, `dev-links.tsx`; `out` signs out).
- **Signing out** and "Reset to fixtures" stop playback (`closePlayback`), so a paper from one
  account no longer keeps playing in the next.
- **Kit fixes**: `PageThumbnail` no longer shadows its width in `stripe`, and `FolderRow` draws
  its dotted leader with SVG.
- **One file per concept**: `plan-state.ts` folded into `plan-status.ts` (`usePlanState`), and the
  reading fonts, sizes and faces live only in `reading-fonts.ts` (the display sheet, Settings and
  the reader share them). `voice-choices.ts` builds its fallback from `voice-slots.ts`.
- **Scan pages** picks photos with `expo-image-picker` (the system picker, no permission needed).
- **Counts**: `countOf(0, ...)` is "no papers", so Folders reads "no collections" rather than
  "none collections". Home's "none in progress" is unchanged.
- **Page count**: a paper whose source gave no page count (most live arXiv papers) gets one from
  its words (`estimatePageCount`, 330 words a page, measured across the demo papers), so the
  player no longer says "page 1 of 1".

Checked on "Readaloud iPhone 17 Pro" (iOS 26.5, Metro on 8153, after a clean prebuild):

- New account: picker sign-in, all four onboarding steps (a voice sample played without an
  error), the first-time paywall, "Continue with 3 free documents", Home with no papers.
- Added 2401.04088 by link, chose sections, "Start listening" opened the reader already playing.
  Sections and display sheets, dark theme, the player, the speed sheet (2.5x on the free plan
  opens the paywall; 2x applied), the voice sheet (locked voices marked "with a plan"), the mini
  player playing and paused across Home, Discover, Folders and Settings, and resume from the mini
  player after a relaunch.
- Paywall in free, trial ("You have full access" with the dated timeline), active and expired
  ("Choose a plan") through the dev plan switch.
- Researcher: Mamba reader, holding a sentence saves a note, notes from the player, deleting a
  note. Systems: FlashAttention-2's algorithm block. Maths (expired): Adam opens at its saved place in the appendix, maths drawn.
- Processing with "Slow network" showed each timed step, then "Choose what to hear".
- Scan pages: camera prompt, the drawn page, a photo chosen from Photos.

Still open:

- Home's minutes use 165 words a minute; the reader, player and mini player use the voice's
  measured rate (about 140 for compact Samantha), so they can differ by a minute or two. (Fixed
  in QA round 1: Home and Folders use the measured rate once a voice has rendered.)
- No hyphenation on iOS; narrow justified lines (list items) can space out.
- Holding the same sentence twice saves two notes.
- Word and EPUB uploads are answered on the link screen; core's `IngestInput` has only PDF files.
- `react-native-safe-area-context` is 5.10.1 where SDK 58 expects ~5.11.1; it's pinned in the
  catalog to match Oncesaid and LingerCam.
- Lock screen, Now Playing, headphone controls and interruptions still need a real iPhone.

### QA round 1 (14 Nov 2026)

Maestro flows now cover every demo account: sign-in with a code and with the picker, onboarding,
Home, resuming at the saved sentence, listening (the sentence and clock move, previous and next,
speed, voice, a section switched off mid-listen), notes, the mini player across tabs, adding by
link (a fixture and a live paper), paste, scan gating, folders, Discover, Settings carrying into
the reader, the paywall and speed gating in all four plan states, and signing out and switching.

What they found and what changed:

- **Pausing while a section loads** left the old audio playing: `pause()` during "preparing"
  never told the module, and a load that finished after a pause still started playing. Both now
  pause the module.
- **Quick previous/next presses** stepped from a stale place, because the second press ran
  before the module's event arrived. A step now moves the place at once.
- **The player's transport moved** as sentences of different lengths went by, so a tap could land
  on the wrong control. The pull quote has a fixed four-line height and shrinks a long sentence.
- **Note quotes showed TeX** ("2^{10}=1024"); they now show maths as text ("2¹⁰ = 1024"), with a
  core test.
- **Home and Folders minutes** use the voice's measured rate (`wordsPerMinute`) like the player.
- **Onboarding's last Continue** uses `router.navigate`, so a double tap can't stack two paywalls.
- **Accessibility**: voice rows read "Maren, US English" with a "Play a sample" action instead of
  swallowing the sample button; initials are hidden from VoiceOver; onboarding's step dots read
  "Step 1 of 4". A long `SectionLabel` title no longer pushes its link off screen.
- **Dev only**: `readaloud://dev/<account>` takes `reset=1` and `plan=`; Expo Router's
  `REMOVE_ROUTES` warning (from a protected group flipping) is hidden from LogBox.
- The paywall title keeps "7 days" together.

Screenshots of every screen in light and dark are in `.scratchpad/qa/round-1/`, with the design's
renders in `.scratchpad/qa/design/` and side-by-side pairs in `.scratchpad/qa/cmp/` (all ignored
by git).

Still open after this round:

- Discover's "Under 15 minutes" is empty and its rows have no minutes: arXiv's listing gives no
  page counts for most new papers, so there's nothing to estimate from until a paper is fetched.
- The mini player's meta line ellipsizes in the middle ("§4 EMP…VALUATION · 33:13 LEFT") to keep
  the time left visible; the design's section names were short enough not to need it.
- The Processing steps go by in well under a second for fixture and most live papers, so the
  named steps are rarely seen; with "Slow network" the wait is mostly the document download.

### Final check (14 Nov 2026)

On `build/v1` at the end of the build, after 63 confirmed review findings were fixed:

- `pnpm check` passes: core 224 tests, arxiv 79, the narrate module's Swift checks and its
  TypeScript tests, the scripts' tests, and the release bundle check.
- `pnpm flows` passes 17 of 17 flows on "Readaloud iPhone 17 Pro" (iOS 26.5) in about 14 minutes.
- `xcodebuild -workspace Readaloud.xcworkspace -scheme Readaloud -configuration Release
-destination generic/platform=iOS CODE_SIGNING_ALLOWED=NO` succeeds. There's no development
  team in the project, so the build is unsigned; a signed build needs `APPLE_TEAM_ID` set before
  prebuild. In the built app, `main.jsbundle` (Hermes bytecode) has no fixture title, demo email,
  developer tools string or "Demo accounts" label, and no fixture images or documents are
  bundled; the only demo trace is the `demoDomain` string in `src/brand.ts`, which nothing in a
  release build reads.
- Screenshots of the main screens in light and dark are in `.scratchpad/qa/final/` (ignored by
  git).
- `src/placeholder.tsx` and `src/not-built.ts` were removed, as planned, since nothing used them.

Still open:

- Lock screen, Now Playing, headphone controls, interruptions and route changes are built but
  have only been checked in code and on the simulator, which has none of them. They need a run on
  an iPhone.
- Which voices ship (system, licensed or cloud) is undecided; the six slots map to system voices.
- Holding the same sentence twice saves two notes.
- Discover's "Under 15 minutes" is often empty and its rows lack minutes, since arXiv's listing
  gives no page counts for most new papers.
- The Processing steps go by quickly for fixture and most live papers.
- Word and EPUB uploads are answered on the link screen; core's `IngestInput` has only PDFs.
- `react-native-safe-area-context` is 5.10.1 where SDK 58 expects about 5.11.1.
- A release build can't sign in until the HTTP account service exists.
- Before release: the name, bundle id, email-in domain, Terms and Privacy pages and prices are
  placeholders; OpenDyslexic's licence is unchecked.

### 15 November 2026: the API and the test accounts

The fakes are gone. `apps/api` serves account, library sync, documents, the entitlement mirror and
email-in, and the demo accounts are now regular accounts that `pnpm seed` creates there (the
decision is in `decisions.md`).

- **App.** `src/api.ts` is the HTTP client; `http-account.ts`, `http-library-sync.ts` and
  `http-email-in.ts` implement the core interfaces over it. `device-ingest.ts` replaces the fake
  ingest: jobs run on the phone as before and the finished document goes to `POST /v1/documents`.
  `purchases-stub.ts` reads the plan from `GET /v1/entitlement` and buys through the API's
  development stand-in. Covers and figures are `https://` URLs from the API, so `cover.tsx`,
  `figure-block.tsx` and `now-playing-artwork.ts` lost their bundled-image branches.
- **Removed.** `fake-*.ts`, `demo-fixtures.ts`, `demo-accounts-sheet.tsx`, `dev-links.tsx`, their
  routes, `apps/app/fixtures/`, `deleteDatabase`, `deleteAllDocumentFiles` and `resetLibraryCache`.
  The scan screen's simulator pages are now three dev-only images in `assets/dev/`.
- **Seed.** Ids are derived from the email (`stableId`), so a second run writes the same rows,
  tombstones anything else and uploads files only when their content hash changed. A run takes
  about a second.
- **Flows.** The folders are named after the accounts (`amara/`, `daniel/`, `mei/`, `leo/`) and
  `apps/app/flows/run.sh` seeds before each flow. `_as.yaml` launches with the app's data
  cleared and signs in through the screens; `daniel/plans.yaml` checks each plan state with the
  account that has it, and `leo/scan.yaml` signs in as Amara for the trial half. The picker flow
  became `sign-in/switch.yaml` (sign in, sign out, sign in to another account).
- **Not checked:** a real iPhone against the API over the LAN, and the RevenueCat webhook with real
  events (it's covered by tests with RevenueCat's documented fields only).
