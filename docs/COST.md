# Cost

## Amplify Gen 3 Basic plan

AWS's current [Amplify pricing page](https://aws.amazon.com/amplify/pricing/) lists Basic at **$0/month**. It includes up to 25 apps, 2 environments per app, 2 backends, 10 backend branches total, 5 vCPU-hours and 400 GB-hours for hosting compute, 100 BCU-hours and 1 GB of database storage per backend, 100 GB data transfer and 1 million requests. When a Basic allowance is reached, the affected resource pauses until the next billing cycle; overages are not charged on Basic.

The backend uses 0.5 BCU while awake, scales with load, and goes to sleep after five minutes without traffic. Sleeping uses 0 BCU; the next request wakes it. The CLI's app details do not show which plan the AWS account is on, so verify Basic in the Amplify plan console before any production action.

## Other AWS services

The Basic plan covers Amplify only. Bol's S3 bucket, Rekognition, Bedrock (Nova Lite and Nova 2 Lite), Translate and Polly are separate AWS services billed at their own rates. The bridge Lambda and EventBridge schedule in `infra/bridge.yaml` are also outside the Amplify plan. They are deployed for preview as the `bol-bridge-preview` stack. One 128 MB invocation of 1–4 s a week is about $0.0001 a month, Scheduler's first 14 million invocations a month are free, and the logs are a few KB, so the bridge rounds to $0.00 a month. The bridge also forwards Alexa directives; they start once the Smart Home skill exists ([ALEXA.md](ALEXA.md)) and cost the same fraction of a cent per press.

| Service                    | Price                                                                                                                            | Bol uses it for                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| S3                         | $0.023/GB-month, PUT $0.005 per 1,000, GET $0.0004 per 1,000                                                                     | card photos, recordings, scene photos           |
| Rekognition `DetectLabels` | $0.001 per image                                                                                                                 | finding objects in a scene photo                |
| Bedrock Amazon Nova Lite   | $0.06 per million input tokens, $0.24 per million output                                                                         | naming the cards, writing the weekly coach note |
| Bedrock Amazon Nova 2 Lite | $0.30 per million input tokens, $2.50 per million output (third-party price trackers, Dec 2026; confirm on the AWS pricing page) | finding objects in a scene photo                |
| Polly (neural)             | $16 per million characters                                                                                                       | computer voice for cards with no recording      |

## What one action costs

| Action                                    | Calls behind it                                                                                                                                                                | Cost                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| **Snap a scene** (5–6 cards)              | 1 Rekognition image ($0.0010), 1 Nova 2 Lite call about 430 in / 190 out tokens ($0.0006), Nova Lite naming about 2,900 in / 300 out ($0.00025), word checks and a few S3 PUTs | **about $0.002**             |
| **Word checks** (when a word is doubtful) | Nova Lite and Translate, counted on their own daily limit, never against photos                                                                                                | **about $0.0001**            |
| **Polly voice for one card**              | about 10 characters ($0.00016); made once per card, then saved to S3 and on the phone                                                                                          | **$0.00016**                 |
| **Weekly report**                         | Nova about 1,000 in / 100 out tokens                                                                                                                                           | **about $0.0001**            |
| **A day of taps**                         | taps queue on the phone and merge into one `usage_days` row every 60 s while online                                                                                            | inside the Amplify allowance |
| **Opening the demo**                      | about 1 MB of static files; no backend or AI call at all                                                                                                                       | inside the Amplify allowance |

Token counts are averages over 24 scans of the 12 benchmark photos, run locally on 28 Dec 2026.

## Daily limits

Every AI call is limited per parent per day in the server-only `ai_quota` table: 30 photo scans, 120 word checks, 300 Polly voices and 3 on-demand reports. A failed call is refunded. The worst case for one parent who hits every limit every day is about $1.80 a month for scans and $1.44 for Polly voices, plus a few cents for word checks and reports. Without the limits one script could run up an unbounded bill.

To keep a copy from surprising you, set an AWS Budget alert at $5.

## Actual Measured Spend (Dec 2026)

Pulled on 24 Dec 2026 (18:3x IST) with AWS profile `hackathon` (account 686112930486, us-east-1). Period 1 Dec to 24 Dec 2026 (`End=2026-12-25` is exclusive). Read-only commands, no estimates:

```
aws ce get-cost-and-usage --time-period "Start=2026-12-01,End=2026-12-25" --granularity MONTHLY --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE --filter '{"Not":{"Dimensions":{"Key":"RECORD_TYPE","Values":["Credit","Refund"]}}}'
aws amplifygen3 app get --app bol
```

The first run without the filter returned a net total of about $0.00 (-$0.000001), because the account's credits cancel every charge. The filter above shows the gross charges before credits; the credit lines are the same amounts, negative. **No money was billed for any line below.**

| Service (Cost Explorer name)                                           | Gross, 1 to 24 Dec (USD)  | Bol's part                                                                                                                                                        |
| ---------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AWS Amplify                                                            | $1.28                     | Bol (build minutes; hosting and backend were inside the Basic allowance)                                                                                          |
| Amazon Rekognition                                                     | $0.19                     | Bol (scene scans and the verify and benchmark scripts)                                                                                                            |
| Amazon Simple Storage Service                                          | $0.07                     | Bol (private media bucket)                                                                                                                                        |
| Amazon Polly                                                           | $0.01                     | Bol (card voices)                                                                                                                                                 |
| AWS Lambda                                                             | $0.02                     | Bol bridge and uptime check, shared with other apps in the account                                                                                                |
| Amazon Bedrock + Bedrock Service                                       | $228.89 ($4.76 + $224.13) | Almost none is Bol. By usage type: Kimi K3.1 / K3 about $225.7, Nova Pro about $2.26, **Nova Lite (the model Bol uses) $0.04** ($0.03 input, $0.01 output tokens) |
| Amazon Route 53, Secrets Manager, ECR, Location Service, Cost Explorer | $0.99                     | Other projects in the account (not Bol)                                                                                                                           |
| **All services, gross**                                                | **$231.45**               | Bol's own services (first five rows): **about $1.57**                                                                                                             |
| Credits and refunds                                                    | -$231.45                  |                                                                                                                                                                   |
| **Net billed**                                                         | **$0.00**                 |                                                                                                                                                                   |
| Notes on what this does and does not show:                             |

- Cost Explorer reports the whole account. Rows marked "Bol" are the services Bol uses; Lambda, S3 and Rekognition also carry other projects' usage, so Bol's real share is at or below the numbers shown. "About $1.57" is the sum of Amplify, Rekognition, S3, Polly and Lambda.
- Nova Lite at $0.04 is the one line that is Bol's AI model, measured from usage types, not estimated.
- The Cost Explorer API itself shows $0.10 of this account's charges (`AWS Cost Explorer`, API calls), so each re-run of these commands adds a fraction of a cent.
- Amplify usage from `aws amplifygen3 app get --app bol`: backend status READY, **2.41 BCU-hours used this month** (allowance 100), last used 24 Dec 02:55 IST. The CLI has no usage or storage command for hosting vCPU-hours, data transfer or request counts; check the Amplify console (Billing, Usage) for those.
- Compared with the per-family numbers above: the measured Bol-only spend is about $1.57 for a month of building, testing and verifying, which is below the $5 Bol budget (`bol-5usd`) and one family's worst-case daily-limit cost above is about $3.30 a month ($1.80 scans + $1.44 voices + a few cents of word checks and reports).

## Card word check, 24 Dec 2026 (measured)

A word the household lexicon lists costs nothing to check. Words for other labels cost one Nova Lite read-back for the scene (about $0.00001). Only the words Nova doubts go to Amazon Translate, in one request. In the 12-photo production run Translate received **4 characters** in total, and the check cost **$0.000006 a scene** (from the function's log). Worst case, a scene where every label is outside the lexicon (the held-out word set) cost about $0.00021 a scene, almost all of it Translate. Translate is priced here at $15 per million characters, which is the list price as I recall it: confirm it on the AWS pricing page before relying on it. Each Translate request also takes one scan from the parent's daily `ai_quota`, so a parent cannot go past the cap.
