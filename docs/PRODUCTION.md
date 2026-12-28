# Keeping Bol live for judging (plan only)

## Compute role permissions (updated 24 Dec 2026)

The production role `bol-production-amplify` also allows `translate:TranslateText` (region-pinned to us-east-1), for the second reader in the card word check ([infra/compute-role-policy.production.json](../infra/compute-role-policy.production.json), statement `Translate`). It was applied with `aws iam put-role-policy`; the preview role was not changed, so a preview deployment of this code reads words with Nova only.

## Status, 24 Dec 2026: production is live

Production was deployed on 24 Dec 2026 at **https://bol.amplify.app** (deployment `yqohlugm1n`, then `qiu0i6ansn`), following the steps in section 3 below with your approval: bucket `bol-gen3-media-prod-686112930486`, role `bol-production-amplify`, production secrets, 10 migrations on an empty database, bridge stack `bol-bridge-production` and the uptime check moved to the production URL. Results: [EVIDENCE.md](EVIDENCE.md#production-verification-24-dec-2026). The Alexa skill was moved to production on 24 Dec 2026 (deployment `bx7bxq5bjh`, see [ALEXA.md](ALEXA.md)). The preview environment stays up. Sections 3 and 4 below are the original plan; section 4's "stay on preview" advice is superseded. Pausing and resuming: [RESUME.md](RESUME.md).
Judging runs 16 Jan to 12 Feb 2027 and the app must stay reachable the whole time. This is a plan. Nothing here has been done, and every step that creates a resource, changes IAM or costs money waits for approval.

Checked on 23 Dec 2026 with AWS profile `hackathon`, us-east-1, app `bol`, using the `aws-amplify` skill (`backend-environments.md`, `core-env.md`, `integration-custom.md`, `deployment-rollback.md`) and [COST.md](COST.md).

## 1. What can pause on the Basic plan, and what it does to the site

| Allowance (per month)                       | When it runs out or goes idle                                                             | Effect on the live site                                                                                                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hosting compute: 5 vCPU-hours, 400 GB-hours | The compute resource pauses until the next billing cycle. Overage is not billed on Basic. | `/api/*` stops answering. The static site, `/`, `/demo` and the offline PWA keep working because they are served from the CDN and make no backend call. Sign-in, scans, voices and reports fail. |
| Database: 100 BCU-hours per backend         | The backend pauses. `backend resume` is refused until 1 Feb (UTC) or an upgrade.          | Same as above, plus saved boards unreachable (data is kept).                                                                                                                                     |
| Database storage: 1 GB per backend          | The backend pauses on every plan.                                                         | Same as above. Resume is refused until the branch is under the limit.                                                                                                                            |
| 7 days with no backend use                  | The free plan pauses the whole backend. `backend resume` brings it back.                  | Same as above until someone resumes it. The first signed-in judge would hit it.                                                                                                                  |
| Data transfer 100 GB, 1 million requests    | The affected resource pauses.                                                             | Site unreachable. Not a realistic risk for a judging panel.                                                                                                                                      |

Two things matter most:

- **The 7-day idle pause is the realistic risk.** Judges will visit in bursts, with quiet gaps. The Sunday bridge call (`POST /api/cron/weekly`) runs `runForEveryChild`, which queries the database, so it counts as use. But it runs every 7 days, which is right on the limit.
- **`/demo` cannot pause.** It is static and makes no backend or AI call, so the pass/fail "reachable" check holds even if the backend sleeps. Only the signed-in app degrades.

## 2. Usage today

From `aws amplifygen3 app get --app bol` on 23 Dec 2026, 10:50 IST:

| Resource             | Used                          | Allowance |
| -------------------- | ----------------------------- | --------- |
| BCU-hours this month | 0.43                          | 100       |
| Backend status       | READY, last used 23 Dec 10:25 | n/a       |
| Max capacity         | 1 BCU, 1 day backup retention | n/a       |

Not available through the CLI: hosting vCPU-hours, data transfer, request count, and the account's selected plan. Check them in the Amplify console (Billing, Usage). The verify scripts and Lighthouse runs on 23 Dec used a few hundred requests and well under 1 vCPU-hour, so there is plenty of headroom. The 100 BCU-hour allowance would last the whole judging window even at several hours of active use a day (1 BCU = about 1 hour per hour of activity, and the backend sleeps after 5 idle minutes).

## 3. Standing up a Gen 3 production environment

The app already has an empty `production` environment slot (`aws amplifygen3 env get --env production` shows no deployment, permissions `Scoped`). Basic allows 2 environments and 2 backends per app, so this fits without an upgrade. It gets its own database and branch; nothing is copied from preview.

1. **Media bucket.** Create `bol-gen3-media-prod-686112930486` with Block Public Access on, SSE-S3 and the same CORS as the preview bucket. Cost: cents per month.
2. **Least-privilege role.** Preview already does this: `bol-gen3-preview-amplify` has no managed policies, only the inline `bol` policy (see [infra/compute-role-policy.json](../infra/compute-role-policy.json)), and it caps the wildcard session policy that `full` mode records ([AGENT_TOOLKIT.md](AGENT_TOOLKIT.md#preview-recovery-verification-and-documentation)). For production, copy it to `bol-production-amplify` with the production bucket and backend ARNs: S3 get/put/delete on the production media bucket prefix, `rekognition:DetectLabels`, `bedrock:InvokeModel` for the Nova Lite model id, `polly:SynthesizeSpeech`, and `amplifygen3:Connect` for the production backend. Trust `amplifygen3.amazonaws.com` for this account, app `bol` and environment `production`. Then `aws amplifygen3 env edit --role-arn <role> --env production --role-permissions-mode full`. Needs your go-ahead, because it creates IAM.
3. **Secrets.** `aws amplifygen3 var set` with `--secret` in `-e production` for `BRIDGE_SECRET` (new random value), `LINK_CLIENT_ID`, `LINK_CLIENT_SECRET` (new) and `MEDIA_BUCKET`, `BEDROCK_REGION` as plain variables. Secrets cannot be read back from preview, so they are generated fresh.
4. **Deploy.** `aws amplifygen3 deploy -e production` after lint, typecheck, tests and build pass. It applies the 10 migrations to an empty database. Then re-run the verify scripts against the new URL and check `/`, `/demo`, `/app/board` and `/privacy` return 200.
5. **Bridge.** Update the `bol-bridge-preview` stack parameters (or deploy a second stack) so the Sunday schedule calls the production URL with the production `BRIDGE_SECRET`.
6. **Keep preview on its narrow role.** Preview stays in `full` mode because it has no integrations; its role is what limits it.

Cost: Amplify Basic $0, S3 and the role cents, bridge about $0.0001 a month, AI calls about $0.0015 per scene capped by the daily quotas (COST.md). Total well under $1 a month at demo volume.
Effort and risk: about an hour, plus a fresh empty database (no test boards or accounts) and a new URL that must be changed in the README, the article and the YouTube description before the deadline.

## 4. Should the submission URL stay on preview?

**Stay on preview.** The submitted URL, README, article and video all point to `https://preview-hyw5--bol.amplify.app`, and it is verified (76/76 checks, Lighthouse accessibility 100). Moving would change four public places, empty the database, and add risk for no judging benefit. Preview is not a time-limited environment; it keeps serving as long as the app exists. Its compute role is already least-privilege (only the media prefix, DetectLabels, Nova Lite, Polly and its own backend).

Move to production only if you want a separate database and URL before judging. If you do, do it before 10 Jan so the links are updated well ahead of the 15 Jan deadline.

## 5. Monitoring

| What                    | How                                                                                                                                                                                                                                                            | Cost        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Spend alert             | An AWS Budget named `bol-5usd`, $5 a month, email at 80% actual and 100% forecast. An account-wide $30 budget (`My Monthly Cost Budget`) exists already; budgets without actions are free (see section 7).                                                     | $0          |
| Is `/demo` up           | An uptime check on `https://preview-hyw5--bol.amplify.app/demo` every 5 minutes with email on failure: Route 53 health checks on the CloudFront hostname (about $0.50 a month plus HTTPS), or a free external monitor such as UptimeRobot.                     | $0 to $0.50 |
| Keeps the backend awake | The same monitor (or a second one) calls a backend route once a day so the 7-day idle pause never triggers. There is no public health route today; adding `GET /api/health` that runs `select 1` through the Data API is a 5-line change and a preview deploy. | $0          |
| Resume if it pauses     | `aws amplifygen3 backend resume --app bol -e preview`, then `app get` until `READY`.                                                                                                                                                                           | $0          |

## 6. Smallest safe option (status on 23 Dec 2026)

1. **Done:** Created the filtered `$5` AWS Budget `bol-5usd` (`$0/month`, `AWS Amplify` + `Amazon Rekognition` + `Amazon Simple Storage Service`, gross spend excluding credits/refunds, alerting `mahanteshimath@gmail.com` at >80% actual and >100% forecast; currently `$1.28` actual / `$1.32` forecast).
2. **Done:** Deployed stack `bol-uptime-preview` ([infra/uptime.yaml](../infra/uptime.yaml), Option B: `$0.00/month` within the 10-alarm free tier — 5 alarms total in the account; `$0.10/month` if alarms ever exceed 10). Runs one Node 22 Lambda (`bol-uptime-preview-Check-B3Vye3hx8T2b`) on two EventBridge Scheduler schedules: `/demo` every 15 minutes (0 BCU) and `/api/health` once a day (~1.3 BCU-hours/month, preventing the 7-day idle pause). Alarm `bol-uptime-preview-down` watches the built-in `AWS/Lambda` `Errors` metric (`Period: 900`, `Threshold: 1`) and notifies SNS topic `bol-uptime-preview-AlertTopic-KoDFoTMOenQg` (`mahanteshimath@gmail.com` — confirm the SNS email once).
3. **Done:** Added `GET /api/health` (`functions/bol/src/app.ts`, runs a lightweight Data API `ai_quota` query with `cache-control: no-store`, returns `200 {"ok":true}`) and deployed to preview (`v6dwl1jhlj`).
4. Leave the submission URL on preview. Skip the production environment unless you want a separate database; the steps are in section 3 and need a separate yes (IAM, new bucket, new URL).

## 7. Can judging traffic exhaust the Basic plan? (checked 23 Dec 2026)

No, as long as the uptime check targets `/demo`, not `/api`. The numbers below use the measured build and `aws amplifygen3 app get` on 23 Dec.

| Allowance (month)         | One judge visit, worst case                                                                                                                                     | Visits to use it up                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 100 GB transfer           | Every built file (`dist`, 1.02 MB, 111 files) plus every demo asset (`public/demo`, 0.41 MB, 50 files): 1.43 MB. A real visit loads a fraction.                 | about 70,000                                                                             |
| 1 million requests        | Those 161 files, once each                                                                                                                                      | about 6,200                                                                              |
| 100 BCU-hours per backend | Only signed-in use wakes the backend: 0.5 BCU while awake, asleep after 5 idle minutes (COST.md). A 20-minute signed-in session ≈ 0.21 BCU-hours.               | about 480 such sessions (1.07 BCU-hours used so far in December)                         |
| 5 vCPU-hours compute      | Only `/api` calls use it; the CLI doesn't report it. A scan's server time is mostly waiting on Rekognition and Nova (2.7 s average per photo, MEASUREMENTS.md). | Not measurable from the CLI. Check Amplify console → Usage after the first judging week. |

Judging (16 Jan to 12 Feb) spans two billing months, so each month gets a fresh allowance.

The one way to break it is a keep-awake ping. An uptime check every 15 minutes:

- on `/demo` (static, 1,009 bytes of HTML) uses 2,880 requests and about 3 MB a month: 0.3% of the request allowance and no BCU;
- on any `/api` route would wake the backend 96 times a day for at least 5 minutes each, about 8 hours a day × 0.5 BCU × 31 days ≈ 124 BCU-hours. That is over the 100 allowance and would pause the backend mid-judging.

Smallest fix, already in section 6: point the 15-minute check at `/demo` only, and call `/api/health` at most once a day to stop the 7-day idle pause (≈ 0.04 BCU-hours a day, about 1.3 a month).

Uptime options for the 15-minute `/demo` check (each creates something, so each waits for your yes):

| Option                                                                       | Cost a month                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Free external monitor (for example UptimeRobot), email on failure            | $0; no AWS resources, you create the account                        |
| EventBridge Scheduler → tiny Lambda that fetches `/demo` → alarm → SNS email | About $0.10 (one CloudWatch alarm); needs a new IAM role and Lambda |
| CloudWatch Synthetics canary every 15 minutes                                | 2,880 runs × $0.0012 = about $3.46, plus S3 for run artifacts       |

The $5 budget: AWS Budgets without actions are free, whatever the count ([pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/)). The account already has three: `My Monthly Cost Budget` ($30), `crayon-cinema-monthly` and `tariff-trail-hackathon`. A budget alerts on account-wide spend unless filtered. This month's gross usage is about $231 (Cost Explorer, before credits), almost all Bedrock models Bol doesn't use (Kimi K3.1, Nova Pro). Bol's own share is about $1.30: $1.14 of Amplify build minutes, with Nova Lite, Rekognition and S3 each under $0.10. So an unfiltered $5 budget would fire at once. Filter it to the Amplify, Rekognition and S3 services, or to a Bol cost-allocation tag. Bedrock can't be split by model in a service filter, so Nova Lite stays outside it; its cost is capped by the daily scan quota (COST.md).
