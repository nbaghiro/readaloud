# Backend contracts

Every server concern is a TypeScript interface in `packages/core/src/`, implemented in the app and
chosen in `apps/app/src/backend.ts`. The API in `apps/api` now serves account, library sync,
document bodies, the entitlement mirror, email-in and suggestions; ingest, narration and voices
still run on the phone.

This document lists each interface, what stands behind it today, and what's left before it's done,
in the order the work should happen. The interface files are the contract; read them for the full
types. Where this document and an interface disagree, the interface wins and this file is
corrected. Hosting, the production database and storage providers, the email provider and a job
queue are still open; locally the API runs as `.docs/test-accounts.md` describes.

## What every service shares

- **Errors.** Every method rejects only with `ServiceError` (`service-error.ts`), whose `code` the
  screens branch on and whose `message` they may show as it is. The API answers every error with a
  JSON body `{ "code": "...", "message": "...", "retryAfter": 30 }` whose `code` is a
  `ServiceErrorCode` (`ApiError` in `apps/api/src/http.ts`), and `apps/app/src/api.ts` maps it
  straight into a `ServiceError`. A request that never reaches the API (no connection, a 30 second
  timeout) becomes `network` with "You're offline. Check your connection and try again." Messages
  are written for the person using the app, plainly and without em dashes
  (`~/.claude/writing-voice.md`).
- **Status codes.** 400 `invalid`, 401 `unauthorized`, 402 `plan_limit`, 404 `not_found`, 409
  `conflict`, 410 `expired`, 426 `needs_update`, 429 `rate_limited` (with `Retry-After`), 501
  `needs_server` for a source the server doesn't handle yet, 500 `unknown`.
- **Auth.** `Session.token` is opaque to the app and is sent as `Authorization: Bearer <token>`.
  The API keeps only its SHA-256; a session lasts 180 days from its last use. A 401 on any call
  sends the app back to sign-in.
- **Times** are milliseconds since 1970; durations are milliseconds. Synced rows carry
  `updatedAt` and `deletedAt` (a tombstone).
- **Ids.** The phone makes ULIDs for the rows it creates (folders, notes); the server makes UUIDs
  for accounts and documents. Ids inside a parsed document (`S2.B3.1`) are deterministic per parse
  and per `DOCUMENT_MODEL_VERSION`.
- **Where the app finds the API.** `EXPO_PUBLIC_API_URL`, or `http://localhost:8150` in a
  development build. A release build without it rejects every call with `needs_server` ("Signing
  in isn't available in this version yet.").
- **Developer tools.** "Simulate offline" and "Slow network" (`src/network-flags.ts`) apply to
  every call in `api.ts` and to fetching from arXiv. Development builds only.
- **Ports.** The API is on 8150, Postgres on 8151 and storage on 8152. 8153 is Metro.
- **Tests.** `apps/api/src/*.test.ts` run against the Docker services on their own database
  (`readaloud_test`) and bucket (`readaloud-test`), emptied at the start of each run. `pnpm check`
  needs Docker running.

## Build order

1. Account. Done.
2. Library sync. Done.
3. Purchases on the server: the entitlement mirror. Done, apart from setting up RevenueCat itself.
4. Ingest, arXiv first: moves fetching and parsing from the phone to the server. The phone does it
   today and hands the API the parsed document.
5. Ingest, other sources: DOI, web pages, PDFs, scans.
6. Email-in: the address exists; receiving needs the web page and PDF paths from step 5.
7. Narration and voices in the cloud: only if the voices decision chooses cloud voices. The phone
   already narrates on its own, so this can wait longest.
8. Suggestions. A first version is done: a curated list ranked by a scoring function. A
   recommendation engine replaces the ranking behind the same interface when there's enough
   history and catalogue to justify one.

## 1. Account

**Interface:** `packages/core/src/account.ts` (`AccountService`). Rules for codes are in
`sign-in-code.ts` (`CODE_TTL_MS`, `RESEND_AFTER_MS`, `MAX_ATTEMPTS`).

**App:** `apps/app/src/http-account.ts`. The session token is kept in the app's `accounts` table;
`currentSession()` reads it and never touches the network.

**API:** `apps/api/src/accounts.ts`.

| Endpoint                 | Does                                                                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/auth/code`     | Validates the email, allows one code per 30 s per email (429 with `retryAfter`) and ten a day, emails a six digit code valid for 10 minutes, stored as an HMAC. Returns `CodeRequest`. |
| `POST /v1/auth/verify`   | Checks the code (five tries, then it's spent; the try is counted before comparing), deletes it, creates the account on first use and a session. Returns `Session`.                     |
| `GET /v1/account`        | `Account`.                                                                                                                                                                             |
| `PATCH /v1/account`      | `{ name }`, up to 80 characters, empty becomes null.                                                                                                                                   |
| `POST /v1/auth/sign-out` | Ends the session. Best effort: the app signs out locally even when this fails.                                                                                                         |
| `DELETE /v1/account`     | Deletes the account; its sessions, records, documents and entitlement cascade, and its documents' files are removed from storage (App Store guideline 5.1.1(v)).                       |

- **Fixed codes.** Emails listed in `REVIEW_EMAILS` sign in with `REVIEW_CODE` and get no email,
  generalising LingerCam's `REVIEW_EMAIL`. Locally that's the seeded test accounts; in production
  it's the App Review login. Production refuses to start with listed emails and no valid code.
- **Email.** `apps/api/src/mail.ts` sends through `SMTP_URL` when it's set. Without it, outside
  production, the message (and so the code) is written to the API's log.
- **Rate limits** per address and per email are in memory, enough for one API instance. Outside
  production, requests from this machine skip the per-address limits, so the flows can sign in as
  often as they need; the per-email limits and the five tries per code still apply.
- **Left:** the email provider; the token in the Keychain rather than SQLite (it isn't yet,
  partly because the Maestro flows clear the app's data to sign out, and the Keychain survives
  that); sweeping expired sessions and codes.

## 2. Library sync

**Interface:** `packages/core/src/library-sync.ts` (`LibrarySyncService`), with the merge rules in
`sync-merge.ts` (`acceptsIncoming`, `latestPerRecord`, `mergeItemPush`, `PULL_PAGE_SIZE` = 200).

**App:** `apps/app/src/http-library-sync.ts`. `src/sync.ts` pulls after sign-in (every page before
Home shows), on returning to the foreground and every five minutes, and pushes local rows two
seconds after the last change and on going to the background.

**API:** `apps/api/src/library.ts` and `documents.ts`.

| Endpoint                              | Does                                                                                                                                                                                                                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/library/changes?cursor=`     | Records with a sequence after the cursor (all for none), in sequence order, at most 200, with `cursor` and `more`. 409 `conflict` when the cursor is past the account's last sequence (a restored account).                                  |
| `POST /v1/library/changes`            | `{ records }`. Last writer wins by `updatedAt`, in one transaction; returns the kind and id pairs the server kept newer versions of. An `item` push only changes `folderId` and `favourite`, and an item the server didn't make is rejected. |
| `GET /v1/documents/:id?modelVersion=` | The parsed `Document`. 404 when the item is gone or belongs to someone else, 426 `needs_update` when the stored body is another model version.                                                                                               |
| `POST /v1/documents`                  | `{ document }`, a document parsed on the phone, up to 24 MB. See "Ingest" below.                                                                                                                                                             |
| `GET /v1/files/:id/:name`             | A document's cover or figure, with an immutable cache header.                                                                                                                                                                                |

- **Storage.** `records` is keyed by account, kind and id, with `data` as JSONB, `seq`,
  `updatedAt` and `deletedAt`; each write takes the account's next sequence number from
  `accounts.seq` inside the transaction, so a pull sees each change once, deletions included.
  `documents` holds each body's owner, arXiv id, model version and a content hash; the body is
  `documents/<id>/document.json` in storage and its files are `documents/<id>/files/<name>`.
- **Files.** Stored bodies refer to their own files as `asset:<name>`. The API turns those into
  `<PUBLIC_API_URL>/v1/files/<id>/<name>` in pulled items and served bodies, so stored data doesn't
  depend on the address the API is reached at. The files load without a session, because images in
  the app can't send one; document ids are random UUIDs that only the account's library holds.
  Figures of papers added on the phone stay remote arXiv URLs.
- **Body revisions:** `LibraryItem.bodyRevision` is the model version plus the arXiv version
  (`bodyRevision` in core's `library-item.ts`), so the app fetches the body again when either
  changes.
- **Left:** re-parsing stored sources when `DOCUMENT_MODEL_VERSION` rises (the server keeps no
  source yet) and serving older versions meanwhile; compacting tombstones, with 409 for a cursor
  older than the oldest kept sequence; removing a document's files some time after its item is
  deleted; a per-record server version if two phones' clocks start to matter.

## 3. Purchases (server side)

**Interface:** `packages/core/src/purchases.ts` (`PurchasesService`), with every rule about what a
plan allows in `plan.ts` (`effectiveState`, `advanceEntitlement`, `capabilities`, `canAddDocument`,
`canUseVoice`, `maxSpeed`, `canScan`, `trialTimeline`). Free and expired allow 3 papers, Theo and
Maren, speeds to 2x and no scanning; trial and active allow everything; an expired plan keeps every
paper already in the library open.

**App:** `apps/app/src/purchases-revenuecat.ts` when `EXPO_PUBLIC_REVENUECAT_IOS_KEY` is set
(entitlement `full`, offering `default` with `$rc_monthly` and `$rc_annual`, each with a 7 day
trial; `identify` calls `logIn` with the account id). Otherwise `purchases-stub.ts` reads the plan
from the API with the design's placeholder prices, and its purchases go to the development stand-in
below.

**API:** `apps/api/src/entitlement.ts` keeps one `entitlements` row per account (state, product,
expiry, renewal, trial start), as normal account data.

| Endpoint                            | Does                                                                                                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/entitlement`               | The account's `Entitlement`, moved on to now first (`advanceEntitlement`): a period that ended becomes expired, or renews. Free when there's no row.                                     |
| `POST /v1/entitlement/dev-purchase` | The store stand-in, only with `DEV_ROUTES=1` and never in production: the trial the first time, a paid year or month after that.                                                         |
| `POST /v1/webhooks/revenuecat`      | RevenueCat's webhook, checked against `REVENUECAT_WEBHOOK_AUTH`. Purchases, renewals and uncancellations start a trial or active period; cancellations stop renewal; expirations expire. |

- `POST /v1/documents` uses the mirror with `canAddDocument` to answer 402 `plan_limit` when a free
  or expired account already has three live papers.
- **Left:** real products in App Store Connect and RevenueCat, the webhook set up there, real
  prices in place of the placeholders, and the app's own Terms and Privacy pages (`termsUrl` and
  `privacyUrl` in `src/brand.ts` are placeholders). With RevenueCat on, the app reads its plan from
  RevenueCat and the server's mirror follows through the webhook.

## 4. Ingest: arXiv and pasted text

**Interface:** `packages/core/src/ingest.ts` (`IngestService`), with input classification and
every `needs_server` message in `ingest-route.ts`, and the "Found 6 sections..." findings in
`stats.ts`.

**App:** `apps/app/src/device-ingest.ts` runs jobs in the app process and keeps them in memory and
in the app's `ingest_jobs` table; a job left running when the app quits is reported as failed
afterwards.

- An arXiv paper is fetched and parsed on the phone with `packages/arxiv` (`src/live-arxiv.ts`):
  metadata from the arXiv API, the licence from OAI-PMH, full text from `arxiv.org/html/<id>` with
  `ar5iv` as the fallback. Figures stay remote. There's no PDF on the phone, so no page-1 cover: the
  app draws a title page instead.
- Pasted text is parsed on the phone by `documentFromText` in core.
- A paper already in the library is found again, not added twice, and the plan's limit is checked
  on the phone before a job starts.
- The finished document goes to `POST /v1/documents`. The API checks the plan again (402), finds
  an arXiv paper the library already holds, or stores the body and adds the `item` record with a
  new sequence number (`itemFor` in core's `library-item.ts`). The phone then pulls, so the paper
  reaches the library as it would from server-side ingest. When the person leaves the Processing
  screen while a job runs, the app posts a local notification once the paper is in the library
  (`src/job-notice.ts`).

**What moving it to the server takes:**

| Endpoint                          | Does                                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `POST /v1/ingest/jobs`            | Validates with `routeIngest` (400 `invalid`), checks the plan (402 `plan_limit`), returns the `IngestJob`. |
| `GET /v1/ingest/jobs/:id`         | The job.                                                                                                   |
| `GET /v1/ingest/jobs`             | Running jobs and those that ended in the last day, newest first.                                           |
| `POST /v1/ingest/jobs/:id/cancel` | Cancels a running job.                                                                                     |
| `POST /v1/ingest/jobs/:id/retry`  | Starts a failed job again with the same input; 409 for any other state.                                    |

- **`watch`:** the HTTP version polls `GET /v1/ingest/jobs/:id` (every second or so while the
  Processing screen is open). Server-sent events would also fit behind the same method.
- **Jobs:** a queue (LingerCam uses pg-boss) with a worker that runs the four named steps (`fetch`,
  `read`, `structure`, `mark`) and records each step's state and time, since the Processing screen
  draws them. The worker runs `packages/arxiv` in Node, which already works there (the papers
  build uses it), and stores through `storeDocument` in `documents.ts`.
- **Covers and figures:** the papers build (`apps/api/tools/build-papers.ts`) already shows the
  server's work: download the PDF, render page 1 to a 600 px WebP cover, take the page count from
  the PDF, and resize figures to WebP of at most 1200 px. A server version needs the same tools
  (`pdftoppm`, ImageMagick or equivalents) in its worker image.
- **arXiv etiquette:** a `User-Agent` naming the app and a contact, a delay between requests, and
  a cache of sources by arXiv id and version, so a paper added by many people is fetched once.
- **Licences:** each document records its licence (`source.license`). Serving a parsed paper back
  to the person who added it is the expected use; serving it to anyone else is a question for
  later.
- **Notifications:** "Ready to listen" moves from a local notification to an APNs push when the
  job finishes, so it arrives even when the app was closed.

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

**App:** `apps/app/src/http-email-in.ts`. **API:** `apps/api/src/email-in.ts`.

| Endpoint                   | Does                                                                     |
| -------------------------- | ------------------------------------------------------------------------ |
| `GET /v1/email-in`         | The address, the account's email as the only sender, `receiving: false`. |
| `POST /v1/email-in/rotate` | A new local part; the old one stops working at once.                     |

The local part is made when the account is created. The domain is `EMAIL_IN_DOMAIN`, a placeholder
(`inbox.example.com`) until the app has its own; the email sheet says plainly that the address
doesn't receive mail yet.

**Left:**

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

## 8. Suggestions

**Interface:** `packages/core/src/suggestions.ts` (`SuggestionService`: `list(limit)`,
`dismiss(id)`, `added(id)`). The ranking is `rankSuggestions` in `suggestion-ranking.ts`, with
tests beside it.

**App:** `apps/app/src/http-suggestions.ts`. `src/suggestions-feed.ts` keeps the last list in
memory and asks again when Home or the Suggestions screen comes into view, when the library changes
and after a pull. Adding runs the same arXiv ingest as Discover (`src/arxiv-add.ts`), and calls
`added` once the paper is in the library, so a failed fetch doesn't hide the suggestion.

**API:** `apps/api/src/suggestions.ts`, with the candidates in `suggestion-catalogue.ts`.

| Endpoint                           | Does                                                                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/suggestions?limit=`       | `{ suggestions }`, best first, 5 by default and at most 100. Counts an impression for each paper returned.                  |
| `POST /v1/suggestions/:id/dismiss` | Stops suggesting the paper. 204; 404 for an id that isn't in the catalogue. Old-style ids (`math/0303109`) are URL-encoded. |
| `POST /v1/suggestions/:id/add`     | Records that the person added it from a suggestion. 204.                                                                    |

**What v1 does.** The candidates are 71 well-known arXiv papers across machine learning, language,
vision, systems, optimisation, geometry and quantum computing. Each id, title, author list, year
and category was taken from arXiv's API on 15 November 2026, and each is marked as a paper, an
overview (surveys, tutorials, lecture notes) or a technical report. `rankSuggestions` scores each
one in two parts:

- **Category, 0 to 3.** Each library paper counts 1 towards its primary arXiv category, 2 once
  listened to and 3 once finished, and half that towards its other categories. A candidate's match
  is its best category by those counts (its own secondary categories at half), plus a quarter of
  what its other categories add. The best match is scaled to 3.
- **Onboarding topics, 0 to 1.** "Textbooks and lecture notes" adds 1 to overviews, "Technical
  articles" adds 0.5 to overviews and "Specs and reports" adds 1 to technical reports. "Research
  papers", "Email newsletters" and "Books" say nothing about which paper to pick, so they add
  nothing.

Papers are picked best first; each pick lowers the others matched through the same category by 1,
so one field doesn't fill the list. Ties keep the catalogue's editorial order, which is also the
whole ranking for an empty library with no telling topics: a spread of one well-known paper per
field. Papers in the library (by arXiv id, any version), dismissed or added from a suggestion are
never returned. Each suggestion carries a plain reason ("cs.LG, like papers you've finished", "An
overview of its field", "A well-known paper in quant-ph"), which the Suggestions screen shows.

**Signals stored.**

- The onboarding topics, the library and listening progress are already on the server as synced
  records (the `settings`, `item` and `progress` kinds), so nothing new is stored for them.
- `suggestion_signals`, one row per account and arXiv id: `shown_count`, `first_shown_at` and
  `last_shown_at` (each list served counts once, whether or not every row was on screen),
  `dismissed_at` and `added_at`. Deleting the account deletes them; `pnpm seed` clears them for the
  test accounts.

**Limits of v1.** arXiv categories are coarse: cs.LG covers most of machine learning, so a systems
reader and a diffusion reader with cs.LG libraries get similar lists. The onboarding question asks
what kind of material someone reads, not which fields, so an empty library gets the editorial
spread. The catalogue is small and fixed, nothing recent is suggested (Discover covers new
papers), and impressions are counted per list served rather than per row seen.

**What a recommendation engine would add.**

- **Paper text.** Embeddings of each paper's title, abstract and parsed sections, so similarity
  comes from content rather than categories. The server already stores parsed bodies.
- **Co-listening.** Papers that people who finished one paper also finished, from progress records
  across accounts, once there are enough accounts for it to mean something and with care for what
  that reveals.
- **Recency and popularity.** New arXiv papers in the reader's fields, weighted by citations or by
  how many people add them, fetched and parsed on the server with the ingest work in step 4.
- **Cold start.** Asking for fields during onboarding, or using the first added paper, and
  exploring a little across fields until the library says more.
- **Learning from feedback.** `suggestion_signals` already records served, dismissed and added per
  paper; per-row impressions from the app, and listening after an add, would show which
  suggestions were useful rather than only accepted.
