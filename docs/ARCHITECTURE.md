# Architecture

The current migration runs on AWS Amplify Gen 3: React + Vite in `src/`, a Node.js 24 compute API in `functions/bol/`, Better Auth, PostgreSQL and the Data API. The Gen 2 app on `main` remains live and unchanged. The README has the [current service summary](../README.md#how-it-works); [GEN3_MIGRATION.md](GEN3_MIGRATION.md) maps every Gen 2 resource to its replacement.

```mermaid
flowchart LR
  P[Parent] --> UI[React + Vite PWA]
  T[Therapist] -->|verified email, active share| API
  UI -->|auth and owner-scoped rows| AUTH[Better Auth + Data API]
  AUTH --> PG[(PostgreSQL + RLS)]
  UI -->|signed-in API calls| API[Node.js 24 compute<br/>Hono at /api]
  UI <-->|offline board, media, queued taps| IDB[(IndexedDB)]
  API -->|short-lived URLs| S3[(Private S3 media)]
  API --> REK[Rekognition]
  API --> BED[Bedrock Nova Lite]
  API --> POL[Polly]
  EV[EventBridge / Alexa] -.-> BR[Bridge Lambda<br/>pending deployment]
  BR -.-> API
```

The app's `/api` endpoints run in Amplify's Node.js compute. The separate Lambda in `infra/bridge.yaml` is only a target for EventBridge Scheduler and Alexa Smart Home; it forwards those requests to the compute API. That bridge is not deployed yet, so the weekly automatic report and Alexa Smart Home flow are not active in this preview.

The current Gen 3 Alexa account-linking and pending bridge setup are described in [ALEXA.md](ALEXA.md).

## The three main flows

**Scene → board.** The phone shrinks the photo to a JPEG and uploads it using a short-lived URL for `media/{userId}/scenes/`. It calls `POST /api/make-cards` with its Better Auth token. The compute API checks ownership, spends quota through one atomic Postgres operation, uses Rekognition for boxes and Nova Lite for names, then returns suggestions. The parent reviews them; the browser crops saved cards from the same photo.

**Offline board and sync.** The board, its photos and its recordings are copied into IndexedDB, and recordings are decoded into memory when the board opens, so a tap speaks with no network. Taps and sentences queue on the phone and merge into that day's `UsageDay` row every 60 seconds, on reconnect and on reopen. They leave the queue only after the row is saved. Child mode sits outside the sign-in screen, so an expired token offline never shows a login page. (Step 3)

**Weekly report.** The parent can generate up to three reports a day with `POST /api/report`. The API reads usage and cards using its server-only Data API client, computes numbers with the same `src/lib/stats.ts` used by the browser, asks Nova Lite for a short note, validates it and saves a report. The Sunday schedule forwards to the same API through the bridge Lambda; it remains pending deployment. Numbers never depend on the AI, and a note that fails validation is omitted.

## Design decisions

- **Cards never move.** A child who can't read finds "water" by where it is. Nothing reorders, sorts or reflows the grid: not a tap, not glow, not a resize (a size that would push a card off is disabled), not a new card (it takes the next free cell). Frequent cards glow in place instead. `BoardGrid.test.tsx` and `grid.test.ts` guard this.
- **Rekognition for boxes, Nova for words.** Rekognition gives pixel boxes for everyday objects for $0.001 a photo, but its labels are generic English ("Cutlery"). Nova Lite sees each crop and names it in the family's language ("चम्मच"), which no Rekognition label can do. The split also keeps the expensive call small: one Nova request per scene, with only the crops.
- **The browser never calls an AI service.** Rekognition, Bedrock and Polly calls are in the server API. It verifies the caller's signed token and checks ownership in the database; atomic daily quotas live in the server-only `ai_quota` table. A failed call is refunded.
- **The demo makes no AI or backend calls.** `/demo` is static files generated once by `scripts/build-demo-assets.ts`, and `e2e/demo.spec.ts` fails if it requests anything outside its own origin. A judge, or a curious parent, can't run up a bill or see anyone's data.
- **Owner-only data.** PostgreSQL RLS restricts normal tables to `auth.uid()`, and media keys are scoped to `media/{userId}/`. The API checks active shares, verified email and expiry on every therapist request, then returns a read-only bundle with 15-minute photo links. The API's server-only database client bypasses RLS, so its queries explicitly filter by owner.
- **The parent's voice, not a clone.** Recordings are the parent's own 3-second clips. Polly is a stopgap for cards with no recording. A recording always replaces a Polly one, and the therapist view never carries the recordings.
- **Plain numbers first, AI note second.** Everything a parent or therapist might act on (taps, words, sentences) is computed in code and unit-tested. The model only writes three sentences (under 70 words, no clinical terms) about those numbers, and a note that fails the checks is dropped rather than shown.

## Gen 2 implementation history

The sections below describe how the original Gen 2 app was built. They are retained as historical context; the current Gen 3 equivalents are in [GEN3_MIGRATION.md](GEN3_MIGRATION.md).

### Step 1

- Auth: Cognito email login, groups `parents` and `therapists`. A post-confirmation Lambda adds every new user to `parents`.
- Hosting: Amplify Hosting, `amplify.yml` runs `ampx pipeline-deploy` then `vite build`.

### Step 2

- Data (AppSync + DynamoDB, owner auth on every model): `Child`, `Board`, `Card`, `UsageDay`, `Report`, `Share`. Every child-scoped model has a `childId` secondary index, so a board loads in one query.
- `AiQuota`: a plain DynamoDB table (TTL) defined in CDK, not a data model, so no client can read or reset its own quota. Only Lambdas get access.
- Storage: one S3 bucket. Each signed-in identity can only read, write and delete under `media/{identityId}/`.
- Auth: Cognito groups are app labels only. The identity pool gives every signed-in user the authenticated role, with no group role mapping, so the per-identity S3 grant applies to parents too.
- Core words: 8 fixed cards (`src/lib/grid.ts`) seeded in the child's home language. They live in their own row outside the board grid and never move. Resizing the grid never moves cards and refuses to shrink below a placed card.
- `scripts/verify-isolation.ts` proves one parent can't see or change another parent's data or files.

Scene-to-board flow and weekly report are documented as they are built.

### Step 3

- **Child mode** (`/app/board`) is outside the sign-in screen. Amplify keeps tokens but throws once the access token expires with no network, so wrapping it in the Authenticator would show a sign-in page offline after about an hour. It reads the board from IndexedDB, then syncs.
- **Device copy** (`src/lib/db.ts`, Dexie): `boards` (child, board, cards snapshot), `blobs` (card photos and recordings by S3 path), `events` (usage not yet synced). Sign-out clears all of it.
- **Speaking** (`src/lib/voice.ts`): recordings are decoded into Web Audio buffers when the board loads, so a tap plays from memory. A card without a recording uses the phone's speech voice (home language if the phone has it, otherwise the English word). Polly arrives in Step 5.
- **Usage sync** (`src/lib/sync.ts`): taps, sentences and new cards queue in IndexedDB. Every 60 s, on reconnect and when the app is reopened, events are merged into that day's `UsageDay` row (`mergeUsage`) and removed only after the row is saved.
- **Adding cards** (`/app/edit`): photo → square crop → WebP ≤ 200 KB in the browser (`cropToCard`, reused for scene cards in Step 4) → S3 `media/{identityId}/images/` → next free cell. Voices are recorded press-and-hold (max 3 s) and uploaded to `media/{identityId}/audio/`.
- **PWA**: `vite-plugin-pwa` precaches the app shell; the installed app opens at `/app/board`.

### Step 4

Snap a scene turns one photo into suggested cards. The browser never talks to Rekognition or Bedrock; it calls one authenticated GraphQL mutation, `makeCards(imageKey, mode, childId)`, backed by a Lambda in `amplify/functions/makeCards`.

1. **Browser** shrinks the photo to a JPEG of at most 2048 px (Rekognition accepts JPEG and PNG only) and uploads it to `media/{identityId}/scenes/`, tagging the object with the owner's Cognito sub.
2. **Lambda checks**: the Child row's `owner` is the caller; the photo's `owner` metadata is the caller's sub (so nobody can scan another parent's photo); then spends one unit of the daily quota with a single conditional DynamoDB write (30 per day per parent; a failed scan is refunded).
3. **Rekognition** `DetectLabels` (confidence ≥ 70, up to 30 labels). Only labels with a bounding box count. People, body parts and room words are dropped, boxes under 1% or over 60% of the photo are dropped, boxes with IoU > 0.6 are merged, and the 8 best by confidence × area are kept. If nothing is left (or the mode is `single`) the whole photo becomes one card.
4. **Crops** are cut in the Lambda with `jpeg-js` (pure JavaScript, so nothing native has to be built for Linux on a Windows machine) because Nova needs to see each object. The cards the parent saves are cropped again in the browser from the same photo, so the Lambda never returns image data.
5. **Nova Lite** names every crop in one Converse call using the prompt in `docs/ai-prompts/card-naming.md`. The reply is validated with zod and retried once if it can't be parsed.
6. The result is `{ error?, cards: [{ box, label, labelLocal, category, confidence }] }`. Known refusals come back as `error` (`QUOTA_EXCEEDED`, `NOT_FOUND`, `BAD_REQUEST`, `FAILED`) instead of a GraphQL failure.

The parent reviews the suggestions on `/app/snap` (tick, rename, recolour, draw a missing box), then the cards take the next free cells and `/app/edit?queue=…` steps through recording a voice for each. If the scan can't run (quota, network, timeout), the same screen lets the parent draw a box and type the word by hand.

The Bedrock model ID lives in one constant, `NOVA_MODEL_ID` in `amplify/functions/makeCards/config.ts`. The function sits in the `data` resource group so it shares a stack with the tables it reads.

### Step 5

**Computer voice for cards with no recording.** `speakFallback(cardId)` is an authenticated mutation backed by `amplify/functions/speakFallback`.

1. The Lambda reads the caller's own Card row (so the text comes from the database, never from the request, and the function is not a free text-to-speech service) and spends one unit of a separate Polly quota (300 a day per parent, same atomic helper as Snap a scene: `amplify/functions/shared/quota.ts`).
2. `pickSpeech` chooses what Polly says. Polly's Indian neural voice Kajal speaks English and Hindi. Hindi cards with a Hindi word are spoken in Hindi; every other card (Kannada, Tamil, Telugu, Marathi, which have no Polly voice) is spoken in English and flagged `needsRecording`.
3. The MP3 comes back as base64 (about 5 KB). The browser saves it with the parent's own access at `media/{identityId}/audio/{cardId}-polly.mp3` and sets `audioSource = 'polly'`, so the function needs no S3 write access.
4. `useBoard` runs this (`src/lib/fallback.ts`) whenever a board loads online, for every card whose `audioSource` is `none`, one at a time. It re-reads each card first so a voice the parent just recorded is never replaced, and it pauses for 10 minutes after any failure. A parent's recording always replaces a Polly one (and deletes the Polly file).
5. For a card spoken in a language other than its own, the edit screen says "Record your voice for the Kannada word".

**The demo** (`/demo`) is static. `scripts/build-demo-assets.ts` writes everything under `public/demo/` once: a WebP picture per card (Twemoji), one Polly MP3 per word, the breakfast-table photo, the four scene cards (box and words are what Rekognition and Nova returned for that photo) and a sample week. The page fetches `demo-board.json` and the files next to it, reuses `BoardGrid` and `SentenceStrip`, and keeps taps in React state only. `e2e/demo.spec.ts` fails if the demo makes any request outside its own origin.

`ReportView` draws a week (numbers, two charts, the coach note) with plain CSS bars. The demo feeds it sample data; the real report page uses it too (Step 6).

### Step 6

**Numbers.** `src/lib/stats.ts` is pure and shared: the browser and the Lambda import the same file. `weekStats` turns `UsageDay` rows (taps per card per hour) into the week's totals; `glowCardIds` picks the cards for the current hour. `docs/ai-prompts/coach-note.md` holds the prompt.

**Report.** `amplify/functions/weeklyReport` is one Lambda with two entry points.

1. **Sunday 20:00 IST** (EventBridge schedule `30 14 ? * 1 *`, UTC): scans the Child table, and for each child with taps that week (five at a time) builds a report.
2. **`generateReport(childId, endDate)`**: an authenticated mutation. It rejects an end date more than a day from today (`BAD_REQUEST`), checks the Child's `owner` is the caller (`NOT_FOUND` otherwise), spends one unit of a 3-a-day quota with the shared atomic helper (`QUOTA_EXCEEDED`; a failed run is refunded), then builds the report.

Building a report: query the child's `UsageDay` and `Card` rows through their indexes, compute this week's and last week's stats, ask Nova Lite (Converse, the prompt verbatim) for the note, and write one `Report` row with id `report-{childId}-{weekStart}`. `checkNote` tests the reply against the prompt's own rules and the call is repeated up to three times; if none passes, no note is saved. The Lambda reads and writes DynamoDB directly, using `unmarshall`/`marshall`: AppSync keeps a JSON field as a map, so `Report.stats` is written as a map and arrives in the browser as one JSON string.

`/app/report` reads the newest report (`latestReport`), shows it with `ReportView`, and offers Generate now and Print/Save as PDF.

**Glow.** `syncBoard` also stores the last 14 days of `UsageDay` in the device's cached board. `useGlow` computes the cards that were tapped at least twice, at this exact hour, over those days (top three), and re-checks every minute. `BoardGrid` draws a static amber halo on them; positions and reading order are untouched. The switch is `Child.glow` (default on), changed in `/app/settings`, which also updates the cached board so the change is immediate on that device.

**Permissions.** The function can read Child, Card and UsageDay (plus a `Query` grant on their indexes, which `grantReadData` does not cover), write Report and AiQuota, and invoke the Nova model.

### Step 7

**Sharing with a therapist.** A parent shares one child with one email address for 90 days (`/app/settings`). That writes a `Share` row (`childId`, `therapistEmail` lowercased, `expiresAt`, `active`, `owner`). The parent can read and delete their own shares; the `owner` field can't be changed, so nobody can hand a share to another owner.

The therapist never reads the parent's tables. `shared(shareId?)` is one authenticated query backed by `amplify/functions/sharedAccess`:

1. **Who is calling.** AppSync passes the access token, which has no email claim, so the Lambda looks the caller up with `AdminGetUser` and uses the email and `email_verified` Cognito holds now.
2. **May they see it.** `shareProblem` (pure, tested in `access.test.ts`) refuses a share unless the caller's verified email matches, the share is active, the share's owner is the child's owner, and it is before both `expiresAt` and 90 days from creation. Every refusal is reported as "not found", so a revoked share and a wrong id look the same.
3. **No `shareId`:** the shares for the caller's email, through the `therapistEmail` index, each checked as above. **With `shareId`:** the child's name, age and languages, grid size, visible cards, the latest report, and 15-minute presigned links for photo cards. Nothing is written; the Lambda can read those tables and get objects under `media/`.

`/app/shared` lists them and shows a read-only board (the same `BoardGrid`, tapping speaks with the browser voice) and the latest report (`ReportView`, through `toView.ts`). Revoking (Stop sharing) sets `active` false and the next request is refused.

**Settings.** Profile (name, age, languages; a new home language renames the 8 core words), glow, grid size (3 × 4, 4 × 5, 5 × 6; a size that would leave a card outside the grid is switched off, because Bol never moves a card), sharing, a link to `/privacy`, and Delete everything.

**Delete everything** removes, in order, the parent's Share, UsageDay, Report, Card, Board and Child rows, every file under `media/{identityId}/`, the device copy (IndexedDB and the last-child key), and finally the Cognito user (`deleteUser`, which also signs out). It lands on `/?deleted=1`, which says so. The AiQuota counters are not the parent's to delete; they expire on their own within 3 days.

**Privacy page** (`/privacy`, public) says in plain words what is kept, where (us-east-1), who can see it, what goes to the AI services (a photo to Rekognition and Nova when the parent snaps a scene; a word to Polly; tap counts, top words, first name and age for the weekly note) and how to delete it.

**Errors and speed.** An `ErrorBoundary` around the app shows "Something went wrong. Your board is safe on this device." with a Reload button. Every signed-in page is its own chunk, and Amplify is configured by the first signed-in module that needs it (`api.ts`, `media.ts`, `AppLayout`), so the landing page and the demo never download it. Card voices decode with an `OfflineAudioContext`; the real `AudioContext` (which can block a slow phone for a second) opens on the first tap.

### Step 8

**CI.** `.github/workflows/ci.yml` runs `npm ci`, lint, typecheck and the unit tests on every push and pull request, on the Node version in `.nvmrc`. It never talks to AWS: it writes a one-line stand-in `amplify_outputs.json`, because the real one is generated per deployment and never committed. Every Lambda reads its settings from `process.env` rather than the generated `$amplify/env/*` modules, so the backend type-checks on a clean clone.

**Hosting.** Amplify Hosting serves `dist` behind CloudFront and rebuilds the `main` backend and site on every push (`amplify.yml`). A custom rewrite rule (in the README) sends every path without a file extension to `index.html`, so deep links like `/demo` work.

**End-to-end tests** run against the local preview build by default, or against any deployed copy with `PW_BASE_URL`.
