# Cost

## Amplify Gen 3 Basic plan

AWS's current [Amplify pricing page](https://aws.amazon.com/amplify/pricing/) lists Basic at **$0/month**. It includes up to 25 apps, 2 environments per app, 2 backends, 10 backend branches total, 5 vCPU-hours and 400 GB-hours for hosting compute, 100 BCU-hours and 1 GB of database storage per backend, 100 GB data transfer and 1 million requests. When a Basic allowance is reached, the affected resource pauses until the next billing cycle; overages are not charged on Basic.

The backend uses 0.5 BCU while awake, scales with load, and goes to sleep after five minutes without traffic. Sleeping uses 0 BCU; the next request wakes it. The CLI's app details do not show which plan the AWS account is on, so verify Basic in the Amplify plan console before any production action.

## Other AWS services

The Basic plan covers Amplify only. Bol's S3 bucket, Rekognition, Bedrock Nova Lite and Polly are separate AWS services billed at their own rates. The bridge Lambda and EventBridge schedule in `infra/bridge.yaml` are also outside the Amplify plan. They are deployed for preview as the `bol-bridge-preview` stack. One 128 MB invocation of 1–4 s a week is about $0.0001 a month, Scheduler's first 14 million invocations a month are free, and the logs are a few KB, so the bridge rounds to $0.00 a month. The bridge also forwards Alexa directives; they start once the Smart Home skill exists ([ALEXA.md](ALEXA.md)) and cost the same fraction of a cent per press.

| Service                    | Price                                                        | Bol uses it for                                 |
| -------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| S3                         | $0.023/GB-month, PUT $0.005 per 1,000, GET $0.0004 per 1,000 | card photos, recordings, scene photos           |
| Rekognition `DetectLabels` | $0.001 per image                                             | finding objects in a scene photo                |
| Bedrock Amazon Nova Lite   | $0.06 per million input tokens, $0.24 per million output     | naming the cards, writing the weekly coach note |
| Polly (neural)             | $16 per million characters                                   | computer voice for cards with no recording      |

## What one action costs

| Action                                   | Calls behind it                                                                                        | Cost                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------- |
| **Snap a scene** (4–6 cards)             | 1 Rekognition image ($0.0010), Nova about 2,200 in / 550 out tokens ($0.00026), a few S3 PUTs          | **about $0.0015**            |
| **Self-check** (when a card is doubtful) | 1 more Nova call with small crops, about 1,000 in / 30 out tokens; counts as a scan in the daily limit | **about $0.0001**            |
| **Polly voice for one card**             | about 10 characters ($0.00016); made once per card, then saved to S3 and on the phone                  | **$0.00016**                 |
| **Weekly report**                        | Nova about 1,000 in / 100 out tokens                                                                   | **about $0.0001**            |
| **A day of taps**                        | taps queue on the phone and merge into one `usage_days` row every 60 s while online                    | inside the Amplify allowance |
| **Opening the demo**                     | about 1 MB of static files; no backend or AI call at all                                               | inside the Amplify allowance |

Nova token counts come from ten real scans (1,725–3,178 input and 167–555 output tokens).

## Daily limits

Every AI call is limited per parent per day in the server-only `ai_quota` table: 30 scene scans, 300 Polly voices and 3 on-demand reports. A failed call is refunded. The worst case for one parent who hits every limit every day is about $1.35 a month for scans and $1.44 for Polly voices, plus a few cents for reports. Without the limits one script could run up an unbounded bill.

To keep a copy from surprising you, set an AWS Budget alert at $5.
