# Backend contracts

The starting point for the backend work. The first build has no server: every server concern is
a TypeScript interface in `packages/core/src/`, implemented in the app by a fake (or, for
narration and voices, by the phone itself) and chosen in `apps/app/src/backend.ts`. A real backend
replaces each fake with an HTTP implementation in that one file, and no screen changes.

This document lists each interface, what stands behind it today, and what a server has to do to
take its place, in the order the work should happen. The interface files are the contract; read
them for the full types. Where this document and an interface disagree, the interface wins and
this file is corrected.

Nothing here is built yet. Endpoints, tables and job names below are proposals that follow from
the interfaces and from what the fakes already do; hosting, the database product, the email
provider and the queue are still open.

## What every service shares

- **Errors.** Every method rejects only with `ServiceError` (`service-error.ts`), whose `code` the
  screens branch on and whose `message` they may show as it is. An HTTP implementation should
  return a JSON body `{ "code": "...", "message": "...", "retryAfter": 30 }` on every error and map
  it straight into a `ServiceError`. A request that never reaches the server (no connection, a
  timeout) becomes `network` with "You're offline. Check your connection and try again." Messages
  are written for the person using the app, plainly and without em dashes
  (`~/.claude/writing-voice.md`).
- **Suggested status codes.** 400 `invalid`, 401 `unauthorized`, 402 `plan_limit`, 404
  `not_found`, 409 `conflict`, 410 `expired`, 426 `needs_update`, 429 `rate_limited` (with
  `Retry-After`), 501 `needs_server` for a source the server doesn't handle yet, 500 `unknown`.
- **Auth.** `Session.token` is opaque to the app and is sent as `Authorization: Bearer <token>`.
  A 401 on any call sends the app back to sign-in.
- **Times** are milliseconds since 1970; durations are milliseconds. Synced rows carry
  `updatedAt` and `deletedAt` (a tombstone).
- **Ids.** The phone makes ULIDs for the rows it creates (folders, notes); the server makes the
  ids of accounts, documents and jobs. Ids inside a parsed document (`S2.B3.1`) are deterministic
  per parse and per `DOCUMENT_MODEL_VERSION`.
- **How the fakes behave.** `apps/app/src/fake-server.ts` gives every fake call a 150 to 600 ms
  wait (1.5 to 3 s with "Slow network" in the dev tools) and fails it with `network` while
  "Simulate offline" is on. The fakes keep their state in their own SQLite database on the phone,
  `fake-server.db`, apart from the app's `readaloud.db`, so the app only ever sees what a server
  would send it. Its tables (`server_accounts`, `server_codes`, `server_sessions`,
  `server_records`, `server_documents`, `server_jobs`, `server_sequence`) are listed in
  `plan-v1.md` under "Local database" and are a reasonable first draft of the server schema.
- **Ports.** Local development of the backend uses 8150 to 8152 and 8154 to 8159 (8153 is Metro).

## Build order

1. Account: nothing else can authorise a call without it.
2. Library sync: the app's whole library, progress, notes and settings live behind it.
3. Purchases on the server: a mirror of the store's entitlement, which ingest needs to enforce
   the free plan's limit.
4. Ingest, arXiv first: moves fetching and parsing from the phone to the server.
5. Ingest, other sources: DOI, web pages, PDFs, scans.
6. Email-in: needs the web page and PDF paths from step 5.
7. Narration and voices in the cloud: only if the voices decision chooses cloud voices. The phone
   already narrates on its own, so this can wait longest.

## 1. Account

**Interface:** `packages/core/src/account.ts` (`AccountService`). Rules for codes are in
`sign-in-code.ts` (`CODE_TTL_MS`, `RESEND_AFTER_MS`, five tries per code, `checkCode`).

**Today:** `apps/app/src/fake-account.ts`. `requestCode` creates the account on first use and
stores a code; no email is sent. In development every code is `000000`, and the four demo emails
accept `000000` at any time without a request (that's what the sign-in screen's "Demo accounts"
picker uses). A demo account is seeded from the fixtures on its first sign-in. The session token is
kept in the app's `accounts` table. In a release build `requestCode` rejects with `needs_server`
("Signing in isn't available in this version yet."), so a release build can't sign in until this
service exists.

**What the server must do:**

| Endpoint                 | Does                                                                                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/auth/code`     | Validates the email, rate-limits to one code per 30 s per email (429 with `retryAfter`), creates the account on first use, emails a six digit code valid for 10 minutes. Returns `CodeRequest`. |
| `POST /v1/auth/verify`   | Checks the code (five tries, then the code is spent), deletes it, creates a session and returns `Session`.                                                                                      |
| `GET /v1/account`        | `Account`.                                                                                                                                                                                      |
| `PATCH /v1/account`      | `{ name }`, up to 80 characters, empty becomes null.                                                                                                                                            |
| `POST /v1/auth/sign-out` | Ends the session. Best effort: the app signs out locally even when this fails.                                                                                                                  |
| `DELETE /v1/account`     | Deletes the account and everything stored for it: records, documents and their files, jobs, uploads, narration audio, email-in address (App Store guideline 5.1.1(v)).                          |

- **Storage:** accounts, codes (hashed), sessions (token hashed, revocable).
- **Jobs:** sending the code email. The email provider is open.
- **Also:** the email-in local part (`forwardingLocalPart` in core) is made when the account is
  created.
- `currentSession()` never touches the network in either implementation; it reads the token the
  phone keeps. The HTTP version should keep the token in the Keychain rather than SQLite.
- When the HTTP account service is in, `demoSignIn` in `backend.ts` becomes null by itself, and
  the demo picker and the development code note disappear. Demo accounts on a real server, if
  wanted, would be a separate decision.

## 2. Library sync

**Interface:** `packages/core/src/library-sync.ts` (`LibrarySyncService`), with the merge rules in
`sync-merge.ts` (`acceptsIncoming`, `latestPerRecord`, `mergeItemPush`, `PULL_PAGE_SIZE` = 200).

**Today:** `apps/app/src/fake-library-sync.ts` keeps records in `server_records` with a
per-account sequence number; the cursor is the last sequence number the app has seen. Document
bodies are bundled fixtures (`fixture:<arxivId>`) or JSON files the fake wrote after a live import
(`file:` sources in `server_documents`). `src/sync.ts` in the app pulls after sign-in (every page
before Home shows), on returning to the foreground and every five minutes, and pushes local rows
two seconds after the last change and on going to the background.

**What the server must do:**

| Endpoint                              | Does                                                                                                                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/library/changes?cursor=`     | Records with a sequence after the cursor (all for none), in sequence order, at most 200, with `cursor` and `more`. 409 `conflict` when the cursor can't be used (compacted tombstones, a restored account).                                         |
| `POST /v1/library/changes`            | `{ records }`. Last writer wins by `updatedAt`, applied in one transaction; returns the `rejected` kind and id pairs the server kept newer versions of. For an `item`, only `folderId` and `favourite` are taken; the server owns the other fields. |
| `GET /v1/documents/:id?modelVersion=` | The parsed `Document` in that model version. 404 when the item is gone, 426 `needs_update` when the server can't serve that version.                                                                                                                |

- **Record kinds:** `item`, `folder`, `progress`, `note`, and one `settings` record per account
  (id `settings`). Every write to a record takes the account's next sequence number, so a pull
  sees each change once, deletions included.
- **Storage:** a records table keyed by account, kind and id, with `data` as JSON, `seq`,
  `updatedAt` and `deletedAt`; a per-account sequence; document bodies as JSON in object storage,
  one per document and model version; covers and figures in object storage behind URLs the app can
  load (`Document.cover.uri` and figure image refs become `https://` URLs, which the reader already
  handles for live arXiv papers).
- **Body revisions:** `LibraryItem.bodyRevision` must change whenever the stored body changes (a
  new arXiv version, a parser fix that raises `DOCUMENT_MODEL_VERSION`), so the app fetches the
  body again. The fake uses the model version plus the arXiv version.
- **Model versions:** when the parser raises `DOCUMENT_MODEL_VERSION`, the server re-parses from
  the saved source and should keep serving the older version to older apps for a while, or answer
  426 so the app asks for an update.
- **Compaction:** tombstones can be dropped after a while; a cursor older than the oldest kept
  sequence gets 409, and the app reloads everything while keeping its unpushed edits.
- **Clocks:** `updatedAt` is the phone's clock, so two phones settle on the later clock. A
  per-record server version would replace this if conflicts start to matter.

## 3. Purchases (server side)

**Interface:** `packages/core/src/purchases.ts` (`PurchasesService`), with every rule about what a
plan allows in `plan.ts` (`effectiveState`, `capabilities`, `canAddDocument`, `canUseVoice`,
`maxSpeed`, `canScan`, `trialTimeline`). Free and expired allow 3 papers, Theo and Maren, speeds to
2x and no scanning; trial and active allow everything; an expired plan keeps every paper already in
the library open.

**Today:** this service stays on the phone. `apps/app/src/purchases-revenuecat.ts` is used when
`EXPO_PUBLIC_REVENUECAT_IOS_KEY` is set (entitlement `full`, offering `default` with
`$rc_monthly` and `$rc_annual`, each with a 7 day trial; `identify` calls `logIn` with the account
id). Otherwise `purchases-stub.ts` keeps the entitlement in the account's fake server row with the
design's placeholder prices, and the dev tools switch it between free, trial, active and expired.
The fake ingest asks `backend.purchases` for the state when it checks the document limit.

**What the server must do:**

- Receive RevenueCat webhooks (`POST /v1/webhooks/revenuecat`, verified with the shared secret)
  and keep each account's entitlement: state, product, expiry, renewal and trial start. The app's
  user id in RevenueCat is the account id, so no extra mapping is needed.
- Use that entitlement with `plan.ts` (it's plain TypeScript and can run on the server) to reject
  `POST /v1/ingest/jobs` with 402 `plan_limit` when a free or expired account already has three
  live items.
- Nothing in `PurchasesService` itself has to change: the HTTP backend keeps using RevenueCat on
  the phone, and the stub stays for development.
- Before release: real products in App Store Connect, real prices in place of the placeholders,
  and the app's own Terms and Privacy pages (`termsUrl` and `privacyUrl` in `src/brand.ts` are
  placeholders).

## 4. Ingest: arXiv and pasted text

**Interface:** `packages/core/src/ingest.ts` (`IngestService`), with input classification and
every `needs_server` message in `ingest-route.ts`, and the "Found 6 sections..." findings in
`stats.ts`.

**Today:** `apps/app/src/fake-ingest.ts` runs jobs in the app process and keeps them in
`server_jobs`; a job left running when the app quits is marked failed on the next launch.

- An arXiv paper in the demo fixtures (development builds) is copied into the account with short
  waits per step.
- Any other arXiv paper is fetched and parsed on the phone with `packages/arxiv`
  (`src/live-arxiv.ts`): metadata from the arXiv API, the licence from OAI-PMH, full text from
  `arxiv.org/html/<id>` with `ar5iv` as the fallback. Figures stay remote. There's no PDF on the
  phone, so no page-1 cover: the app draws a title page instead.
- Pasted text is parsed on the phone by `documentFromText` in core.
- A paper already in the library isn't added twice.
- A finished job writes a server document and an `item` record, so the paper reaches the library
  through the next pull, as it would from a server. When the person leaves the Processing screen
  while a job runs, the app posts a local notification once the paper is in the library
  (`src/job-notice.ts`).

**What the server must do:**

| Endpoint                          | Does                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `POST /v1/ingest/jobs`            | Validates with `routeIngest` (400 `invalid`), checks the plan (402 `plan_limit`), returns the `IngestJob`. |
| `GET /v1/ingest/jobs/:id`         | The job.                                                                                                   |
| `GET /v1/ingest/jobs`             | Running jobs and those that ended in the last day, newest first.                                           |
| `POST /v1/ingest/jobs/:id/cancel` | Cancels a running job.                                                                                     |
| `POST /v1/ingest/jobs/:id/retry`  | Starts a failed job again with the same input; 409 for any other state.                                    |

- **`watch`:** the interface says the HTTP version polls `GET /v1/ingest/jobs/:id` (every second
  or so while the Processing screen is open). Server-sent events would also fit behind the same
  method.
- **Jobs:** a queue with a worker that runs the four named steps (`fetch`, `read`, `structure`,
  `mark`) and records each step's state and time, since the Processing screen draws them. The
  worker runs `packages/arxiv` in Node, which already works there (the demo build uses it).
- **Covers and figures:** the demo build (`scripts/build-demo.ts`) already shows the server's
  work: download the PDF, render page 1 to a 600 px WebP cover, take the page count from the PDF,
  and resize figures to WebP of at most 1200 px. A server version needs the same tools (`pdftoppm`,
  ImageMagick or equivalents) in its worker image.
- **arXiv etiquette:** a `User-Agent` naming the app and a contact, a delay between requests, and
  a cache of sources by arXiv id and version, so a paper added by many people is fetched once.
- **Licences:** each document records its licence (`source.license`). Serving a parsed paper back
  to the person who added it is the expected use; serving it to anyone else is a question for
  later, and the demo fixtures must never ship.
- **Notifications:** "Ready to listen" moves from a local notification to an APNs push when the
  job finishes, so it arrives even when the app was closed.
- **On success:** store the body in object storage, add the `item` record with a new sequence
  number, and set the job's `documentId` and `findings`.

## 5. Ingest: DOI, web pages, PDFs and scans

**Today:** each ends in `needs_server` with a message that says what the person can do instead
(the messages are in `ingest-route.ts`). Zotero, Google Drive and Dropbox don't start a job at all;
the screen shows the same kind of message.

**What the server must do:**

- **DOI:** resolve through doi.org or Crossref to the publisher's page or an open-access copy, then
  take the web page or PDF path. A DOI that points at arXiv is already routed to arXiv.
- **Web pages:** fetch, extract the article, and build a `Document` from it.
- **PDFs and scans:** need uploads. `IngestInput` carries local `fileUri`s today; the HTTP
  implementation should upload first (`POST /v1/uploads` returning a pre-signed URL and a file id)
  and send the job with file ids. That's a change inside the HTTP client, not the interface, unless
  resumable uploads need more. Then text extraction (PDF text layer, OCR for scans), maths
  recognition, section and reference detection into the core model. This is the largest piece of
  backend work and the one that most affects quality.
- **Connected libraries** (Zotero, Google Drive, Dropbox): OAuth, a token store and import jobs.
  No interface exists for them yet; add one to core when the work starts.

## 6. Email-in

**Interface:** `packages/core/src/email-in.ts` (`EmailInService`).

**Today:** `apps/app/src/fake-email-in.ts` returns `<local part>@inbox.example.com` (the domain
is a placeholder in `src/brand.ts`) with the account's email as the only allowed sender and
`receiving: false`; `rotate()` makes a new local part. The email sheet says plainly that the
address doesn't receive mail yet.

**What the server must do:**

| Endpoint                   | Does                                                 |
| -------------------------- | ---------------------------------------------------- |
| `GET /v1/email-in`         | The address, allowed senders and `receiving: true`.  |
| `POST /v1/email-in/rotate` | A new local part; the old one stops working at once. |

- **Receiving:** an inbound mail route for the app's own domain (the provider is open). Drop mail
  from senders not on the list, then turn each message into an ingest job: links to arXiv become
  arXiv jobs, PDF attachments become PDF jobs, and the message body becomes a web page or pasted
  text job.
- **Before it ships:** the app's own domain, and the email sheet's copy changed back to the
  design's wording once mail is received (the change is listed in `plan-v1.md`).

## 7. Narration and voices in the cloud

**Interfaces:** `packages/core/src/narration.ts` (`NarrationService`) and `voices.ts`
(`VoicesService`).

**Today:** both run on the phone. `src/narration-device.ts` calls the `narrate` module, which
renders each section (or each part of up to 60 sentences) with `AVSpeechSynthesizer` into
`audio.m4a` plus `timings.json` with every utterance's and word's start and end, cached under
`<Caches>/narration/<documentId>/<sectionId>/<voiceId>/<settingsVersion>/` and kept under 1 GB.
`src/voices-device.ts` maps the design's six slots to the best installed English system voices
(`src/voice-slots.ts`). Playback, speed (0.5x to 4x), the lock screen and interruptions stay in
the module whichever voices are used.

**Which voices ship is an open decision** (system, licensed or cloud). If cloud voices are chosen,
the server must:

- `POST /v1/narration` with a `NarrationRequest` (the utterances' text comes from core's speech
  functions on the phone, so the server reads exactly what the reader shows). Return, or start a
  job for, an audio file URL and `UtteranceTiming[]` in the same shape as `timings.json`. The HTTP
  `NarrationService` downloads the audio into the same cache layout, so the player doesn't change.
- Cache audio by the request key (`narrationKey`), since the same section, voice and settings
  version give the same audio for everyone who has the paper.
- `GET /v1/voices` with the slots resolved to cloud voices (`quality: "cloud"`), and a sample per
  voice.
- Consider the plan rules (`canUseVoice`) and cost per character when deciding what is rendered
  ahead of the listener.
