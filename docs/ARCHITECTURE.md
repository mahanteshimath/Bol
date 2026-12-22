# Architecture

Amplify Gen 2 app: React + Vite frontend in `src/`, TypeScript backend in `amplify/`.

## Step 1

- Auth: Cognito email login, groups `parents` and `therapists`. A post-confirmation Lambda adds every new user to `parents`.
- Hosting: Amplify Hosting, `amplify.yml` runs `ampx pipeline-deploy` then `vite build`.

## Step 2

- Data (AppSync + DynamoDB, owner auth on every model): `Child`, `Board`, `Card`, `UsageDay`, `Report`, `Share`. Every child-scoped model has a `childId` secondary index, so a board loads in one query.
- `AiQuota`: a plain DynamoDB table (TTL) defined in CDK, not a data model, so no client can read or reset its own quota. Only Lambdas get access.
- Storage: one S3 bucket. Each signed-in identity can only read, write and delete under `media/{identityId}/`.
- Auth: Cognito groups are app labels only. The identity pool gives every signed-in user the authenticated role, with no group role mapping, so the per-identity S3 grant applies to parents too.
- Core words: 8 fixed cards (`src/lib/grid.ts`) seeded in the child's home language. They live in their own row outside the board grid and never move. Resizing the grid never moves cards and refuses to shrink below a placed card.
- `scripts/verify-isolation.ts` proves one parent can't see or change another parent's data or files.

Scene-to-board flow and weekly report are documented as they are built.

## Step 3

- **Child mode** (`/app/board`) is outside the sign-in screen. Amplify keeps tokens but throws once the access token expires with no network, so wrapping it in the Authenticator would show a sign-in page offline after about an hour. It reads the board from IndexedDB, then syncs.
- **Device copy** (`src/lib/db.ts`, Dexie): `boards` (child, board, cards snapshot), `blobs` (card photos and recordings by S3 path), `events` (usage not yet synced). Sign-out clears all of it.
- **Speaking** (`src/lib/voice.ts`): recordings are decoded into Web Audio buffers when the board loads, so a tap plays from memory. A card without a recording uses the phone's speech voice (home language if the phone has it, otherwise the English word). Polly arrives in Step 5.
- **Usage sync** (`src/lib/sync.ts`): taps, sentences and new cards queue in IndexedDB. Every 60 s, on reconnect and when the app is reopened, events are merged into that day's `UsageDay` row (`mergeUsage`) and removed only after the row is saved.
- **Adding cards** (`/app/edit`): photo → square crop → WebP ≤ 200 KB in the browser (`cropToCard`, reused for scene cards in Step 4) → S3 `media/{identityId}/images/` → next free cell. Voices are recorded press-and-hold (max 3 s) and uploaded to `media/{identityId}/audio/`.
- **PWA**: `vite-plugin-pwa` precaches the app shell; the installed app opens at `/app/board`.
