# Architecture

Bol runs on **AWS Amplify Gen 3** (the new AWS Amplify, `aws amplifygen3` CLI, configured by `amplify.jsonc`). One Gen 3 app provides the hosting, Better Auth sign-in, a serverless PostgreSQL 17 database with row-level security, the PostgREST-compatible Data API, and a Node.js 24 compute function that serves Bol's `/api`.

Layout: React + Vite in `src/`, the Hono API in `functions/bol/`, SQL migrations and access rules in `migrations/`. [BACKEND.md](BACKEND.md) has the data model, access rules and platform limits. The README has the [service summary](../README.md#how-it-works). The picture is in [architecture/bol-architecture.drawio](architecture/bol-architecture.drawio) (PNG and SVG exports beside it).

![Bol architecture on AWS Amplify Gen 3](architecture/bol-architecture.drawio.png)

```mermaid
flowchart LR
  P[Parent] --> UI[React + Vite PWA]
  T[Therapist] -->|verified email, active share| API
  UI -->|sign in| AUTH[Better Auth]
  UI -->|owner-scoped rows, JWT| DATA[Data API]
  DATA --> PG[(PostgreSQL 17 + RLS)]
  AUTH --> PG
  UI -->|signed-in calls| API[Node.js 24 compute<br/>Hono at /api]
  UI <-->|offline board, media, queued taps| IDB[(IndexedDB)]
  API -->|user JWT or service_role| DATA
  API -->|short-lived URLs| S3[(Private S3 media)]
  API --> REK[Rekognition]
  API --> BED[Bedrock Nova Lite]
  API --> POL[Polly]
  EV[EventBridge Scheduler / Alexa] -.-> BR[Bridge Lambda<br/>Sunday report + Alexa]
  BR -.-> API
```

The `/api` endpoints run in Amplify Gen 3's single Node.js 24 compute function, deployed with `@aws-amplifygen3/adapter-nodejs` (`amplify.jsonc` → `deploy.build`). Gen 3 has no scheduled functions and Alexa Smart Home cannot call the compute function directly, so a small separate Lambda in `infra/bridge.yaml` (EventBridge Scheduler + forwarder) targets `/api/cron/weekly` and `/api/alexa/directive`. The bridge is deployed per environment (`bol-bridge-preview`, `bol-bridge-production`), and each Sunday report runs through it. The Alexa Smart Home skill **Bol Help** uses the production bridge and production account linking. Account linking and the bridge setup are in [ALEXA.md](ALEXA.md).

## Gen 3 building blocks

| Concern      | Gen 3 piece                                                                                                                                                | Where                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Hosting      | Amplify Gen 3 hosting, `*.amplify.app`, `preview` and `production` environments, SPA fallback and client routes                                            | `amplify.jsonc`                                      |
| Sign-in      | Better Auth, email + password, email verification required                                                                                                 | `amplify.jsonc` `backend.auth`, `src/lib/backend.ts` |
| Roles        | `public.profiles.role` (`parent` / `therapist`), upserted on first sign-in                                                                                 | `migrations/…_profiles.sql`                          |
| Data         | PostgreSQL tables with RLS, called through the Data API                                                                                                    | `migrations/`, `src/lib/api.ts`                      |
| Server logic | Hono API in the compute function: `/api/make-cards`, `/speak`, `/report`, `/shared`, `/media/*`, `/account/delete`, `/alexa/*`, `/oauth/*`, `/cron/weekly` | `functions/bol/src/app.ts`                           |
| Quotas       | `ai_quota` table, one atomic upsert per use                                                                                                                | `functions/bol/src/shared/backend.ts`                |
| Media        | Private S3 bucket, keys `media/{userId}/`, presigned URLs from `/api/media/sign`                                                                           | `functions/bol/src/app.ts`                           |
| Schedule     | EventBridge Scheduler → bridge Lambda → `/api/cron/weekly`                                                                                                 | `infra/bridge.yaml`                                  |

The browser calls the Data API as the signed-in user, so RLS applies. The Bol API verifies the caller's token against the backend's JWKS and then uses the Data API as `service_role` (SigV4), which bypasses RLS, so every query it makes for a user filters by owner explicitly.

## The three main flows

**Scene → board.** The phone shrinks the photo to a JPEG and uploads it with a short-lived URL to `media/{userId}/scenes/`. It calls `POST /api/make-cards` with its Better Auth token. The compute API checks ownership, spends quota through one atomic Postgres operation, finds objects with Rekognition and Nova 2 Lite together, names each with Nova, then returns suggestions. The parent reviews them; the browser crops saved cards from the same photo.

**Offline board and sync.** The board, its photos and its recordings are copied into IndexedDB, and recordings are decoded into memory when the board opens, so a tap speaks with no network. Taps and sentences queue on the phone and merge into that day's `usage_days` row every 60 seconds, on reconnect and on reopen. They leave the queue only after the row is saved. Child mode sits outside the sign-in screen, so an expired token offline never shows a login page.

**Weekly report.** The parent can generate up to three reports a day with `POST /api/report`. The API reads usage and cards using its server-only Data API client, computes numbers with the same `src/lib/stats.ts` used by the browser, asks Nova Lite for a short note, validates it and saves a report. The Sunday 20:00 IST schedule forwards to the same logic through the bridge Lambda. Numbers never depend on the AI, and a note that fails validation is omitted.

## Design decisions

- **Cards never move.** A child who can't read finds "water" by where it is. Nothing reorders, sorts or reflows the grid: not a tap, not glow, not a resize (a size that would push a card off is disabled), not a new card (it takes the next free cell). Frequent cards glow in place instead. `BoardGrid.test.tsx` and `grid.test.ts` guard this.
- **Two detectors for boxes, Nova for words.** Rekognition gives pixel boxes for $0.001 a photo, but only for a limited set of object types, so a kitchen table often came back with three. Nova 2 Lite looks at the same photo and boxes the rest (spoons, jars, a mortar, small bowls). Nova then sees each crop and names it in the family's language ("चम्मच"). On the 12 benchmark photos this went from about 2 suggestions a photo to more than 5.
- **The browser never calls an AI service.** Rekognition, Bedrock and Polly calls are in the server API. It verifies the caller's signed token and checks ownership in the database; atomic daily quotas live in the server-only `ai_quota` table. A failed call is refunded.
- **The demo makes no AI or backend calls.** `/demo` is static files generated once by `scripts/build-demo-assets.ts`, and `e2e/demo.spec.ts` fails if it requests anything outside its own origin. A judge, or a curious parent, can't run up a bill or see anyone's data.
- **Owner-only data.** PostgreSQL RLS restricts normal tables to `(select auth.uid())`, and media keys are scoped to `media/{userId}/`. The API checks active shares, verified email and expiry on every therapist request, then returns a read-only bundle with 15-minute photo links. The API's server-only database client bypasses RLS, so its queries explicitly filter by owner.
- **The parent's voice, not a clone.** Recordings are the parent's own 3-second clips. Polly is a stopgap for cards with no recording. A recording always replaces a Polly one, and the therapist view never carries the recordings.
- **Plain numbers first, AI note second.** Everything a parent or therapist might act on (taps, words, sentences) is computed in code and unit-tested. The model only writes three sentences (under 70 words, no clinical terms) about those numbers, and a note that fails the checks is dropped rather than shown.

## Implementation notes (Gen 3)

### Auth and roles

- Better Auth email + password with verification, through `@aws-amplifygen3/backend-client-js` (`src/lib/backend.ts`). The app has its own small sign-in, sign-up and reset form.
- There are no triggers on `auth.user` in Gen 3, so the app upserts the caller's `profiles` row (role `parent`) on first sign-in; RLS allows only your own row.
- **Child mode** (`/app/board`) is outside the sign-in screen: it reads the board from IndexedDB, then syncs, so an expired token offline never shows a login page.

### Data

- Tables: `profiles`, `children`, `boards`, `cards`, `usage_days`, `reports`, `shares`, plus server-only `ai_quota`, `alexa_links` and `oauth_codes`. Every child-scoped table has an index on `"childId"`, so a board loads in one query.
- Owner-only RLS on every normal table; child references are checked so nobody can attach a card to another parent's child. Server-only tables have RLS on and no grants to `anon` or `authenticated`.
- Schema changes are new files in `migrations/`; an applied migration is never edited (`aws amplifygen3` checksums them). Full columns and policies: [BACKEND.md](BACKEND.md#2-data-model-postgres-public-schema).
- Core words: 8 fixed cards (`src/lib/grid.ts`) seeded in the child's home language, in their own row outside the board grid. Resizing the grid never moves cards and refuses to shrink below a placed card.
- `scripts/verify-isolation.ts` proves one parent can't see or change another parent's rows or files. On 23 Dec 2026 it passed 19/19 against the Gen 3 preview. `verify-makecards` (11/11), `verify-speak` (8/8), `verify-report` (19/19, including a real Sunday bridge run) and `verify-share` (19/19) also passed. Lighthouse mobile scored `/` 89 and `/demo` 86–88 for performance, with 100 for accessibility, best practices and SEO on both pages (three runs each).

### Device copy, speaking, PWA

- **Device copy** (`src/lib/db.ts`, Dexie): `boards`, `blobs` (card photos and recordings by media key), `events` (usage not yet synced). Sign-out clears all of it.
- **Speaking** (`src/lib/voice.ts`): recordings are decoded into Web Audio buffers when the board loads (`OfflineAudioContext`, the real `AudioContext` opens on the first tap). A card without a recording uses the phone's speech voice, or Polly's MP3 once fetched.
- **Usage sync** (`src/lib/sync.ts`): taps, sentences and new cards queue in IndexedDB, then merge into `usage_days` (`mergeUsage`) and are removed only after the row is saved.
- **Adding cards** (`/app/edit`): photo → square crop → WebP ≤ 200 KB in the browser (`cropToCard`) → S3 `media/{userId}/images/` → next free cell. Voices are recorded press-and-hold (max 3 s) into `media/{userId}/audio/`.
- **PWA**: `vite-plugin-pwa` precaches the app shell; the installed app opens at `/app/board`.

### Snap a scene (`POST /api/make-cards`)

1. **Browser** shrinks the photo to a JPEG of at most 2048 px (Rekognition accepts JPEG and PNG only) and uploads it to `media/{userId}/scenes/`.
2. **API checks**: the child's `owner` is the caller and the photo's key is under the caller's prefix; then one unit of the daily quota is spent with a single conditional upsert (30 photos per day per parent; a failed scan is refunded). The word checks have their own counter (120 a day).
3. **Two detectors run at once.** Rekognition `DetectLabels` (confidence ≥ 70, up to 30 labels; only labels with a bounding box count) and Nova 2 Lite through the `us.` inference profile. People, body parts, room and group words are dropped, as are specks and backdrops. Objects both found come first, then Nova's, then Rekognition's; one card per name, at most 10. If the Nova call is refused, Rekognition is used alone. If nothing is left (or the mode is `single`) the whole photo becomes one card.
4. **Crops** are cut in the server with `jpeg-js` (pure JavaScript) because Nova needs to see each object. The parent's saved cards are cropped again in the browser, so the API never returns image data.
5. **Nova Lite** names every crop in one Converse call using `docs/ai-prompts/card-naming.md`. The reply is validated with zod and retried once if it can't be parsed.
6. The result is `{ error?, cards: [{ box, label, labelLocal, category, confidence }] }`. Known refusals come back as `error` (`QUOTA_EXCEEDED`, `NOT_FOUND`, `BAD_REQUEST`, `FAILED`).

The parent reviews the suggestions on `/app/snap` (tick, rename, recolour, draw a missing box), then the cards take the next free cells and `/app/edit?queue=…` steps through recording a voice for each. If the scan can't run (quota, network, timeout), the same screen lets the parent draw a box and type the word by hand. The model IDs live in `functions/bol/src/makeCards/config.ts` (`NOVA_MODEL_ID`, `DETECT_MODEL_ID`, `NAME_MODEL_ID`).

### Computer voice (`POST /api/speak`)

1. The API reads the caller's own card row (text comes from the database, never the request, so it is not a free text-to-speech service) and spends one unit of a separate Polly quota (300 a day per parent).
2. `pickSpeech` chooses what Polly says. Polly's Indian neural voice Kajal speaks English and Hindi. Hindi cards with a Hindi word are spoken in Hindi; every other card (Kannada, Tamil, Telugu, Marathi, which have no Polly voice) is spoken in English and flagged `needsRecording`.
3. The MP3 comes back as base64 (about 5 KB). The browser saves it with the parent's own access under `media/{userId}/audio/` (`{cardId}-polly-{time}.mp3`) and sets `audioSource = 'polly'`, so the API needs no S3 write for this. Renaming a card or changing the home language clears a computer voice so a new one is made.
4. `src/lib/fallback.ts` runs this whenever a board loads online, for every card whose `audioSource` is `none`, one at a time. It re-reads each card first so a fresh recording is never replaced, and pauses for 10 minutes after a failure. A parent's recording always replaces a Polly one.

**The demo** (`/demo`) is static: `scripts/build-demo-assets.ts` writes everything under `public/demo/` once (card pictures, Polly MP3s, a sample scene and week). It reuses `BoardGrid` and `SentenceStrip`, and keeps taps in React state only.

### Weekly report (`POST /api/report`, `POST /api/cron/weekly`)

- `src/lib/stats.ts` is pure and shared: the browser and the API import the same file. `weekStats` turns `usage_days` rows into the week's totals; `glowCardIds` picks the cards for the current hour. `docs/ai-prompts/coach-note.md` holds the prompt.
- **On demand**: rejects an end date more than a day from today (`BAD_REQUEST`), checks the child's owner is the caller (`NOT_FOUND`), spends one of 3 reports a day (`QUOTA_EXCEEDED`; refunded on failure), then builds the report.
- **Sunday 20:00 IST** (EventBridge Scheduler in `infra/bridge.yaml`, stack `bol-bridge-preview`): builds a report for each child with taps that week and prunes old `ai_quota` rows.
- Building a report: read the child's `usage_days` and `cards`, compute this week and last week, ask Nova Lite for the note, and write one `reports` row per child and `"weekStart"`. `checkNote` tests the reply against the prompt's rules and the call repeats up to three times; if none passes, no note is saved. `stats` is `jsonb`.
- `/app/report` shows the newest report with `ReportView` and offers Generate now and Print/Save as PDF.
- **Glow**: `syncBoard` stores the last 14 days of usage in the cached board. `useGlow` finds cards tapped at least twice at this hour (top three) and `BoardGrid` draws a static amber halo; positions never change. Switch: `children.glow`, in `/app/settings`.

### Sharing with a therapist (`POST /api/shared`)

A parent shares one child with one email for 90 days (`/app/settings`), which inserts a `shares` row (`"childId"`, `"therapistEmail"` lower-case, `"expiresAt"`, `active`). The parent can read, insert and delete their shares and change only `active` (to stop sharing), so a share can't be moved to another child or owner.

The therapist never gets a grant on the parent's tables. The API:

1. **Who is calling**: verifies the Better Auth JWT and reads its signed `email` and `email_verified` claims.
2. **May they see it**: `shareProblem` (pure, tested in `access.test.ts`) refuses unless the verified email matches, the share is active, its owner is the child's owner, and it is before both `"expiresAt"` and 90 days from creation. Every refusal reads "not found".
3. **With no share id** it lists the caller's shares; **with one** it returns the child's name, age and languages, grid size, visible cards, the latest report, and 15-minute presigned links for photo cards. Nothing is written.

`/app/shared` shows a read-only board and the report. Stop sharing sets `active` false and the next request is refused.

### Settings, deletion, privacy

- **Settings**: profile (a new home language renames the 8 core words), glow, grid size (3 × 4, 4 × 5, 5 × 6; a size that would strand a card is disabled), sharing, a link to `/privacy`, and Delete everything.
- **Delete everything**: the browser deletes the parent's `shares`, `usage_days`, `reports`, `cards`, `boards` and `children` rows through the Data API (RLS limits each delete to their own rows), then `POST /api/media/delete-all` removes every file under `media/{userId}/`. It is safe to run again after a failure. **Delete account** calls `POST /api/account/delete`, which clears the media and removes the Better Auth user with the admin client; any remaining rows go with `on delete cascade`. The device copy is cleared and it lands on `/?deleted=1`. `ai_quota` counters go with the account; otherwise the weekly job prunes rows older than 7 days.
- **Privacy page** (`/privacy`, public) says in plain words what is kept, where, who can see it, what goes to the AI services (a photo to Rekognition and Nova on Snap a scene; a doubted word to Translate; a word to Polly; tap counts, top words, first name and age for the weekly note), what goes to Alexa and Voice Monkey when turned on, and how to delete it.
- An `ErrorBoundary` shows "Something went wrong. Your board is safe on this device." with a Reload button. Every signed-in page is its own chunk, so the landing page and the demo never download the backend client.

### CI and deploys

- `.github/workflows/ci.yml` runs `npm ci`, lint, typecheck and the unit tests on every push and pull request, on the Node version in `.nvmrc`. It never talks to AWS.
- Deploy with `aws amplifygen3 deploy` (default environment `preview`; it applies the SQL migrations). A production deploy and anything that costs money wait for the owner's go-ahead. Client routes and the SPA fallback are in `amplify.jsonc`, so no console rewrite rule is needed.
- Backend settings reach the browser as `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, inlined at build; only the publishable key is public. Secrets are Amplify Gen 3 secrets, never committed.
- **End-to-end tests** run against the local preview build by default, or against a deployed copy with `PW_BASE_URL`.
