# Bol: Amplify Gen 2 → Amplify Gen 3

This is the migration map for moving Bol to the new AWS Amplify, which launched on 30 Nov 2026 and is driven by the `aws amplifygen3` CLI. Gen 3 is one service that bundles static hosting, a managed PostgreSQL 17 database, Better Auth, and a PostgREST-compatible Data API. Database schema and access rules are SQL migrations kept in this repo.

The live Gen 2 app at https://main.d1p260uo23rdz7.amplifyapp.com keeps running unchanged on `main`. The Gen 3 work lives on the `gen3` branch only.

Sources: the AWS Agent Toolkit **aws-amplify** skill (v3) and its `references/*.md` (listed per step in [AGENT_TOOLKIT.md](AGENT_TOOLKIT.md)), plus https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md.

## 1. Piece by piece

| Gen 2 | Gen 3 replacement |
|---|---|
| Amplify Hosting (`main` branch, rewrite rule `/<*>` → `/index.html`) | `aws amplifygen3 deploy` of the Vite build (`dist/`), *.amplify.app URL, SPA fallback route in `amplify.jsonc` |
| Cognito user pool, email sign-in, hosted UI | Better Auth (managed), email + password, email verification on (`amplify.jsonc` `backend.auth`) |
| Cognito identity pool (S3 access per `identityId`) | None. A private S3 bucket, and the Bol API issues short-lived presigned URLs only after checking ownership with the user's own token |
| Cognito groups `parents` / `therapists` | `public.profiles(owner, role)` table; role defaults to `parent` |
| Post-confirmation trigger (adds the user to `parents`) | The app upserts the caller's `profiles` row on first sign-in (RLS: only your own row). There are no triggers on `auth.user` (skill rule) |
| `<Authenticator>` from `@aws-amplify/ui-react` | A small sign-in / sign-up / reset form on `backend.auth.*` from `@aws-amplifygen3/backend-client-js`, with the same look as before |
| AppSync GraphQL, `allow.owner()` | Data API (PostgREST) with Postgres row-level security: `owner = (select auth.uid())` |
| DynamoDB models Child, Board, Card, UsageDay, Report, Share | Postgres tables `children`, `boards`, `cards`, `usage_days`, `reports`, `shares` (section 2) |
| DynamoDB AiQuota (atomic counter + TTL) | `ai_quota` table, server-only, atomic `insert … on conflict do update … where count < limit returning` |
| DynamoDB AlexaLink | `alexa_links` table, server-only (plus `oauth_codes`) |
| Lambda `makeCards` (Rekognition + Bedrock Nova Lite) | Route `POST /make-cards` in the Bol API Lambda. Same `logic.ts`, `prompt.ts`, `crop.ts`, `quota.ts` |
| Lambda `speakFallback` (Polly neural Kajal) | `POST /speak`. Same `pick.ts` |
| Lambda `weeklyReport` (EventBridge Sun 20:00 IST + on demand) | `POST /report` (on demand) plus an EventBridge Scheduler rule calling the same Lambda. Same `stats.ts`, `note.ts` |
| Lambda `sharedAccess` (therapist read-only, Cognito AdminGetUser for a verified email) | `GET /shared` reads the `email` and `email_verified` claims from the user's Better Auth JWT (verified by the Data API itself). Same `access.ts` and 90-day rule |
| Lambda `alexa` (Smart Home skill, DoorbellPress, 30 s HELP limit) | `POST /alexa-help` (from the board) and `POST /alexa` (Smart Home directives from Alexa). Same `logic.ts` |
| Cognito hosted UI as the Alexa account-linking OAuth server | A minimal OAuth 2.0 authorization-code server in the Bol API (`/oauth/authorize`, `/oauth/token`) plus an `/alexa/link` page in the app. Linked to a **new** dev skill; the Gen 2 skill is untouched |
| S3 `media/{identityId}/…` via Amplify Storage | New private bucket, keys `media/{userId}/…`, `POST /media/sign` (PUT/GET URLs), `POST /media/delete-all` |
| `deleteUser()` (Cognito) | `/media/delete-all`, then `backend.auth.deleteUser()` (`user.deleteUser.enabled`); rows go with `on delete cascade` from `auth.user` |
| Voice Monkey (optional, client only) | Unchanged |
| Dexie offline copy, Workbox PWA, `/demo` | Unchanged. `/demo` makes no backend or AI calls |
| `amplify_outputs.json` | `AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY` and `VITE_BOL_API_URL`, inlined at build time |

The Bol API is one Node.js 24 Lambda with a Function URL, defined in `functions/bol/template.yaml` and deployed with AWS SAM. Gen 3 compute exists only through framework adapters (Next.js, Nuxt, Astro, SvelteKit, Node.js server). Bol is a Vite SPA, and the skill's guidance for work outside the app's compute is to use "outside jobs that call the Data API". The Lambda calls the Data API in two ways:

- **as the user**: it forwards the browser's Better Auth JWT, so RLS applies exactly as in the app;
- **as `service_role`** (SigV4, needs `amplifygen3:Connect`): only for the server-only tables and the weekly scan.

## 2. Data model (Postgres, `public` schema)

Every user table has the same shape: `id text primary key default gen_random_uuid()::text`, `owner text not null default auth.uid() references auth."user"(id) on delete cascade` (indexed), and `"createdAt"` / `"updatedAt"` timestamptz (updated by a trigger function in the `private` schema). Column names keep the Gen 2 camelCase (quoted), so the React code and the Dexie offline copy keep their field names.

| Table | Columns (besides the common ones) |
|---|---|
| `profiles` | `role text not null default 'parent' check (role in ('parent','therapist'))`, unique `owner` |
| `children` | `name`, `age int`, `"primaryLanguage"`, `"secondLanguage"`, `"avatarKey"`, `glow bool default true`, `"scanMs" int`, `"dwellMs" int`, `"bigTiles" bool default false`, `"needsRow" bool default false`, `"helpButton" bool default false` |
| `boards` | `"childId"` → children, `name`, `columns int default 4`, `rows int default 5` |
| `cards` | `"childId"`, `"boardId"` → boards, `label`, `"labelLocal"`, `language`, `category`, `"imageKey"`, `"audioKey"`, `"audioSource"`, `"gridRow" int`, `"gridCol" int`, `"isCore" bool`, `hidden bool default false` |
| `usage_days` | `"childId"`, `date date`, `taps jsonb`, `sentences int default 0`, `"maxSentenceLength" int default 0`, `"newCardIds" text[]`, unique (`"childId"`, `date`) |
| `reports` | `"childId"`, `"weekStart" date`, `stats jsonb`, `"coachNote"` |
| `shares` | `"childId"`, `"therapistEmail"` (stored lower-case), `"expiresAt" timestamptz`, `active bool` |
| `ai_quota` (server only) | `owner`, `kind` (`scan` / `speak` / `report`), `day date`, `count int`; primary key (`owner`, `kind`, `day`); old days are pruned by the weekly job (it replaces the DynamoDB TTL) |
| `alexa_links` (server only) | `owner` primary key, `"tokenHash"`, `"refreshHash"`, `"expiresAt"`, `"lastHelpAt"` |
| `oauth_codes` (server only) | `"codeHash"` primary key, `owner`, `"redirectUri"`, `"expiresAt"` (5 minutes, single use) |

Language, category and audio source use `check (… in (…))` constraints in place of the GraphQL enums: `kn hi en ta te mr`; `people actions things describing social places`; `parent polly none`.

### Access rules (RLS)

- **Owner only** on `children`, `boards`, `cards`, `usage_days`, `reports` and `profiles`:
  - `authenticated` gets select/insert/update/delete;
  - every policy is `using (owner = (select auth.uid()))` with the same `with check`;
  - `anon` gets nothing.
  - Child references (`"childId"`, `"boardId"`) are checked too: an insert or update must point at a row the caller owns, so nobody can attach a card to someone else's child.
- **`shares`**: the owner may select, insert (only for a child they own, `active = true`, `"expiresAt"` no more than 90 days ahead) and delete, but never update. This matches the Gen 2 rule that a share can't be handed to another owner.
- **Therapist read-only (90 days)**: served by `GET /shared` in the Bol API, as in Gen 2. It accepts the caller only when the JWT says `email_verified = true`, and only shares that are `active` and not expired (`access.ts`, unchanged). It returns the child, board, cards with short-lived image links, and the latest report. The therapist never gets a Data API grant on another owner's rows.
- **Server-only** `ai_quota`, `alexa_links`, `oauth_codes`: RLS is on and there are no grants to `anon` or `authenticated`, so only `service_role` (the Bol API signing with SigV4) can touch them.

## 3. Gaps and the workaround chosen

No feature is dropped. Each gap below has a workaround in this migration.

| # | Gap in Gen 3 | Workaround (smallest that keeps the feature) |
|---|---|---|
| a | No scheduled functions | An EventBridge Scheduler rule (SAM `ScheduleV2`, `cron(30 14 ? * SUN *)` = Sunday 20:00 IST) invokes the Bol API Lambda, which reports every child as `service_role`. The on-demand "Generate report now" button calls the same code |
| b | Better Auth here has no OAuth provider/OIDC plugin (only magicLink, emailOtp, passkey, twoFactor, genericOAuth as a *client*), so Alexa can't link to it | A minimal OAuth 2.0 authorization-code server inside the Bol API. `/alexa/link` (app page, signed in) mints a 5-minute single-use code, and `/oauth/token` swaps code or refresh token for opaque tokens (stored hashed in `alexa_links`). The client secret is a Lambda secret parameter. It uses a **new** dev skill "Bol Help (Gen 3)" because the Gen 2 skill must stay untouched; the user does the Alexa console setup ([ALEXA.md](ALEXA.md)) |
| c | No identity pool, no storage category (only the `s3` integration for an existing bucket) | New private S3 bucket (SSE-S3, TLS-only bucket policy, CORS for the app origins) created by the SAM stack. The browser uploads and downloads with presigned URLs from `/media/sign`, issued only for keys under `media/{caller uid}/` |
| d | No Cognito groups | `profiles.role` |
| e | No server routes for a Vite SPA | The Bol API Lambda Function URL (CORS limited to the app origins), authenticated by the Better Auth JWT, which the Lambda verifies by calling the Data API with it |
| f | No post-confirmation trigger, no triggers on `auth.user` | The app upserts its own `profiles` row after the first sign-in |
| g | AdminGetUser was used to trust a therapist's email | The JWT `email_verified` claim (from Better Auth; the Lambda reads it back through `auth.jwt()` via an RPC as that user) |
| h | DynamoDB TTL for quota rows | The weekly job deletes `ai_quota` rows older than 7 days |
| i | Basic plan: backend sleeps after 5 minutes idle (first request is slower) and pauses after 7 days without activity | Documented; `aws amplifygen3 backend resume` restarts it. The weekly job touches the database every Sunday, which keeps it from reaching 7 idle days |
| j | AWS AI services (Bedrock, Rekognition, Polly) and S3 are not part of the Basic plan | Called as normal AWS services from the Lambda and billed separately (pennies; [COST.md](COST.md)), with the same daily quotas as Gen 2 (30 scans, 300 Polly voices, 3 reports per user per day) |
