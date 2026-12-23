# Bol

[![CI](https://github.com/mahanteshimath/Bol/actions/workflows/ci.yml/badge.svg)](https://github.com/mahanteshimath/Bol/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**A talking board built from a child's own world.** A parent photographs the breakfast table and Bol turns it into picture cards in the family's language. Every card speaks in the parent's own voice. It works offline, and the cards never move.

Bol is a communication tool for families. It is not therapy and does not diagnose anything.

[![Watch the Bol demo on YouTube](https://img.youtube.com/vi/e6NxN6u9kC8/hqdefault.jpg)](https://youtu.be/e6NxN6u9kC8)

<p>
  <img src="docs/proof/demo-board.png" width="250" alt="A Hindi board: the sentence strip reads 'मुझे चाहिए पानी केला' above a grid of picture cards">
  <img src="docs/proof/demo-snap.jpg" width="250" alt="Snap a scene: a breakfast-table photo with numbered boxes around the pancake, a jug, a cup and a fork, and the first suggested card, पैनकेक (pancake)">
  <img src="docs/proof/demo-report.png" width="250" alt="A weekly report: taps, new words and two-word sentences against last week, with bar charts">
</p>

|                    |                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------- |
| Gen 3 preview      | https://preview-hyw5--bol.amplify.app                                                   |
| Gen 3 demo         | https://preview-hyw5--bol.amplify.app/demo                                              |
| Published Gen 2 app (unchanged) | https://main.d1p260uo23rdz7.amplifyapp.com                                  |
| Gen 2 demo (unchanged) | https://main.d1p260uo23rdz7.amplifyapp.com/demo                                      |
| Demo video         | https://youtu.be/e6NxN6u9kC8 (under 3 minutes, with voiceover)                          |
| How it was built   | [docs/AGENT_TOOLKIT.md](docs/AGENT_TOOLKIT.md), step by step with the AWS Agent Toolkit |
| Architecture, cost | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/COST.md](docs/COST.md)              |

## The problem

Priya lives in Bengaluru. Her son Arjun is 6, autistic and nonverbal. At home the family speaks Kannada, Hindi and English. Priya has a mid-range Android phone, and the internet drops out often.

Arjun's speech therapist suggests a picture board (AAC). Avaz and Jellow are good apps with large symbol vocabularies, but Arjun's steel tumbler, his grandmother and his own idli plate have to be added as photo cards one at a time: take a photo, crop it, type the word, record it, choose a spot, then do the next one. After a long day nobody gets past the third card, so the board never looks like Arjun's world.

## Personal expression

Bol (बोल) means "speak". The aim is that a person who can't talk says what **they** mean, in **their** words, about **their** world, not pick from a stock symbol set.

- **Their things.** Cards are photos of Arjun's own tumbler, his grandmother and his idli plate, not clip-art.
- **Their language.** Every card carries the home-language word (Kannada, Hindi, Tamil, Telugu, Marathi) beside English, and the family can fix any word the AI suggests.
- **A familiar voice.** Each card speaks in a recording by the parent, so "water" sounds the way it does at home.
- **Their own sentences.** Tap up to 6 cards ("मुझे चाहिए" + "पानी" + "और") and press Speak. Core words like _I want_, _more_, _stop_, _yes_, _no_, _all done_ and _go_ let a child ask, refuse and comment, not only name things.
- **Feelings and needs.** A fixed row of quick needs (pain, toilet, water, medicine, turn me, hot, cold, call someone) and a HELP button mean an elderly or paralysed person can say what is wrong right away.
- **Heard across the house.** HELP rings every Echo once the Bol Alexa skill is linked. With a Voice Monkey token added, the Echo also says each finished sentence, so the person is heard even when nobody is in the room.
- **Their board stays theirs.** Cards never move, the cards they usually want right now glow, and a caregiver lock (hold 3 seconds) stops the board being closed or changed by accident.
- **Their progress.** The weekly report counts new words and the longest sentence, so the family sees expression grow, not just taps.

## What Bol does

Where Avaz and Jellow add photo cards one at a time, Bol starts from the child's real things:

- **Snap a scene.** One photo of the breakfast table becomes several cards at once, usually 4 to 6 (at most 8). Amazon Rekognition finds the things in the photo, and Amazon Nova Lite names each one in the home language and in English. Priya ticks the cards she wants, fixes a word if needed, and the cards are on the board.
- **Amma's voice.** Each card plays a recording of up to 3 seconds that Priya makes by pressing and holding the record button. Bol doesn't clone voices. Until a card has a recording, a computer voice (Amazon Polly) fills in.
- **Sentence strip.** Tapped cards line up in a strip of up to 6 words. **Speak** says the whole sentence, with buttons to undo the last word or clear the strip.
- **Core words ready from day one.** Every new board starts with core words (_I want_, _more_, _stop_, _help_, _all done_, _yes_, _no_, _go_) in the home language. Cards are colour-coded by kind: people, actions, things, describing, social and places.
- **Edit the board by hand.** In parent mode, add a single card from any photo, record or re-record a voice for any card, hide cards without deleting them, and choose a 3×4, 4×5 or 5×6 grid.
- **Caregiver lock.** The child's board fills the screen. Leaving it needs a 3-second press, so a stray tap can't close or change it.
- **Cards never move.** Arjun learns where "water" is with his hand, not by reading. Bol never reorders, sorts or reflows the board, and resizing the grid refuses to push a card off. Instead, the cards Arjun usually wants at this hour of the day **glow**.
- **A weekly report you can measure.** Taps (against last week), different words, new words, sentences and the longest one, top words and time of day, plus a short plain-language note. Priya can print it, save it as a PDF, or share the board and its report read-only with a therapist for 90 days.
- **For anyone who can't tap well.** Per board, in Settings → Access: one-switch scanning (any key, a Bluetooth switch or a tap anywhere picks the lit row, then the lit card), dwell select (rest a head mouse or eye-gaze pointer on a card), big high-contrast tiles, a fixed row of quick needs (pain, toilet, water, help…), and a red **HELP** button that sounds an alarm. It suits an elderly parent or someone after a stroke as well as a child.
- **One-click Alexa.** _Connect Alexa_ links the Bol Alexa skill so HELP rings a doorbell chime on every Echo in the house. Add a Voice Monkey token and the Echo also says each finished sentence aloud. Setup: [docs/ALEXA.md](docs/ALEXA.md).
- **Works offline.** The board, photos and recordings live on the phone, and every tap speaks from memory. Taps sync when the phone is back online.
- **Try it with no account.** [`/demo`](https://main.d1p260uo23rdz7.amplifyapp.com/demo) is a full Hindi board, a ready-made scene and a sample report. It makes no backend or AI calls.

Card words can be in Kannada, Hindi, English, Tamil, Telugu or Marathi. Bol installs from the browser as an app (PWA), so there is no app store.

## How it works

```mermaid
flowchart LR
  P[Parent or therapist] --> UI[React + Vite PWA]
  UI -->|auth and owner-scoped data| GEN3[AWS Amplify Gen 3<br/>Better Auth + PostgreSQL + Data API / RLS]
  UI -->|authenticated API calls| API[Node.js 24 compute<br/>Hono API at /api]
  UI <-->|offline board, media and queued taps| IDB[(IndexedDB)]
  API -->|S3 presigned URLs| S3[(Private media bucket)]
  API --> REK[Amazon Rekognition]
  API --> BED[Amazon Bedrock<br/>Nova Lite]
  API --> POL[Amazon Polly]
  T[Therapist] -->|verified email, active 90-day share| API
  BR[Bridge Lambda<br/>not deployed yet] --> API
  EV[EventBridge schedule / Alexa directives] -.-> BR
```

Amplify Gen 3 provides the website, Better Auth, PostgreSQL and the Data API. Bol's Node.js 24 compute serves its API; it calls AWS AI services and signs private S3 media URLs after checking the caller. The external bridge is only for the scheduled report and Alexa Smart Home directives; those integrations are not active until the bridge is deployed and Alexa is configured. The original Gen 2 app remains live and unchanged.

| Service | Bol uses it for |
| --- | --- |
| AWS Amplify Gen 3 | Hosting, Node.js compute, Better Auth, PostgreSQL and the Data API |
| PostgreSQL RLS | Owner-only tables, share metadata, and server-only quota/Alexa tables |
| Amazon S3 | Private photos and recordings, accessed with short-lived presigned URLs |
| Rekognition, Bedrock Nova Lite, Polly | Scene cards, coach notes, and fallback speech |
| EventBridge + bridge Lambda (pending) | Sunday report schedule and Alexa Smart Home request forwarding |

More detail, including the three main flows and the design decisions, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Gen 3 preview setup

The migration is on branch `gen3`. The commands below assume a checkout of that branch. The published Gen 2 app and its AWS resources remain on `main` and are intentionally untouched.

### Requirements

- Node.js 24 or later and npm.
- The latest AWS CLI v2, with credentials for the account and `us-east-1`.
- Docker or Finch only when using the local Amplify backend.

### Deploy to preview

```powershell
npm ci
$env:AWS_PROFILE = "your-profile"
aws amplifygen3 app list --region us-east-1
npm run build
aws amplifygen3 deploy --region us-east-1
```

`deploy` targets `preview` by default. It applies the SQL migrations and prints the URL. Do not deploy to `production` or change the Gen 2 `main` branch as part of this migration.

The SPA fallback and client route rewrites are already in `amplify.jsonc`; unlike the old Gen 2 Hosting setup, no console rewrite rule is needed. Add a route there if a new client-side path needs direct navigation.

### Run locally

```powershell
aws amplifygen3 local run
```

This starts the local backend and the Vite dev server. For API-only development, `.env.example` documents the local environment values for `npm run dev` and `npm run api`; never commit `.env.local` or `.secrets/`.

### Verify

```powershell
npm run lint
npm run typecheck
npm test
npm run build
$env:PW_BASE_URL = "https://preview-hyw5--bol.amplify.app"
npm run test:e2e -- --grep "demo works logged out"
```

The `scripts/verify-*.ts` checks create and delete temporary preview users and data. Some checks call Rekognition, Bedrock or Polly and can incur separate AWS charges; run them only after approving those operations. The weekly schedule and Alexa Smart Home relay also need the bridge in `infra/bridge.yaml`, which has not been deployed.

## Legacy Gen 2 setup (historical)

The following instructions apply only to the original Gen 2 backend, not to the `gen3` branch.

The commands are for bash (Git Bash or WSL on Windows). In PowerShell, set a variable with `$env:AWS_PROFILE='you'` instead of `AWS_PROFILE=you`.

### What you need

- An AWS account and the [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) with a profile that can create IAM roles and CloudFormation stacks (for example `AdministratorAccess`). Check with `aws sts get-caller-identity --profile <you>`.
- **Node.js 22** (see `.nvmrc`) and npm 10. Node 26 breaks Lambda bundling on Windows.
- Region **us-east-1**. Nova Lite, the Kajal neural voice and Rekognition are all there. Set it with `aws configure set region us-east-1 --profile <you>`.
- For hosting: a GitHub account and a fork of this repo.

### 1. Clone and install

```bash
git clone https://github.com/<your-github-user>/Bol.git
cd Bol
npm ci
```

### 2. Check that Bedrock can call Nova Lite

```bash
aws bedrock get-foundation-model-availability --model-id amazon.nova-lite-v1:0 --region us-east-1 --profile <you>
```

You want `"authorizationStatus": "AUTHORIZED"` and `"status": "AVAILABLE"`. Since October 2025, Bedrock serverless models are enabled for every account by default. If yours says otherwise, open the Bedrock console → **Model access** and enable Amazon Nova Lite, or ask your administrator whether a service control policy blocks `bedrock:InvokeModel`.

### 3. Bootstrap CDK (once per account and Region)

```bash
npx aws-cdk@latest bootstrap aws://<ACCOUNT_ID>/us-east-1 --profile <you>
```

### 4. Start your own backend (sandbox)

```bash
npx ampx sandbox --profile <you>            # watches amplify/ and redeploys on save
# or
npx ampx sandbox --once --profile <you>     # deploys once and exits
```

The first deploy takes about 5 to 10 minutes. It creates a private copy of the whole backend (stack `amplify-bol-<your-user>-sandbox-…`) and writes `amplify_outputs.json`, which the app reads. That file is generated, so never commit it. A failed `--once` deploy can still exit with code 0, so read the output: it should end with the deployment completing, not an error.

### 5. Run the app

```bash
npm run dev
```

Open http://localhost:5173, sign up with a real email address (Cognito sends a code), add a child and try Snap a scene. `/demo` needs no backend at all.

### 6. Deploy to Amplify Hosting

Every push to `main` then builds the backend (`ampx pipeline-deploy`) and the site (`npm run build`), as set out in `amplify.yml`. The `main` branch gets its own backend, separate from your sandbox.

**In the console:** Amplify console → **Create new app** → GitHub → pick your fork and `main` → keep the detected build settings → under **Service role**, create a new role (it needs the `AmplifyBackendDeployFullAccess` policy) → **Save and deploy**. Then add the rewrite rule below.

**Or with the CLI** (needs the GitHub CLI, `gh auth login`):

```bash
export AWS_PROFILE=<you> AWS_REGION=us-east-1

APP_ID=$(aws amplify create-app --name bol --platform WEB \
  --repository https://github.com/<your-github-user>/Bol \
  --access-token "$(gh auth token)" --query app.appId --output text)

aws iam create-role --role-name AmplifyBolBackendRole --assume-role-policy-document \
  '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"amplify.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
aws iam attach-role-policy --role-name AmplifyBolBackendRole \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmplifyBackendDeployFullAccess
ROLE_ARN=$(aws iam get-role --role-name AmplifyBolBackendRole --query Role.Arn --output text)
aws amplify update-app --app-id "$APP_ID" --iam-service-role-arn "$ROLE_ARN"

aws amplify create-branch --app-id "$APP_ID" --branch-name main --enable-auto-build
aws amplify start-job --app-id "$APP_ID" --branch-name main --job-type RELEASE
```

**Rewrite rule (required).** Bol is a single-page app, so `/demo` and `/app/board` must serve `index.html`. Without this rule, those links return 404 when opened directly or reloaded. In the console: **Hosting → Rewrites and redirects → Manage redirects → Add rewrite**, with target address `/index.html`, type **200 (Rewrite)** and this source address:

```text
</^[^.]+$|\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|mp3|webmanifest|xml)$)([^.]+$)/>
```

Or with the CLI:

```bash
aws amplify update-app --app-id "$APP_ID" --custom-rules \
  '[{"source":"</^[^.]+$|\\.(?!(css|gif|ico|jpg|jpeg|js|png|txt|svg|woff|woff2|ttf|map|json|webp|mp3|webmanifest|xml)$)([^.]+$)/>","target":"/index.html","status":"200"}]'
```

A build takes about 8 minutes. Follow it with `aws amplify list-jobs --app-id "$APP_ID" --branch-name main --max-items 1`. Your app is then at `https://main.<APP_ID>.amplifyapp.com`.

### Settings you might change

| What                                     | Where                                                            | Default                                    |
| ---------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------ |
| Bedrock model                            | `NOVA_MODEL_ID` in `amplify/functions/makeCards/config.ts`       | `amazon.nova-lite-v1:0`                    |
| Scans per parent per day                 | `MAX_PER_DAY` in `amplify/functions/makeCards/config.ts`         | 30                                         |
| Computer-voice words per parent per day  | `MAX_PER_DAY` in `amplify/functions/speakFallback/handler.ts`    | 300                                        |
| "Generate report now" per parent per day | `MAX_NOW_PER_DAY` in `amplify/functions/weeklyReport/handler.ts` | 3                                          |
| Weekly report time                       | `schedule` in `amplify/functions/weeklyReport/resource.ts`       | `30 14 ? * 1 *` (Sunday 20:00 IST, in UTC) |
| Therapist share length                   | `SHARE_DAYS` in `amplify/functions/sharedAccess/access.ts`       | 90 days                                    |
| Prompts                                  | `docs/ai-prompts/`                                               |                                            |

There are no API keys or secrets. The Lambdas use their IAM roles, and the browser uses Cognito. `.env.example` lists the optional variables the scripts and tests read.

### Check your deployment

Each script creates throwaway Cognito users, checks the deployed backend that `amplify_outputs.json` points to, and deletes the users afterwards.

```bash
AWS_PROFILE=<you> npx tsx scripts/verify-isolation.ts   # parent B can't read, change or delete parent A's rows or files
AWS_PROFILE=<you> npx tsx scripts/verify-makecards.ts path/to/scene.jpg
AWS_PROFILE=<you> npx tsx scripts/verify-speak.ts
AWS_PROFILE=<you> npx tsx scripts/verify-report.ts
AWS_PROFILE=<you> npx tsx scripts/verify-share.ts
```

To check the live site end to end (the demo, with no calls outside its own origin):

```bash
PW_BASE_URL=https://main.<APP_ID>.amplifyapp.com npx playwright test
```

### Tear it down

```bash
npx ampx sandbox delete --profile <you>                     # your sandbox
aws amplify delete-app --app-id "$APP_ID"                    # Hosting
```

If anything named `amplify-<APP_ID>-main-branch-…` is still listed in CloudFormation, DynamoDB or S3 afterwards, delete it there too. Delete the `AmplifyBolBackendRole` IAM role if you created it.

## Quality

- `npm run lint`, `npm run typecheck`, `npm test` (71 unit tests) and `npm run build` run in [CI](.github/workflows/ci.yml) on every push. The demo browser test passes on a 412 × 915 viewport against the Gen 3 preview and fails on any request that leaves the site.
- `BoardGrid.test.tsx` and `grid.test.ts` fail if a card ever moves: on tap, on glow, on resize or when a card is added.
- Lighthouse (mobile) on the published Gen 2 URL (Gen 3 preview has not been measured):

  | Page    | Performance | Accessibility | Best practices | SEO |
  | ------- | ----------- | ------------- | -------------- | --- |
  | `/`     | 93–95       | 100           | 100            | 100 |
  | `/demo` | 87–93       | 100           | 100            | 100 |

  Layout shift is 0 on both pages. Performance moves a few points between runs with network timing; the ranges are from three runs each.

- Tap targets are at least 48 px, and every card has a screen-reader label in both languages. axe (WCAG 2.1 AA) finds no issues on the signed-in pages.

## Cost

Amplify Gen 3's Basic plan is $0/month within its allowances. S3, Rekognition, Bedrock, Polly, and the optional bridge Lambda/EventBridge schedule are separate AWS services and may incur charges. The old $2/$9 family estimates were for Gen 2 and should not be used for Gen 3. See [docs/COST.md](docs/COST.md).

## Privacy

The Gen 3 preview's [privacy page](https://preview-hyw5--bol.amplify.app/privacy) says this in plain words for parents:

- Every row is owner-only. Photos and recordings sit under the parent's own S3 prefix, with no public links. Only a therapist the parent shares with can see that one board and its latest report, read-only, for 90 days.
- The AI services see only what they need: a scene photo (Rekognition, Nova Lite), a single word (Polly), and the week's tap counts, top words, first name and age (Nova Lite). The demo calls none of them.
- **Settings → Delete everything** removes every row, file and the copy on the phone, and then the sign-in itself.
- Bedrock doesn't keep prompts or use them for training. Rekognition and Polly may keep content to improve AWS services unless the account opts out. To opt out, attach an [AI services opt-out policy](https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_ai-opt-out.html) from your AWS Organizations management account (an account on its own can create an organization of one):

  ```bash
  ROOT=$(aws organizations list-roots --query 'Roots[0].Id' --output text)
  aws organizations enable-policy-type --root-id "$ROOT" --policy-type AISERVICES_OPT_OUT_POLICY
  POLICY=$(aws organizations create-policy --name ai-services-opt-out --type AISERVICES_OPT_OUT_POLICY \
    --description "Opt out of AI service content use" \
    --content '{"services":{"default":{"opt_out_policy":{"@@assign":"optOut"}}}}' \
    --query Policy.PolicySummary.Id --output text)
  aws organizations attach-policy --policy-id "$POLICY" --target-id "$ROOT"
  ```

## Built with the AWS Agent Toolkit

Bol was built step by step in VS Code with the **AWS Agent Toolkit `aws-amplify` skill**. [docs/AGENT_TOOLKIT.md](docs/AGENT_TOOLKIT.md) records, for every step, which skill references were used, what changed, where the build departed from the plan and why, and how it was verified.

## Contributing and licence

See [CONTRIBUTING.md](CONTRIBUTING.md). The child-safety rules there (cards never move, quotas on every AI call, owner-only data) are not optional.

[MIT](LICENSE)
