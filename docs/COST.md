# Cost

## Amplify Gen 3 Basic plan

AWS's current [Amplify pricing page](https://aws.amazon.com/amplify/pricing/) lists Basic at **$0/month**. It includes up to 25 apps, 2 environments per app, 2 backends, 10 backend branches total, 5 vCPU-hours and 400 GB-hours for hosting compute, 100 BCU-hours and 1 GB of database storage per backend, 100 GB data transfer and 1 million requests. When a Basic allowance is reached, the affected resource pauses until the next billing cycle; overages are not charged on Basic.

The backend uses 0.5 BCU while awake, scales with load, and goes to sleep after five minutes without traffic. Sleeping uses 0 BCU; the next request wakes it. The current CLI app details do not expose which plan the AWS account is on, so verify Basic in the Amplify plan console before any production action.

## Other AWS services

The Basic plan covers Amplify only. Bol's S3 bucket, Rekognition, Bedrock Nova Lite and Polly are separate AWS services and are billed at their own rates. The optional bridge Lambda and EventBridge schedule in `infra/bridge.yaml` are also outside the Amplify plan. The bridge has not been deployed, and its weekly schedule and Alexa forwarding are not active in the preview.

The old daily limits remain: 30 scene scans, 300 Polly voices and 3 on-demand reports per user per day. They limit usage but do not make those calls free. The earlier tests for make-cards, voice and reports call billable services and create then remove preview test data; run them only after approval.

The following action prices and family scenarios are **historical Gen 2 estimates**, not the cost of the Gen 3 hosting or backend plan.

## Gen 2 reference prices (historical)

| Service                    | Price                                                        | Bol uses it for                                 |
| -------------------------- | ------------------------------------------------------------ | ----------------------------------------------- |
| Amplify Hosting            | build $0.01/min, served $0.15/GB, stored $0.023/GB-month     | the website and every deploy                    |
| Cognito (Essentials tier)  | $0.015/MAU after the first 10,000 MAU (free below that)      | parent and therapist sign-in                    |
| AppSync                    | $4.00 per million queries and mutations                      | all data reads and writes                       |
| DynamoDB (on-demand)       | $0.625 per million writes, $0.125 per million reads          | children, boards, cards, usage, reports, quotas |
| S3                         | $0.023/GB-month, PUT $0.005 per 1,000, GET $0.0004 per 1,000 | card photos, recordings, scene photos           |
| Lambda                     | $0.20 per million requests, $0.0000166667 per GB-second      | makeCards, speakFallback, weeklyReport, sharing |
| Rekognition `DetectLabels` | $0.001 per image                                             | finding objects in a scene photo                |
| Bedrock Amazon Nova Lite   | $0.06 per million input tokens, $0.24 per million output     | naming the cards, writing the weekly coach note |
| Polly (neural)             | $16 per million characters                                   | computer voice for cards with no recording      |

## What one action costs

| Action                       | Calls behind it                                                                                                            | Cost         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------ |
| **Snap a scene** (4–6 cards) | 1 Rekognition image ($0.0010), Nova about 2,200 in / 550 out tokens ($0.00026), Lambda 1 GB × 6 s ($0.0001), a few S3 PUTs | **$0.0015**  |
| **Polly voice for one card** | about 10 characters ($0.00016); made once per card, then cached in S3 and on the phone                                     | **$0.00016** |
| **Weekly report**            | Nova about 1,000 in / 100 out tokens, short Lambda                                                                         | **$0.0001**  |
| **A day of taps**            | taps queue on the phone and merge into one `UsageDay` row every 60 s while online                                          | under $0.001 |
| **Opening the demo**         | about 1 MB of static files; no backend call at all                                                                         | $0.00015     |

Nova token counts come from the makeCards logs (1,725–3,178 input and 167–555 output tokens over ten real scans). Build time is 6–9 minutes per Amplify Hosting deploy (the last seven jobs).

## Scenarios

Assumptions for a family: 1 scene a day, 100 Polly voices a month (most cards get the parent's recording instead), 4 scheduled and 2 on-demand reports, about 10 board opens a day, 60 MB of new photos and audio a month. Hosting assumes 10 deploys a month and 1,000 demo visits.

| Monthly cost                         | Demo only | 10 families | 100 families |
| ------------------------------------ | --------- | ----------- | ------------ |
| Amplify Hosting                      | $1.05     | $1.10       | $1.25        |
| Cognito                              | $0        | $0          | $0           |
| AppSync + DynamoDB                   | $0        | $0.17       | $1.70        |
| S3                                   | $0        | $0.04       | $0.40        |
| Lambda                               | $0        | $0          | $0           |
| Rekognition                          | $0        | $0.30       | $3.00        |
| Bedrock Nova Lite                    | $0        | $0.08       | $0.80        |
| Polly                                | $0        | $0.16       | $1.60        |
| **Total**                            | **≈ $1**  | **≈ $2**    | **≈ $9**     |
| Worst case (every quota maxed daily) | $1        | ≈ $29       | ≈ $285       |

Notes:

- **Lambda** stays inside the always-free allowance (1 million requests and 400,000 GB-seconds a month): 100 families snapping daily use about 18,000 GB-seconds.
- **Cognito** Essentials is free for the first 10,000 monthly active users.
- **The worst case** is the quotas doing their job: 30 scenes ($1.35/month), 300 Polly voices ($1.44/month) and 3 reports a day per parent. Without them one script could run up an unbounded bill.
- **CloudWatch Logs** from the Lambdas are a few MB a month (cents).
- A personal `ampx sandbox` is a second full backend. It costs nothing while idle, but delete it when you are done (`npx ampx sandbox delete`).

## Gen 2 free-tier notes (historical)

AWS accounts created on or after 15 July 2025 get up to $200 in credits (a 6-month free plan); older accounts keep the 12-month free offers (Polly, Rekognition and AppSync each have one). The always-free allowances above apply to both. With either, a hackathon-sized copy of Bol costs nothing.

To keep a copy from surprising you, set an AWS Budget alert at $5.
