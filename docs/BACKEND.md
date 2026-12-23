# Backend (Amplify Gen 3)

Bol's backend is one AWS Amplify Gen 3 app, driven by the `aws amplifygen3` CLI: static hosting, a managed PostgreSQL 17 database, Better Auth, and a PostgREST-compatible Data API. Schema and access rules are SQL migrations in `migrations/`. The Vite SPA and the `/api` endpoints deploy together through `@aws-amplifygen3/adapter-nodejs`; the server is a Node.js 24 Hono app in `functions/bol/`.

Preview: https://preview-hyw5--bol.amplify.app. Its hosting, Better Auth backend, database and compute API are live. The separate bridge for the Sunday schedule and Alexa Smart Home is not deployed yet. See the [architecture diagram](architecture/bol-architecture.drawio.png) and [ARCHITECTURE.md](ARCHITECTURE.md).

Sources: the AWS Agent Toolkit **aws-amplify** skill and its `references/*.md` (listed per step in [AGENT_TOOLKIT.md](AGENT_TOOLKIT.md)), plus the [Amplify guide for AI agents](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md).

## 1. Pieces

| Concern | Implementation |
|---|---|
| Hosting | `aws amplifygen3 deploy` of the Vite build (`dist/`), `*.amplify.app` URL, SPA fallback and client routes in `amplify.jsonc` |
| Sign-in | Better Auth (managed), email + password, email verification on (`amplify.jsonc` `backend.auth`) |
| Roles | `public.profiles(owner, role)`; role defaults to `parent`. The app upserts the caller's row on first sign-in (RLS: only your own row). There are no triggers on `auth.user` |
| Sign-in form | A small sign-in / sign-up / reset form on `backend.auth.*` from `@aws-amplifygen3/backend-client-js` |
| Data | Data API (PostgREST) with Postgres row-level security: `owner = (select auth.uid())` |
| Quotas | `ai_quota` table, server-only, atomic `insert … on conflict do update … where count < limit returning` |
| `POST /api/make-cards` | Rekognition + Bedrock Nova Lite (`logic.ts`, `prompt.ts`, `crop.ts`) |
| `POST /api/speak` | Polly neural Kajal (`pick.ts`) |
| `POST /api/report` | On-demand weekly report (`stats.ts`, `note.ts`); the Sunday run is `POST /api/cron/weekly`, triggered by the pending bridge |
| `POST /api/shared` | Therapist read-only access: reads `email` and `email_verified` from the verified Better Auth JWT (`access.ts`, 90-day rule) |
| `POST /api/alexa/help`, `/api/alexa/directive` | HELP doorbell and Smart Home directives (the latter forwarded by the pending bridge) |
| Alexa account linking | A minimal OAuth 2.0 authorization-code server in the Bol API (`/api/oauth/authorize`, `/api/oauth/token`, `/api/oauth/code`) plus an `/alexa/link` page in the app |
| Media | Private S3 bucket, keys `media/{userId}/…`, `POST /api/media/sign` (PUT/GET URLs), `POST /api/media/delete-all` |
| Account deletion | `POST /api/account/delete` clears media and removes the user; rows go with `on delete cascade` from `auth.user` |
| Offline, PWA, demo | Dexie offline copy, Workbox PWA; `/demo` makes no backend or AI calls |
| Build-time settings | `AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY` and `VITE_BOL_API_URL`, inlined at build |

The API calls the Data API in two ways:

- **as the user**: it forwards the browser's Better Auth JWT, so RLS applies exactly as in the app;
- **as `service_role`** (SigV4): only for server-only tables and cross-owner operations; every query explicitly filters its owner.

Gen 3 compute cannot be invoked directly by EventBridge Scheduler or Alexa Smart Home. `infra/bridge.yaml` defines a small forwarding Lambda and the Sunday schedule; it forwards to `/api/cron/weekly` and `/api/alexa/directive`. This stack is not deployed yet. AWS documents that the Basic plan is $0 and pauses resources that reach their monthly allowance; the backend sleeps after five idle minutes. Separate AWS services are billed independently (see [COST.md](COST.md)).

**Preview security caveat:** the latest deployment record has a wildcard runtime session policy, and the account's Gen 3 integration list is empty. The media bucket has all four S3 public-access-block settings enabled and SSE-S3 encryption; the compute role still needs a least-privilege policy before production.

## 2. Data model (Postgres, `public` schema)

Every user table has the same shape: `id text primary key default gen_random_uuid()::text`, `owner text not null default auth.uid() references auth."user"(id) on delete cascade` (indexed), and `"createdAt"` / `"updatedAt"` timestamptz (updated by a trigger function in the `private` schema). Column names are quoted camelCase, so the React code and the Dexie offline copy share field names.

| Table | Columns (besides the common ones) |
|---|---|
| `profiles` | `role text not null default 'parent' check (role in ('parent','therapist'))`, unique `owner` |
| `children` | `name`, `age int`, `"primaryLanguage"`, `"secondLanguage"`, `"avatarKey"`, `glow bool default true`, `"scanMs" int`, `"dwellMs" int`, `"bigTiles" bool default false`, `"needsRow" bool default false`, `"helpButton" bool default false` |
| `boards` | `"childId"` → children, `name`, `columns int default 4`, `rows int default 5` |
| `cards` | `"childId"`, `"boardId"` → boards, `label`, `"labelLocal"`, `language`, `category`, `"imageKey"`, `"audioKey"`, `"audioSource"`, `"gridRow" int`, `"gridCol" int`, `"isCore" bool`, `hidden bool default false` |
| `usage_days` | `"childId"`, `date date`, `taps jsonb`, `sentences int default 0`, `"maxSentenceLength" int default 0`, `"newCardIds" text[]`, unique (`"childId"`, `date`) |
| `reports` | `"childId"`, `"weekStart" date`, `stats jsonb`, `"coachNote"` |
| `shares` | `"childId"`, `"therapistEmail"` (stored lower-case), `"expiresAt" timestamptz`, `active bool` |
| `ai_quota` (server only) | `owner`, `kind` (`scan` / `speak` / `report`), `day date`, `count int`; primary key (`owner`, `kind`, `day`); old days are pruned by the weekly job |
| `alexa_links` (server only) | `owner` primary key, `"tokenHash"`, `"refreshHash"`, `"expiresAt"`, `"lastHelpAt"` |
| `oauth_codes` (server only) | `"codeHash"` primary key, `owner`, `"redirectUri"`, `"expiresAt"` (5 minutes, single use) |

Language, category and audio source use `check (… in (…))` constraints: `kn hi en ta te mr`; `people actions things describing social places`; `parent polly none`.

### Access rules (RLS)

- **Owner only** on `children`, `boards`, `cards`, `usage_days`, `reports` and `profiles`:
  - `authenticated` gets select/insert/update/delete;
  - every policy is `using (owner = (select auth.uid()))` with the same `with check`;
  - `anon` gets nothing.
  - Child references (`"childId"`, `"boardId"`) are checked too: an insert or update must point at a row the caller owns, so nobody can attach a card to someone else's child.
- **`shares`**: the owner may select, insert (only for a child they own, `active = true`, `"expiresAt"` no more than 90 days ahead) and delete, but never update, so a share can't be handed to another owner.
- **Therapist read-only (90 days)**: served by `POST /api/shared`. It accepts the caller only when the verified JWT says `email_verified = true`, and only shares that are `active` and not expired (`access.ts`). It returns the child, board, cards with short-lived image links, and the latest report. The therapist never gets a Data API grant on another owner's rows.
- **Server-only** `ai_quota`, `alexa_links`, `oauth_codes`: RLS is on and there are no grants to `anon` or `authenticated`, so only `service_role` (the Bol API signing with SigV4) can touch them.

## 3. Platform limits and the workaround chosen

Some features are pending external setup in the preview. Each limit below has a documented workaround.

| # | Platform limit | Workaround (smallest that keeps the feature) |
|---|---|---|
| a | No scheduled functions | `infra/bridge.yaml` defines an EventBridge Scheduler rule (Sunday 20:00 `Asia/Kolkata`) and a small Lambda that forwards to the API; this stack is **not deployed yet**. On-demand reports use the same report logic |
| b | Better Auth here has no OAuth provider/OIDC plugin (only magicLink, emailOtp, passkey, twoFactor, genericOAuth as a *client*), so Alexa can't link to it | A minimal OAuth 2.0 authorization-code server inside the Bol API. `/alexa/link` (app page, signed in) mints a 5-minute single-use code, and `/api/oauth/token` swaps code or refresh token for opaque tokens (stored hashed in `alexa_links`). The client credentials are Amplify environment secrets; the user does the Alexa console setup ([ALEXA.md](ALEXA.md)) |
| c | No identity pool, no storage category (only the `s3` integration for an existing bucket) | A private S3 bucket is provisioned outside Gen 3; the preview has a configured bucket. The API issues presigned URLs from `/api/media/sign` only for keys under `media/{caller uid}/` |
| d | No groups | `profiles.role` |
| e | Vite is a static SPA | `@aws-amplifygen3/adapter-nodejs` serves the static app and the Hono API under `/api`; signed Better Auth access tokens authorize API calls |
| f | No triggers on `auth.user` | The app upserts its own `profiles` row after the first sign-in |
| g | A therapist's email must be trusted | The API verifies Better Auth access tokens against its JWKS and requires the signed `email_verified` claim |
| h | No row TTL | The weekly job deletes `ai_quota` rows older than 7 days |
| i | Basic plan backend sleeps after 5 minutes idle and pauses when it reaches its monthly allowance | The first request wakes it. On Basic, allowance overages are not billed; the affected resource pauses until the next billing cycle |
| j | AWS AI services (Bedrock, Rekognition, Polly), S3, and the optional bridge are outside the Basic plan | They are normal AWS services billed separately; the daily quotas are 30 scans, 300 Polly voices and 3 reports per user per day ([COST.md](COST.md)) |
