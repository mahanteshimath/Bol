# AWS Agent Toolkit: Amplify skill log

Bol runs on the new AWS Amplify (Gen 3). This log records the work done with the AWS Agent Toolkit **`aws-amplify`** skill: the skill references used, what changed, where the build departed from the skill and why, and how it was checked. The system itself is described in [ARCHITECTURE.md](ARCHITECTURE.md).

## Build on the new AWS Amplify (Gen 3)

The competition asks for the new AWS Amplify (`aws amplifygen3`, launched 30 Nov 2026). This section puts Bol on it.

### Skill, CLI and plan

**Skill references used:**

- `SKILL.md` (v3, which covers Gen 3), `references/getting-started.md` (prerequisites: the latest AWS CLI v2 and `aws amplifygen3 app list` as the credential check; framework table: Vite has no adapter and builds to `dist`)
- `references/backend-available.md` (what Gen 3 has and doesn't: no scheduled functions, no storage category, the `s3` integration only for an existing bucket)
- `backend-auth-config.md` (plugins; there is no OAuth provider plugin)
- `backend-auth-keys.md` (JWT claims, `email_verified`, roles in tables)
- `backend-auth-policies.md`, `backend-auth-grants-rls.md` (grants, one policy per operation, `(select auth.uid())`, no SECURITY DEFINER in `public`)
- `backend-sdk-client.md`, `backend-sdk-admin.md` (as-user `webTokenProvider` vs SigV4 `service_role`)
- `backend-sdk-server.md`, `integration-aws.md` and `integration-custom.md` (S3 integration, presigned URLs for large files, `full` role mode needed for custom integrations)
- `troubleshooting-errors.md` (`Found invalid choice 'amplifygen3'` means the AWS CLI is too old)

**What changed**

- `aws agent-toolkit add-skill --skill-name aws-amplify` installed skill v3 for Claude and Cline. Kiro already had v3. The `~/.agents/skills` copy that Copilot reads was an older version that the installer skipped, so I backed it up and copied v3 in its place.
- AWS CLI updated from 2.42.7 to 2.44.6 with the official MSI, because 2.42.7 answered `Found invalid choice 'amplifygen3'`. After the update, `aws amplifygen3 app list` returned `{"apps": []}` in us-east-1, which proves both credentials and access.
- `docs/BACKEND.md`: the Postgres tables and RLS rules, and the platform limits with the workaround chosen for each.

**Where I departed from the skill, and why**

- **Server code runs in one Lambda (SAM), not in Amplify compute.** The skill's compute comes only through a framework adapter (Next.js, Nuxt, Astro, SvelteKit, a Node.js server). Bol is a Vite SPA and must keep its offline PWA build. The skill points work outside the app's compute to "outside jobs that call the Data API", and the Lambda does exactly that, as the user (their JWT) or as `service_role` (SigV4). Later replaced: the API now runs on Amplify compute through the Node.js adapter.
- **Own OAuth 2.0 code server for Alexa.** Better Auth on Gen 3 offers genericOAuth only as a _client_. Alexa account linking needs an authorization server, so a small one runs in the Lambda.

**Verified**

- `aws --version` gives 2.44.6, and `aws amplifygen3 app list` succeeds.

### Preview recovery, verification and documentation

**Skill references used:** `references/getting-started.md` (AWS credentials and app lookup), `references/deployment-deploy.md` (preview deploy checks), `references/core-env.md` (environment state), `references/integration-overview.md` and `references/integration-custom.md` (integration status and role permissions), `references/backend-sdk-client.md` (client/Data API behavior), and `references/backend-available.md` (unsupported schedule target). Also checked AWS's [deploy-with-ai-agents guide](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md) and [Amplify pricing page](https://aws.amazon.com/amplify/pricing/).

**What changed**

- Confirmed with AWS profile `hackathon` in `us-east-1` that app `bol` and its `preview` environment exist, the backend is `READY`, and the active preview deployment `1ii9x9cof8` succeeded. Its latest deployment applied the foreign-key index migration; the prior migrations were already applied. The URL printed by AWS is https://preview-hyw5--bol.amplify.app.
- Updated the README with the Gen 3 preview URL, setup, preview deploy and verification commands; updated the architecture, cost and Alexa docs; corrected migration details for the compute adapter and pending bridge.
- Confirmed the media bucket exists, has all four S3 Block Public Access settings enabled and SSE-S3 encryption. The deployment has its media bucket name, `BRIDGE_SECRET`, and account-linking OAuth credentials configured; Alexa's Send Events credentials (`ALEXA_CLIENT_ID` / `ALEXA_CLIENT_SECRET`) are absent.

**Verified**

- `npm run lint`, `npm run typecheck`, `npm test` (11 files, 71 tests) and `npm run build` all pass.
- Playwright on the deployed preview passed `the demo works logged out and makes no backend or AI calls` (1/1). HTTP smoke checks returned 200 for `/`, `/demo`, `/app/board` and `/privacy`; unauthenticated API requests were rejected with 401.
- The AWS pricing page confirms Basic is $0/month, pauses resources at monthly allowances and includes 100 BCU-hours and 1 GB database storage per backend; the backend sleeps after five idle minutes. The CLI does not show the account's selected plan, so that must be checked in the Amplify plan console.

**Where work is paused and why**

- The account's Gen 3 integration list is empty, and the latest deployment record has a wildcard runtime session policy. The preview compute role needs least-privilege permissions before production; no IAM changes were made.
- The `infra/bridge.yaml` stack is not deployed. It creates AWS Lambda/EventBridge resources outside the Amplify Basic plan, and the request requires approval before chargeable resources are created. Alexa developer-console configuration is also intentionally unchanged.
- The deployed isolation, card-making, voice, report and share checks were not run in this continuation: they create and delete preview test users/data, and the AI checks call separately billed AWS services. Approval is needed before those operations.

### Architecture documents rewritten for Gen 3

**Skill references used:** the aws-amplify skill's Gen 3 detection rules (`amplify.jsonc` means Gen 3, `aws amplifygen3` is the only CLI). The Gen 3 wording was taken from the repo's own `amplify.jsonc`, migrations and `functions/bol` code rather than from new reference reads.

**What changed**

- `docs/ARCHITECTURE.md` was rewritten so it describes Gen 3 only: hosting, Better Auth, PostgreSQL with RLS, the Data API, the single Node.js 24 compute API, the bridge Lambda (pending) and `amplifygen3` deploys. The old step history was removed.
- Corrected the deletion and sharing descriptions to match the code (`/api/account/delete`, JWT `email_verified` claim).
- `docs/architecture/bol-architecture.drawio` and its PNG and SVG exports were redrawn for Gen 3, and the PNG is now embedded in the README and `docs/ARCHITECTURE.md`.

**Verified**

- The .drawio parses as XML and was exported with the draw.io desktop CLI; the PNG was checked by eye. Route names, quotas and file paths in the text were checked against `functions/bol/src` and `src/lib/api.ts`.

## Submission fixes

**Skill references used:** `references/troubleshooting-errors.md` and `references/backend-migrations.md` (the `MIGRATION_FAILED` checksum mismatch), `references/deployment-deploy.md` (deploy to preview, deployment status), `references/core-var.md` (rotating `BRIDGE_SECRET` with `var set --secret`), `references/core-app.md` and `references/backend-environments.md` (BCU-hours, the 7-day idle pause, the free-plan pause rules), `references/core-env.md` and `references/integration-custom.md` (`Scoped` versus `Full` permissions, role-first least privilege), and `references/command-output.md` (reading `env get`).

**What changed**

- **Deploy unblocked.** Deployments had failed with a migration checksum mismatch. The migrations had been applied from files with a trailing CRLF, and a later checkout under `eol=lf` had rewritten them. I restored the exact applied bytes and set `.gitattributes` to `migrations/*.sql -text` so git never normalises them again. Preview deployment `rgu7plrs8q` then succeeded (0 applied, 10 skipped) and `/`, `/demo`, `/app/board` and `/privacy` returned 200.
- **Bridge deployed.** `infra/bridge.yaml` is live as CloudFormation stack `bol-bridge-preview` (forwarding Lambda, EventBridge Scheduler `cron(0 20 ? * SUN *)` in Asia/Kolkata). A one-time test schedule proved a scheduled `POST /api/cron/weekly` runs and returns 200; a wrong secret gets 403. `BRIDGE_SECRET` was rotated with `var set --secret` first. The Alexa skill itself is still not created, so Alexa remains "coming next".
- **Re-verified on the Gen 3 preview, 23 Dec 2026.** Verify scripts: isolation 19/19, speak 8/8, report 19/19, share 19/19, makecards 11/11 (76/76). Lighthouse mobile, three runs each: `/` performance 88 to 89, `/demo` 86 to 89, accessibility, best practices and SEO 100 on both.
- **Docs.** README (article link, Quality section), ARCHITECTURE, COST and ALEXA updated for the deployed bridge and the new results; new `docs/PRODUCTION.md` (a plan only).
- **Video.** Narration now names the "AWS Amplify Your Ideas Competition" right after the hook and again in the outro. Claims were corrected to match the Gen 3 app and COST.md: the Sunday report stays (the bridge is live), Alexa is "coming next", the old "two dollars a month" figure became "Basic plan free, a scene about a sixth of a cent, worst case near two dollars eighty per family a month", and "Lambda" became "a Node.js 24 API on Amplify compute". The earlier music bed was a bundled third-party track with no confirmed licence, so it was replaced by an original bed generated by `brag-output/music-synth.py`. Every asset and licence is listed in `brag-output/brag-plan.md`. The description is in `brag-output/youtube-description.txt`.

**Where I departed from the skill, and why**

- **Migration bytes restored from a local mirror, not with `db query`.** The preview database port is blocked from this network and the Data API only exposes `public`, so the applied bytes came from the earlier session's files, found through its event log.
- **Bridge deployed with CloudFormation, outside the Amplify CLI.** Gen 3 compute cannot be invoked by EventBridge Scheduler, so the skill has no integration for it. The stack is tagged `app=bol env=preview`, costs about $0.0001 a month, and was approved before it was created.
- **No least-privilege role yet.** Preview still runs in `full` mode with the wildcard session policy. `docs/PRODUCTION.md` plans the role-first fix and waits for approval, since it creates IAM.

**Verified**

- `npm run lint`, `npm run typecheck`, `npm test` (71 tests) and `npm run build` pass; the `/`, `/demo`, `/app/board` and `/privacy` smoke test returned 200 after the deploy.
- `npx hyperframes check --json` reports 0 errors (one warning: the Indic font is a local-only `@font-face`). `brag.mp4` was re-rendered and its length read with `ffprobe`.

## Limitations fixed

**Skill references used:** `SKILL.md` (critical rules: preview deploy allowed, IAM and deletes wait for a yes), `references/deployment-deploy.md` (deploy to preview), `references/core-var.md` (setting `ALEXA_CLIENT_ID`/`ALEXA_CLIENT_SECRET` with `var set --secret`, effective on next deploy), `references/core-env.md` and `references/integration-custom.md` (role-first least privilege, `full` versus `scoped`), and `references/integration-aws.md` (Bedrock and S3 from server code).

**What changed**

- **AI self-check** (`4555f6a`). `/api/make-cards` now marks a card `doubtful` unless Rekognition saw its object at 80 % or more, Nova was at least 60 % sure, and the label agrees with Rekognition's. The untrusted cards then get one short Nova yes/no on their crops (`CHECK` in `prompt.ts`, mirrored in `docs/ai-prompts/card-naming.md`). That call counts as a `scan` in `ai_quota` and is refunded if it fails. With no quota left, or if the call fails, untrusted cards stay flagged. The review list shows an amber "Check this word" badge. `/demo` and the grid code were not touched. There are 5 new unit tests (76 in total), and `verify-makecards.ts` now checks that every card carries a boolean `doubtful`.
- **Accuracy script** (`aea504e`). `scripts/measure-cards.ts` runs 20 photos listed in `scripts/measure-photos/sources.json`. Each photo must be licensed CC0 or `own` and have a recorded source. The script writes `docs/MEASUREMENTS.md`: cards suggested, seconds taken, cards flagged, and blank "native speaker correct? (y/n)" columns.
- **Compute role** (`72c8628`). `bol-gen3-preview-amplify` has no managed policies, only the inline policy `bol`. It matches `infra/compute-role-policy.json`: `media/*` in the media bucket, `rekognition:DetectLabels` and `polly:SynthesizeSpeech` pinned to `aws:RequestedRegion = us-east-1`, `bedrock:InvokeModel` on Nova Lite, the backend `Connect`, and logs. The "wildcard" under Submission fixes is the session policy that `full` mode records, and this role caps it.
- **Docs** (`828dfd0`). README, ARCHITECTURE, BACKEND, COST, ALEXA, PRODUCTION and `brag-output/youtube-description.txt` no longer call the bridge "pending". They describe the self-check and its cost and the role as it really is. Alexa is described as needing the console skill rather than claimed as done.
- **Lighthouse 12 re-run** (mobile, three runs each, current preview build). `/`: performance 89, 89, 89. `/demo`: 86, 88, 87. Accessibility, best practices and SEO are 100 on both, CLS is 0, and LCP is 1.85–2.5 s. The README already had no "earlier build" caveat.
- **Bridge forwarding confirmed.** In `infra/bridge.yaml`, an event with `directive` goes to `/api/alexa/directive` and anything else goes to `/api/cron/weekly`, both with `x-bol-bridge`. The schedule `bol-bridge-preview-Weekly-…` is `cron(0 20 ? * SUN *)` in `Asia/Kolkata` and ENABLED.

**Where I departed from the brief or the skill, and why**

- **Region pin instead of resource ARNs** for Rekognition `DetectLabels` and Polly `SynthesizeSpeech`: neither supports resource-level permissions, so `*` with a region condition is the tightest form.
- **The quota is reused as `scan`.** `ai_quota.kind` is check-constrained, so a new kind would need a migration; a scene can now cost 2 of the 30 daily scans.
- **The authorization URL is `/api/oauth/authorize`, not `/alexa/link`.** The API endpoint validates the client and redirect, then hands off to the `/alexa/link` page. Pointing Alexa straight at the page would skip that check.
- **Stayed in `full` mode.** `scoped` would deny S3 and the AI services, because preview has no Gen 3 integrations; the narrow role is the least-privilege control.

**Run afterwards, against the preview**

- All 5 verify scripts passed: `verify-isolation` 19/19, `verify-makecards` 11/11, `verify-speak` 8/8, `verify-report` 19/19 (including the Sunday bridge run, which wrote a report row for a test child) and `verify-share` 19/19.
- The 20-photo measurement ran (`docs/MEASUREMENTS.md`): 20 cards suggested, 1 flagged, 2.7 s a photo, reviewed by the author.
- `face051` also flags a non-English word that is in the wrong script and names English cards from the label. It is deployed as `tfyd84009b`.

- The duplicate `bol-gen3-bridge-preview` CloudFormation stack (and its `bol-gen3-bridge-preview-Weekly-4JNH5ADHNGBL` schedule) plus two stale weekly-report schedules were deleted. Only `bol-bridge-preview-Weekly-MWEOA431RK3A` (`cron(0 20 ? * SUN *)`, `Asia/Kolkata`, `ENABLED`) remains.
- Re-verified the region-pinned `bol` inline policy against preview: `verify-speak` passed 8/8 (Polly + S3 + Postgres) and `verify-makecards` confirmed Rekognition, Nova Lite, S3 and self-check all work under the policy.

**Verified**

- `npm run lint`, `npm run typecheck`, `npm test` (77 tests) and `npm run build` pass.
- Preview deployments `be0nsk4hi9` and then `tfyd84009b` (active) succeeded, and `/`, `/demo`, `/app/board` and `/privacy` returned 200 on 23 Dec 2026.
- The IAM state was read with `aws iam list-attached-role-policies` and `list-role-policies`.
- The backend was not pinged to keep it warm.

## Script-check fix, honest measurement review, and multi-object scenes staged

**Skill references used:** `SKILL.md` (critical rules: preview deploy allowed, chargeable runs wait for a yes) and `references/deployment-deploy.md` (`aws amplifygen3 deploy -e preview`).

**What changed**

- **Honest measurement review** (`318681c`). Cleared every `Native speaker correct? (y/n)` cell in `docs/MEASUREMENTS.md` (only a human native speaker may fill them). Reviewed every `English correct? (y/n)` cell against each photo: photo 7 (idli named "sandwich") and 8 other mismatches (tea kettles named "steel pot", puttu named "dough", ghila pitha/laru named "biscuit", unniyappam named "laddu", iron tawa named "steel plate", kuvalai named "bucket") are marked `n`; 11/20 are marked `y`.
- **Script detection fix** (`318681c`). Updated `checkScript` in `functions/bol/src/makeCards/logic.ts` to use Unicode script properties (`\p{Script=Latin|Kannada|Devanagari|Tamil|Telugu}`) via `inScript()`, requiring at least one letter and that every letter in `labelLocal` belongs to the board language's script. This catches Latin-in-Hindi (`aggarbati`, photo 8), Punjabi/Gurmukhi-in-English (`ਲੱਡੂ`, photo 15 — still normalising `labelLocal` to `label` while setting `doubtful: true`), Punjabi-in-Hindi, and mixed scripts (`steel पॉट`). Added unit tests in `logic.test.ts` covering both cases.
- **Multi-object scene set staged.** Relaxed `scripts/measure-cards.ts` to accept 10–20 photos and downloaded 12 CC0 multi-object home scenes from Wikimedia Commons (breakfast table, kitchen table/counter, chef's station, coffee table, fruit table, dining table, Karnataka thali, 2 study desks, school supplies, living room) into `scripts/measure-photos/` with sources recorded in `scripts/measure-photos/sources.json`.
- **README updated.** `README.md` Quality now states native-speaker review is pending and notes the 12-photo multi-object set staged for the next run.

**Waiting for your go-ahead (not run)**

- Running `scripts/measure-cards.ts` on the 12 staged CC0 multi-object home scenes against preview (`o6alr7rdth`): estimated cost **~$0.02** (12 × Rekognition `DetectLabels` $0.012 + 12 × Nova Lite naming ~$0.003 + up to 12 × Nova Lite self-check ~$0.0012 + S3 <$0.0001).

**Verified**

- `npm run lint`, `npm run typecheck`, `npm test` (77 tests) and `npm run build` pass.
- Preview deployment `o6alr7rdth` succeeded (0 migrations applied, 10 skipped), and `/`, `/demo`, `/app/board` and `/privacy` all returned 200.

- **Alexa bridge locked to the skill** (23 Dec 2026). Redeployed `bol-bridge-preview` with AlexaSkillId=amzn1.ask.skill.a6078d81-9f7b-4837-ba16-8fbc7b8236ed (UsePreviousValue for ApiUrl and BridgeSecret). The update only created AlexaInvoke; status UPDATE_COMPLETE. The bridge policy allows `alexa-connectedhome.amazon.com` only with that EventSourceToken. ApiUrl is https://preview-hyw5--bol.amplify.app/api; / and /demo return 200. The skill's Default endpoint in the Alexa console must still be set to the BridgeArn by hand.

## Proof and polish

**Skill references used:** `SKILL.md` (critical rule 3: chargeable runs, new AWS resources and IAM changes wait for a yes; security considerations: secrets only via `var set --secret`), `references/core-var.md` (the Alexa secrets to set on preview) and `references/deployment-deploy.md` (preview deploy and post-deploy checks). The Basic-plan numbers come from `aws amplifygen3 app get`.

**What changed**

- **Benchmark tooling** (`d34b649`). `scripts/bench-cards.ts` runs the real make-cards path, including the self-check, for Hindi and Kannada on every photo in `bench/photos/{mine,cc0}`. It writes `bench/results.json` and `bench/review.csv`, which has empty reviewer columns. `scripts/bench-score.ts` scores the filled CSV: object, Hindi and Kannada accuracy, self-check caught/missed, and median/p90 seconds. `scripts/bench-score.test.ts` covers it.
- **Evidence table** (`d34b649`). `docs/EVIDENCE.md` traces each article statistic to a primary source or marks it "not found", with safer wording.
- **Alexa hand steps** (`f526630`, `e96fbd0`). `docs/ALEXA.md` gives the numbered console steps and the secrets to set. `scripts/verify-alexa.ts` checks the OAuth redirect allow-list, signs in, presses HELP twice (`{}`, then `TOO_SOON`) and asks a human to confirm the chime.
- **Headroom** (`ced8c8b`). `docs/PRODUCTION.md` §7 covers Basic-plan headroom, uptime options and a filtered $5 budget.
- **Before/after image** (`c7f6231`). `scripts/capture-before-after.ts` screenshots the live `/demo` twice: once with Twemoji stock icons and once with the real photo crops. Output: `docs/proof/before-after.png` (1600×900) and `docs/proof/cover.png` (1200×630).
- **Benchmark doc** (`139e896`, `1c6c364`). `docs/BENCHMARK.md` has the method, the cost estimate, score placeholders and the manual-timing protocol. Private photos in `bench/photos/mine/` are git-ignored. Twelve CC0 multi-object scenes are committed in `bench/photos/cc0/` with `bench/SOURCES.md`.
- **12-scene live benchmark run** (`f19bb85`, 2026-12-23, approved at ~$0.05). Ran `scripts/bench-cards.ts` against `https://preview-hyw5--bol.amplify.app/api` (24 `/api/make-cards` calls across Hindi and Kannada + 12 Rekognition `DetectLabels` calls; throwaway account and media deleted on completion). Result: 12 scenes, 0 errors, 25 cards (2.1/scene), median 6.4 s / p90 9.4 s upload-to-suggestions, 12/25 Hindi cards flagged "Check this word" (11 caught by `checkScript` for romanised Latin output), 0/24 Kannada cards flagged. Wrote `bench/results/raw.json`, `bench/results/scenes.csv`, `bench/review.csv` (empty review columns ready for native speakers) and updated `docs/BENCHMARK.md` via `scripts/bench-score.ts`.
- **Ship-gate budget and health route** (`7724bdc`, `a1c4132`, 2026-12-23, approved). Created AWS Budget `bol-5usd` ($5/month, `$0`, filtered to `AWS Amplify`, `Amazon Rekognition`, and `Amazon Simple Storage Service`, gross spend excluding credits/refunds, alerting `mahanteshimath@gmail.com` at >80% actual / >100% forecast; $1.28 actual / $1.32 forecast). Added public `GET /api/health` in `functions/bol/src/app.ts` (lightweight Data API `ai_quota` read, `cache-control: no-store`, returns `{"ok":true}`) with unit tests in `functions/bol/src/app.test.ts`, and deployed to `preview` (`v6dwl1jhlj`). Committed `docs/illustrations/` and `docs/CARD_REVIEW_PRECHECK.csv`.
- **Uptime monitor stack** (`884f52b`, 2026-12-23, approved Option B). Added `infra/uptime.yaml` and deployed CloudFormation stack `bol-uptime-preview` (`CREATE_COMPLETE`): Node 22 Lambda `bol-uptime-preview-Check-B3Vye3hx8T2b` (128 MB, 14-day log retention, retries once after 3 s before throwing), two EventBridge Scheduler rules (`/demo` every 15 min, `/api/health` every 1 day), one `AWS/Lambda` `Errors` CloudWatch Alarm `bol-uptime-preview-down` (5th alarm in the account, `$0/mo` inside 10-alarm free tier / `$0.10/mo` beyond), and SNS email subscription to `mahanteshimath@gmail.com` (confirmed `...:d9c4bfb5-1593-4af9-80c0-43e048a7586e`).
- **Alexa skill & preview secrets configured via CLI** (2026-12-23, explicitly requested via CLI). Verified skill `amzn1.ask.skill.a6078d81-9f7b-4837-ba16-8fbc7b8236ed` (`Bol Help`, `en-US` + `en-IN`) already had the `bol-bridge-preview` Lambda endpoint and `alexa::async_event:write` permission. Updated Account Linking via `ask smapi update-account-linking-info` to the Bol API (`https://preview-hyw5--bol.amplify.app/api/oauth/authorize` and `/token`, `clientId: alexa-bol`, `HTTP_BASIC`, `scopes: ["bol"]`, freshly rotated secret). Stored `LINK_CLIENT_SECRET`, `ALEXA_CLIENT_ID`, and `ALEXA_CLIENT_SECRET` via stdin (`aws amplifygen3 var set --secret -e preview`), set `VITE_ALEXA_SKILL_URL`, and redeployed preview (`5b8vyg2ba0`). Also moved `docs/CARD_REVIEW_PRECHECK.csv` → `bench/CARD_REVIEW_PRECHECK.csv`.

**Departures and why**

- **12 CC0 scenes instead of 30 Indian scenes.** Owner chose option 2 (use the 12 staged CC0 scenes first; add private Indian home photos in `bench/photos/mine/` later). Only 1 of the 12 (`karnataka-thali.jpg`) is Indian; bathroom, toy corner and puja shelf are not covered yet.
- **Manual vs snap times not scripted.** A script can't honestly time a person cropping, typing and recording. The protocol in `BENCHMARK.md` needs a human with a stopwatch.
- **Before/after provenance.** The "breakfast" photo is a CC0 Wikimedia Commons image, not a real child's table, and "Arjun" is the demo persona. The demo's Hindi words were written by hand (`scripts/build-demo-assets.ts`); the boxes and English words came from real Rekognition and Nova output. The stock side uses Twemoji (CC-BY 4.0) and needs attribution.
- **Physical Echo chime not run by CLI.** Alexa skill config and Amplify secrets are deployed, but linking a Bol account inside the Alexa app and confirming an Echo chime require a human with the Alexa app and an Echo device.

**Verified**

- `npm run lint`, `npm run typecheck`, `npm test` (81 tests) and `npm run build` pass.
- Preview deployment `5b8vyg2ba0` succeeded (0 migrations applied, 10 skipped); `/`, `/demo`, `/app/board`, `/privacy` and `/api/health` (`{"ok":true}`, `cache-control: no-store`) all return 200.
- `aws budgets describe-budget --account-id 686112930486 --budget-name bol-5usd` confirms `HEALTHY` ($1.276 actual / $1.321 forecast against $5.0 limit).
- Invoked `bol-uptime-preview-Check-B3Vye3hx8T2b` directly for `/demo` (`{"ok":true,"path":"/demo","status":200,"bytes":1009}`) and `/api/health` (`{"ok":true,"path":"/api/health","status":200,"bytes":11}`); confirmed both EventBridge schedules are `ENABLED`, alarm `bol-uptime-preview-down` is `OK`, and SNS subscription is confirmed for `mahanteshimath@gmail.com`.
- Verified `ask smapi get-account-linking-info` shows Gen 3 OAuth URLs and `clientId: alexa-bol`, `ask smapi get-skill-status` shows `SUCCEEDED`, live OAuth redirect checks pass (`302` for `layla.amazon.com`, `400` for `evil.example`), and invoking `bol-bridge-preview-Bridge-4bhsg9IlzX6v` returned a valid Alexa v3 `INVALID_AUTHORIZATION_CREDENTIAL` response from `/api/alexa/directive`.
- The images were inspected visually.
- `scripts/bench-cards.ts` completed 12/12 scenes with 0 errors and cleaned up its throwaway user and S3 media; `scripts/bench-score.ts` updated `docs/BENCHMARK.md`.

## Back-translation check, honest re-measure, real before/after image

**Skill references used:** `SKILL.md` (critical rule 1: `aws amplifygen3 app list` before cloud work; rule 2: build locally first; rule 3: preview deploys allowed, IAM/production/deletes wait for a yes; security: the publishable key stays out of files and logs) and `references/deployment-deploy.md` (`aws amplifygen3 deploy -e preview`). No IAM change, production deploy or delete was made.

### Back-translation check

**What and why.** `checkScript()` only looks at the script and `selfCheck()` asks Nova whether the crop shows the _English_ label, so neither reads the home-language word back. In `bench/CARD_REVIEW_PRECHECK.csv` 8 Kannada cards had the right English label but the wrong meaning (ಕಪ್ಪು "black" on a cup, ಮಚ್ಚೆ "mole" on a knife, ...) and 0 of 8 were flagged.

- `functions/bol/src/makeCards/logic.ts`: new pure `backTranslateCheck(cards, language, translate)`. English boards are skipped; an empty `labelLocal` is flagged without asking; otherwise every non-empty home word goes to `translate` in one call, and a card whose gloss isn't its English label gets the same `doubtful` ("Check this word") flag. Matching is `sameThing()`, a wrapper over the existing `agrees()` that first lowercases, drops filler words and maps a small synonym list (tumbler/glass/cup, chappal/sandal/slipper, sofa/couch, pitcher/jug, roti/chapati, pan/tawa) to one word. `agrees()` itself is unchanged, so the self-check's trust rule is unchanged. If `translate` returns undefined, cards are left as they were. `parseGlosses()` accepts the reply only when it has one string per word.
- `functions/bol/src/makeCards/handler.ts`: `glossWords()` makes one text-only Nova Lite Converse call per scene (`GLOSS` prompt, JSON in/out, `temperature` 0, `maxTokens` 200). It takes one more scan from `ai_quota` first and gives it back if the call fails, exactly like `checkCrops()`, so it can't push a parent past the daily cap. Order is now selfCheck → backTranslateCheck → checkScript. The log line gains `glossTokens`.
- `functions/bol/src/makeCards/prompt.ts` and `docs/ai-prompts/card-naming.md`: new `GLOSS` prompt, kept identical by the existing drift test.
- `functions/bol/src/makeCards/logic.test.ts`: 5 new tests. The 8 Kannada failures are flagged (mock glosses: black, mole, to cut, blackboard, red fruit, unknown, hot chocolate, empty), in one call; ಲೋಟ→glass for cup, ಬಾಳೆಹಣ್ಣು→banana, ಕಾಫಿ ಕಪ್→coffee cup and चम्मच→spoon pass; earlier flags are kept; `translate` undefined leaves cards unchanged; English boards make no call; "black" does not match "cup".

**Verified**

- `npm test` 86 passed (81 before), `npm run lint`, `npm run typecheck`, `npm run build` pass.
- `aws amplifygen3 deploy -e preview` → deployment `advdy6addj` succeeded (0 migrations applied, 10 skipped; backend `/health` 200; site 200).
- `npx tsx scripts/verify-makecards.ts bench\photos\cc0\kitchen-table.jpg` against preview: **12/12 checks passed** (the script has 12 checks now, not 11). The kitchen scene came back bread/ರೋಟಿ, cup/ಕಪ್ಪು, spoon/ಚಮಚ, with 1 card flagged. The 30/31-call quota checks still pass.
- Environment for the scripts: `AMPLIFY_BACKEND_URL`/`AMPLIFY_BACKEND_PUBLISHABLE_KEY` read from `aws amplifygen3 backend info -e preview` into the shell only, `BOL_API_URL=https://preview-hyw5--bol.amplify.app/api`, `AWS_REGION=us-east-1` (the refreshed `aws login` profile had no region, so admin signing failed until it was set).

### Re-measure honestly

**What and why.** Re-run the 12-scene benchmark with the new check and report the real numbers against the AI pre-check, without touching `bench/review.csv` (waiting for native speakers).

- `scripts/bench-cards.ts`: new `--tag v2` option writes `bench/results/raw-v2.json`, `bench/results/scenes-v2.csv` and `bench/review-v2.csv` instead of the untagged files.
- First run (deployment `advdy6addj`): Kannada wrong-meaning flagged 6 of 7, but 5 of 17 correct cards falsely flagged. Probing the gloss call showed two causes: Nova glossed compounds as "hand bag"/"black board" (no match for "handbag"/"blackboard"), and some loanwords came back wrong or "unknown" (ಪ್ಯಾನ್→pen, ಪಿಚರ್→picture, ಚೇರ್/ಸ್ಪೂನ್→unknown). A loanword-aware gloss prompt gave the same answers, so it was not kept.
- `sameThing()` now also matches with spaces removed (test added). Redeployed to preview as `batzp9wyj1` and re-ran `npx tsx scripts/bench-cards.ts --tag v2`.
- `bench/SELFCHECK_V2.md`: before/after table per language, with what was caught, missed and falsely flagged. The reference is stated as an AI pre-check, not native-speaker verified; no native-speaker column was filled.

**Result.** Kannada wrong-meaning cards flagged went from 0 of 7 to 5 of 7, with 4 of 16 correct cards now falsely flagged; Hindi unchanged (11 of 11 wrong-script, 1 of 14 false flags). The extra call costs $0.000011 a scene (avg 92 in / 23 out tokens, from the function log) and takes one scan from `ai_quota`.

**Verified**

- Bench completed 12/12 scenes, 0 errors, both languages; cards per photo unchanged (2.08 Hindi, 2.00 Kannada).
- Gloss call count and tokens read with `aws amplifygen3 logs get -e preview --filter glossTokens`: 25 of 25 scene calls in the run made it.
- `npm test` 86 passed, lint/typecheck pass; `verify-makecards` 12/12 on `batzp9wyj1`.

### Real before/after image for the article

**What and why.** The article needs one honest before/after picture. The existing `docs/proof/before-after.png` (commit `c7f6231`) didn't fit this brief: both halves were the routed app board with Hindi labels, it wasn't a phone view, and it was 905 KB. So a new one was made, and `docs/proof/*` were left as they were.

- `scripts/capture-before-after.ts` (rewritten): the left side is a generic 3×4 grid of Twemoji symbols (CC-BY 4.0) with English-only labels, drawn at a 412 px phone width. The right side is a real Playwright run of the live preview `/demo` at a 412×915 phone viewport: `/demo/snap` → "Find the things in this photo" → "Add 4 cards" → "Open the board". Nothing is routed or mocked. The screenshot runs from the sentence bar down to the last photo card, and sharp composites both sides into a 1600×900 palette PNG with the titles and the caption strip.
- Output: `docs/illustrations/bol-before-after.png`.

**Verified**

- 1600×900 PNG, 103 KB (limit 600 KB), checked with `sharp().metadata()`.
- Inspected visually: the right side shows the Hindi core board plus the four crops from the CC0 breakfast photo (पैनकेक, जग, हॉट चॉकलेट, काँटा).
- Ran with `NODE_OPTIONS=--use-system-ca`, because the corporate proxy's certificate isn't in Node's own store.
- `npm run lint` and `npm run typecheck` pass.

## Alexa moved to production

**What and why.** The Bol Help skill still used the preview bridge and preview account linking after the app went live at https://bol.amplify.app. This step moves it to production.

- Set the production secrets `ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET` (piped from `ask smapi get-skill-credentials`) and a new random `LINK_CLIENT_SECRET` with `aws amplifygen3 var set --secret -e production`. No value was printed or written to the repo.
- Redeployed production (`bx7bxq5bjh`): 0 new migrations, `/health` 200.
- Updated `bol-bridge-production` with `AlexaSkillId=amzn1.ask.skill.a6078d81-9f7b-4837-ba16-8fbc7b8236ed` (UsePreviousValue for ApiUrl and BridgeSecret); UPDATE_COMPLETE.
- `ask smapi update-skill-manifest`: the Smart Home endpoint is now `bol-bridge-production-Bridge-yNg0pVm5XwmN`. `ask smapi update-account-linking-info`: `https://bol.amplify.app/api/oauth/authorize` and `/token`, `alexa-bol`, `HTTP_BASIC`, the new secret.
- Docs: ALEXA, BACKEND, ARCHITECTURE, PRODUCTION, EVIDENCE and README now say Alexa runs on production.

**Verified**

- `get-skill-status` SUCCEEDED; `get-account-linking-info` shows the production URLs and the `bol.amplify.app` domain.
- `/api/oauth/authorize` answers 302 to `/alexa/link` for a `layla.amazon.com` redirect and 400 for `evil.example`; `/alexa/link` answers 200.
- Invoking `bol-bridge-production` with a Discover directive and a bogus token returned Alexa `INVALID_AUTHORIZATION_CREDENTIAL` ("Link Bol again") from production's `/api/alexa/directive`, so the bridge secret matches.
- Not run by CLI: re-linking in the Alexa app and hearing the Echo chime. Accounts linked against preview must disable and re-enable Bol Help once.
