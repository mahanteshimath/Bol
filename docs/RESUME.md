# Resume and smoke test (judging window, 16 Jan to 12 Feb 2027)

Copy-paste commands for when the Bol backend is asleep. Every command uses the `hackathon` AWS profile in `us-east-1` and the app name `bol`. Commands marked **read-only** change nothing.
Why this happens: on the Basic (free) plan the service pauses the whole backend after 7 days with no use. A paused backend keeps its data and serves no `/api` or sign-in request until it is resumed. The static site, `/` and `/demo` keep working, because they are served from the CDN and never call the backend. Details are in [PRODUCTION.md](PRODUCTION.md) section 1 and the `aws-amplify` skill reference `backend-environments.md`.
What a visitor sees while it wakes: signed-in screens show the banner "Waking up your board — this takes a few seconds on the free plan" and retry up to 3 times (after 1 s, 2 s and 4 s). `/demo` and the offline child board never wait on the backend (`src/lib/wake.ts`).

## 0. Set up the shell (PowerShell)

```powershell
$env:AWS_PROFILE = 'hackathon'
$env:AWS_REGION  = 'us-east-1'
# Production URL (clean, no preview- prefix). Until production is deployed, use the preview URL instead:
$env:BOL_URL = 'https://bol.amplify.app'
# $env:BOL_URL = 'https://preview-hyw5--bol.amplify.app'
aws sts get-caller-identity          # read-only: expect account 686112930486
```

If it says the session expired, run `aws login --profile hackathon` (or refresh the profile's keys) and retry.
Bash equivalent: `export AWS_PROFILE=hackathon AWS_REGION=us-east-1 BOL_URL=https://bol.amplify.app`.

## 1. Check the backend state (read-only)

```powershell
aws amplifygen3 app get --app bol
```

Look at the `Backend` block:

| `Status`                                                                                                                                                                                                                           | Meaning                                  | Next                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------- |
| `READY`                                                                                                                                                                                                                            | Awake. `BCU-hours this month` shows use. | Go to section 3.           |
| `PAUSING`                                                                                                                                                                                                                          | Going to sleep now.                      | Wait a minute, then resume |
| `PAUSED`                                                                                                                                                                                                                           | Asleep (idle 7 days, or over a limit).   | Section 2.                 |
| `RESUMING`                                                                                                                                                                                                                         | Waking up.                               | Repeat this check.         |
| JSON for scripts: `aws amplifygen3 app get --app bol --output json` (field `Backend.Status`). Environments and URLs: `aws amplifygen3 env list`. The current deployment of production: `aws amplifygen3 env get --env production`. |

## 2. Resume a paused backend

```powershell
aws amplifygen3 backend resume --app bol
# wait until it says READY (checks every 15 s, up to 5 minutes)
1..20 | ForEach-Object {
  $s = (aws amplifygen3 app get --app bol --output json | ConvertFrom-Json).Backend.Status
  "$(Get-Date -Format T) $s"
  if ($s -eq 'READY') { break }
  Start-Sleep 15
}
```

The same command with an environment, as used in this repo's earlier notes: `aws amplifygen3 backend resume --app bol -e preview`. A resume covers the app's whole backend.
Resume is refused in two cases (the error text says which):

- **Over the storage limit** (1 GB per backend on every plan): free space first, then resume.
- **Out of BCU-hours** (100 per month on Basic): it can only be resumed on the 1st of the next month (UTC), or after an upgrade.
  Check both before the window with `aws amplifygen3 app get --app bol` (BCU-hours this month). On 24 Dec 2026 it showed 2.41 of 100.

## 3. Production smoke test (read-only apart from one health call)

```powershell
$u = $env:BOL_URL
# 1. Static pages and SPA rewrites: each must answer 200 and be the app shell (a reload on /demo must not 404)
foreach ($p in '/', '/demo', '/demo/report', '/privacy', '/app/board') {
  $r = Invoke-WebRequest -Uri "$u$p" -UseBasicParsing -MaximumRedirection 0 -ErrorAction SilentlyContinue
  '{0,-14} {1}  {2} bytes' -f $p, $r.StatusCode, $r.RawContentLength
}
# 2. The API and database, which is what wakes a paused backend (expect 200 {"ok":true})
$sw = [Diagnostics.Stopwatch]::StartNew()
try { $h = Invoke-WebRequest -Uri "$u/api/health" -UseBasicParsing; "$($h.StatusCode) $($h.Content) in $($sw.ElapsedMilliseconds) ms" }
catch { "health failed: $($_.Exception.Message) after $($sw.ElapsedMilliseconds) ms (503/504 = still waking: repeat in 10 s, or run section 2)" }
# 3. Private media is not public: the bucket answers 403 to an unsigned read
#    (get the bucket name from `aws amplifygen3 var list -e production`, variable MEDIA_BUCKET)
# 4. Sunday schedule and Alexa bridge exist and are enabled
aws scheduler list-schedules --query "Schedules[?contains(Name,'bol')].[Name,State]" --output table
# (stack is bol-bridge-preview today; use the production stack name once it exists)
aws cloudformation describe-stacks --stack-name bol-bridge-preview --query "Stacks[0].StackStatus" --output text
# 5. The /demo test with no outside requests (Playwright, from the repo folder)
$env:PW_BASE_URL = $u; $env:PW_CHANNEL = 'msedge'; npx playwright test
```

Bash version of steps 1 and 2:

```bash
for p in / /demo /demo/report /privacy /app/board; do curl -s -o /dev/null -w "$p %{http_code}\n" "$BOL_URL$p"; done
curl -s -w "\n%{http_code} in %{time_total}s\n" "$BOL_URL/api/health"
```

Pass means: every page `200`, `/api/health` `200 {"ok":true}`, Playwright 3 passed. A `/api/health` of `503` or `504` right after a resume is normal for a few seconds.
The full live checks (isolation, card making, voice, reports, sharing) are in `scripts/verify-*.ts`; their exact commands and the last results are in [EVIDENCE.md](EVIDENCE.md).

## 4. Keeping it awake

The `bol-uptime-preview` stack calls `/demo` every 15 minutes and `/api/health` once a day, so the 7-day idle pause should not trigger. To confirm it is running (read-only):

```powershell
aws scheduler list-schedules --query "Schedules[?contains(Name,'uptime')].[Name,State,ScheduleExpression]" --output table
aws cloudwatch describe-alarms --alarm-names bol-uptime-preview-down --query "MetricAlarms[0].StateValue" --output text
```

Never point the 15-minute check at an `/api` route: that would keep the backend awake around the clock and use up the 100 BCU-hours ([PRODUCTION.md](PRODUCTION.md) section 7).
The uptime stack (still named ol-uptime-preview) was moved to check https://bol.amplify.app on 24 Dec 2026.
