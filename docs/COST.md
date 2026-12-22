# Cost

Monthly estimates for running your own copy of Bol in **us-east-1**. Prices are on-demand list prices from the AWS Price List API (December 2026), before any free tier or credits. Usage figures are measured on this project wherever possible.

**Short version:** about **$1 a month** for the demo alone, about **$2** with 10 families and about **$9** with 100. No Bol resource bills by the hour, so idle costs nothing. The daily quotas cap the worst case at about **$2.80 per family per month**.

## Prices used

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

## Free tier

AWS accounts created on or after 15 July 2025 get up to $200 in credits (a 6-month free plan); older accounts keep the 12-month free offers (Polly, Rekognition and AppSync each have one). The always-free allowances above apply to both. With either, a hackathon-sized copy of Bol costs nothing.

To keep a copy from surprising you, set an AWS Budget alert at $5.
