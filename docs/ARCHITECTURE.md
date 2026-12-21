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

Scene-to-board flow, offline sync and weekly report are documented as they are built.
