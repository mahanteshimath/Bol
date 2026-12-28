# Bol

[![CI](https://github.com/mahanteshimath/Bol/actions/workflows/ci.yml/badge.svg)](https://github.com/mahanteshimath/Bol/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**A talking board built from their own world.** A parent photographs the breakfast table and Bol turns it into picture cards in the family's language. Every card speaks in the parent's own voice. It works offline, and the cards never move.

Bol is a communication tool for families. It is not therapy and does not diagnose anything.

Read the story behind it on AWS Builder Center: [Bol: a talking board built from their own world](https://builder.aws.com/project/3NpCaU0BkBWOrAAc4w9Hexb6gpg/bol-a-talking-board-built-from-their-own-world).

[![Watch the Bol demo on YouTube](https://img.youtube.com/vi/Z1exoJ1osH4/hqdefault.jpg)](https://youtu.be/Z1exoJ1osH4)

<p>
  <img src="brag-output/BOL.gif" width="250" alt="Screen recording of Bol on a phone: sign in, photograph a computer mouse, accept the suggested Hindi card माउस (mouse), then tap it on the board to speak">
  <img src="docs/proof/demo-board.png" width="250" alt="A Hindi board: the sentence strip reads 'मुझे चाहिए पानी केला' above a grid of picture cards">
  <img src="docs/proof/demo-snap.jpg" width="250" alt="Snap a scene: a breakfast-table photo with numbered boxes around the pancake, a jug, a cup and a fork, and the first suggested card, पैनकेक (pancake)">
  <img src="docs/proof/demo-report.png" width="250" alt="A weekly report: taps, new words and two-word sentences against last week, with bar charts">
</p>

|                                     |                                                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Live app (Amplify Gen 3 production) | https://bol.amplify.app                                                                                                          |
| Live demo (no account)              | https://bol.amplify.app/demo                                                                                                     |
| Demo video (2:59)                   | [Youtube_Video](https://youtu.be/Z1exoJ1osH4) (with voiceover)                                                                   |
| Phone screen recording (GIF)        | [brag-output/BOL.gif](brag-output/BOL.gif) (97 s, no audio)                                                                      |
| Article                             | [AWS Builder Center](https://builder.aws.com/project/3NpCaU0BkBWOrAAc4w9Hexb6gpg/bol-a-talking-board-built-from-their-own-world) |
| How it was built                    | [docs/AGENT_TOOLKIT.md](docs/AGENT_TOOLKIT.md), step by step with the AWS Agent Toolkit                                          |
| Architecture, cost                  | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/COST.md](docs/COST.md)                                                       |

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

- **Snap a scene.** One photo of the breakfast table can become several cards at once, up to 10. Amazon Rekognition and Amazon Nova 2 Lite both look for things in the photo, and Amazon Nova Lite names each one in the home language and in English. On the 12 benchmark photos, run locally on 28 Dec 2026, this gave about 5.5 suggestions a photo; Rekognition alone gave about 2. Priya ticks the cards she wants, fixes a word if needed, and the cards are on the board. Words can be changed later too.
- **Amma's voice.** Each card plays a recording of up to 3 seconds that Priya makes by pressing and holding the record button. Bol doesn't clone voices. Until a card has a recording, a computer voice (Amazon Polly) fills in.
- **Sentence strip.** Tapped cards line up in a strip of up to 6 words. **Speak** says the whole sentence, with buttons to undo the last word or clear the strip.
- **Core words ready from day one.** Every new board starts with core words (_I want_, _more_, _stop_, _help_, _all done_, _yes_, _no_, _go_) in the home language. Cards are colour-coded by kind: people, actions, things, describing, social and places.
- **Edit the board by hand.** In parent mode, add a single card from any photo, record or re-record a voice for any card, hide cards without deleting them, and choose a 2×2, 3×4, 4×5 or 5×6 grid.
- **Caregiver lock.** The child's board fills the screen. Leaving it needs a 3-second press, so a stray tap can't close or change it.
- **Cards never move.** Arjun learns where "water" is with his hand, not by reading. Bol never reorders, sorts or reflows the board, and resizing the grid refuses to push a card off. Instead, the cards Arjun usually wants at this hour of the day **glow**.
- **A weekly report you can measure.** Taps (against last week), different words, new words, sentences and the longest one, top words and time of day, plus a short plain-language note. Priya can print it, save it as a PDF, or share the board and its report read-only with a therapist for 90 days.
- **For anyone who can't tap well.** Per board, in Settings → Access: one-switch scanning (any key, a Bluetooth switch or a tap anywhere picks the lit row, then the lit card), dwell select (rest a head mouse or eye-gaze pointer on a card), big high-contrast tiles, a fixed row of quick needs (pain, toilet, water, help…), and a red **HELP** button that sounds an alarm. It suits an elderly parent or someone after a stroke as well as a child.
- **One-click Alexa.** _Connect Alexa_ links the Bol Alexa skill so HELP rings a doorbell chime on every Echo in the house. Add a Voice Monkey token and the Echo also says each finished sentence aloud. Setup: [docs/ALEXA.md](docs/ALEXA.md). The **Bol Help** skill runs on production (https://bol.amplify.app) and is certified, so any caregiver can enable it from the Alexa Skills Store.
- **Works offline.** The board, photos and recordings live on the phone, and every tap speaks from memory. Taps sync when the phone is back online.
- **A one-minute first-login tour.** The first time someone signs in on a device, five short steps explain adding a person, snapping a scene, opening the board and reading the report. It can be skipped, and replayed from Settings → Quick tour.
- **Try it with no account.** [`/demo`](https://bol.amplify.app/demo) is a full Hindi board, a ready-made scene and a sample report. It makes no backend or AI calls.

### On a phone

Screenshots of the live app at https://bol.amplify.app on a phone-sized screen (Pixel 7), taken on 24 Dec 2026. Ages from 1 to 149 are accepted, so the board suits an older or bed-ridden person as well as a child.

| First-login tour                                                                        | Tour: snap a scene                                                            | Home                                                                                 | Add a person (age)                                                                  | Child's board                                                                                    | Weekly report                                                                          |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| ![The welcome step of the first-login tour](docs/screenshots/mobile-tour-1-welcome.png) | ![Tour step 3: snap a scene](docs/screenshots/mobile-tour-3-snap-a-scene.png) | ![Home with the 8 core words in Hindi and English](docs/screenshots/mobile-home.png) | ![Add-a-person form with an age of 120](docs/screenshots/mobile-add-person-age.png) | ![The child's board with the sentence strip and Speak button](docs/screenshots/mobile-board.png) | ![The weekly report page before any report exists](docs/screenshots/mobile-report.png) |

Card words can be in Kannada, Hindi, English, Tamil, Telugu or Marathi. Bol installs from the browser as an app (PWA), so there is no app store.

## What families said, and what changed

Four families tested Bol and asked for changes. All four are answered in the live app since 28 Dec 2026.

| Family    | What they asked for                               | What Bol does now                                                                                                                                  |
| --------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pune      | "2×2 beginner grid with extra-large tiles"        | A 2 × 2 board size in Settings, with extra-large picture tiles and words. The 8 core words keep their own rows.                                    |
| Bengaluru | "one-tap PDF or WhatsApp share for our therapist" | **Share report** sits beside **Print or save as PDF**. It opens the phone's share sheet, where WhatsApp appears, with a short summary of the week. |
| Chennai   | A child-lock                                      | It was already there: hold the lock for 3 seconds to leave child mode. A one-time hint now tells the caregiver.                                    |
| Hyderabad | A two-card phrase bar                             | It was already there: the sentence strip takes up to 6 cards. A one-time hint now shows how to use it.                                             |

Two of the four requests were already built, and the families hadn't found them. A board that already has picture cards outside the top-left four cells keeps its size, because Bol never moves a card.

## How it works

[![Bol architecture on AWS Amplify Gen 3: React PWA, Better Auth, PostgreSQL with Data API, Node.js 24 compute API, S3, Rekognition, Bedrock Nova Lite, Polly](docs/architecture/bol-architecture.drawio.png)](docs/architecture/bol-architecture.drawio.svg)

```mermaid
flowchart LR
  P[Parent or therapist] --> UI[React + Vite PWA]
  UI -->|auth and owner-scoped data| GEN3[AWS Amplify Gen 3<br/>Better Auth + PostgreSQL + Data API / RLS]
  UI -->|authenticated API calls| API[Node.js 24 compute<br/>Hono API at /api]
  UI <-->|offline board, media and queued taps| IDB[(IndexedDB)]
  API -->|S3 presigned URLs| S3[(Private media bucket)]
  API --> REK[Amazon Rekognition]
  API --> BED[Amazon Bedrock<br/>Nova Lite and Nova 2 Lite]
  API --> POL[Amazon Polly]
  API --> TR[Amazon Translate<br/>second reader for card words]
  T[Therapist] -->|verified email, active 90-day share| API
  BR[Bridge Lambda] --> API
  EV[EventBridge Scheduler<br/>Sunday 20:00 IST] --> BR
  AX[Alexa directives<br/>Bol Help skill] -.-> BR
```

Amplify Gen 3 provides the website, Better Auth, PostgreSQL and the Data API. Bol's Node.js 24 compute serves its API; it calls AWS AI services and signs private S3 media URLs after checking the caller. The external bridge (`infra/bridge.yaml`, deployed as the `bol-bridge-production` and `bol-bridge-preview` stacks) runs the Sunday report on an EventBridge Scheduler schedule and forwards the **Bol Help** Alexa Smart Home skill's directives to production's `/api/alexa/directive` ([docs/ALEXA.md](docs/ALEXA.md)). Card suggestions are checked against a household word list, and any word still in doubt is read back by Nova Lite and Amazon Translate; a word nobody can confirm is shown in English and marked "Check this word" for the parent.

| Service                               | Bol uses it for                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| AWS Amplify Gen 3                     | Hosting, Node.js compute, Better Auth, PostgreSQL and the Data API                      |
| PostgreSQL RLS                        | Owner-only tables, share metadata, and server-only quota/Alexa tables                   |
| Amazon S3                             | Private photos and recordings, accessed with short-lived presigned URLs                 |
| Rekognition, Bedrock Nova, Polly      | Scene cards (Nova Lite and Nova 2 Lite), coach notes, and fallback speech               |
| Amazon Translate                      | Second reader for doubted card words (production)                                       |
| EventBridge Scheduler + bridge Lambda | Sunday report schedule; Alexa Smart Home forwarding for the Bol Help skill (production) |

More detail, including the three main flows and the design decisions, is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Setup

The commands assume a checkout of this repo.

### Requirements

- Node.js 24 or later and npm.
- The latest AWS CLI v2, with credentials for the account and `us-east-1`.
- Docker or Finch only when using the local Amplify backend.

### Run it on your machine

The database and sign-in run locally in Docker. Photos, recordings and the AI calls use your AWS account, so you need one private S3 bucket (step 1 below) and Bedrock access to Amazon Nova Lite and Nova 2 Lite.

```powershell
npm ci
$env:AWS_PROFILE = "your-profile"
aws amplifygen3 local run            # terminal 1: Postgres, sign-in, Data API and the web app on http://localhost:5173
```

```powershell
# terminal 2: the Bol API. Copy .env.example to .env.local first and set MEDIA_BUCKET.
$env:AWS_PROFILE = "your-profile"
npm run api
```

Sign-up emails arrive at the local mail catcher, http://localhost:8025. `/demo` needs none of this.

### Deploy to preview

**1. Media bucket** (once). Private, with CORS for your site and for local development:

```powershell
$account = aws sts get-caller-identity --query Account --output text
$bucket = "bol-media-$account"
aws s3api create-bucket --bucket $bucket --region us-east-1
aws s3api put-public-access-block --bucket $bucket --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
'{"CORSRules":[{"AllowedOrigins":["http://localhost:5173","https://*.amplify.app"],"AllowedMethods":["GET","PUT"],"AllowedHeaders":["*"]}]}' | Set-Content cors.json
aws s3api put-bucket-cors --bucket $bucket --cors-configuration file://cors.json
```

**2. App and variables** (once). `MEDIA_BUCKET` is required; `BRIDGE_SECRET` (32+ random characters) only for the Sunday report and Alexa:

```powershell
aws amplifygen3 create --name bol --region us-east-1
aws amplifygen3 var set MEDIA_BUCKET $bucket -e preview --region us-east-1
# Secrets are read from standard input. In bash (no trailing newline):
#   printf %s "$BRIDGE_SECRET" | aws amplifygen3 var set BRIDGE_SECRET --secret -e preview
```

**3. Permissions** (once). The server code needs the S3, Rekognition, Bedrock and Polly actions in [infra/compute-role-policy.json](infra/compute-role-policy.json). Add `translate:TranslateText` (see the production policy) to use Amazon Translate as the second reader for doubted words; without it Nova checks them alone. Put your account ID and bucket name in a copy of it, attach it to a role for this environment, and select that role with `aws amplifygen3 env edit --role-arn <role> --role-permissions-mode full -e preview`.

**4. Deploy:**

```powershell
npm run build
aws amplifygen3 deploy --region us-east-1
```

`deploy` targets `preview` by default. It applies the SQL migrations and prints the URL. A `production` deploy needs its own bucket, secrets and role ([infra/compute-role-policy.production.json](infra/compute-role-policy.production.json)).

The SPA fallback and client route rewrites are already in `amplify.jsonc`, so no console rewrite rule is needed. Add a route there if a new client-side path needs direct navigation.

Never commit `.env.local` or `.secrets/`.

### Verify

```powershell
npm run lint
npm run typecheck
npm test
npm run build
$env:PW_BASE_URL = "https://bol.amplify.app"
npm run test:e2e -- --grep "demo works logged out"
```

The `scripts/verify-*.ts` checks create and delete temporary preview users and data. Some checks call Rekognition, Bedrock or Polly and can incur separate AWS charges. `verify-report.ts` also checks the Sunday run when `BRIDGE_SECRET` is set. The bridge in `infra/bridge.yaml` is deployed for preview as the `bol-bridge-preview` CloudFormation stack.

### Settings you might change

| What                                     | Where                                                            | Default                      |
| ---------------------------------------- | ---------------------------------------------------------------- | ---------------------------- |
| Naming and checking model                | `NOVA_MODEL_ID` in `functions/bol/src/makeCards/config.ts`       | `amazon.nova-lite-v1:0`      |
| Second object detector (empty = off)     | `DETECT_MODEL_ID` variable                                       | `us.amazon.nova-2-lite-v1:0` |
| Photos per parent per day                | `MAX_PER_DAY` in `functions/bol/src/makeCards/config.ts`         | 30                           |
| Word checks per parent per day           | `MAX_CHECKS_PER_DAY` in `functions/bol/src/makeCards/config.ts`  | 120                          |
| Computer-voice words per parent per day  | `MAX_PER_DAY` in `functions/bol/src/speakFallback/handler.ts`    | 300                          |
| "Generate report now" per parent per day | `MAX_NOW_PER_DAY` in `functions/bol/src/weeklyReport/handler.ts` | 3                            |
| Therapist share length                   | `functions/bol/src/sharedAccess/access.ts`                       | 90 days                      |
| Prompts                                  | `docs/ai-prompts/`                                               |                              |

## Quality

- `npm run lint`, `npm run typecheck`, `npm test` (203 unit tests) and `npm run build` run in [CI](.github/workflows/ci.yml) on every push. The Playwright tests pass against production (https://bol.amplify.app) on a phone viewport, 24 Dec 2026: the demo works signed out, switch scanning picks a quick need in two presses, the demo switches through all six languages, and any request that leaves the site fails the test.
- `BoardGrid.test.tsx` and `grid.test.ts` fail if a card ever moves: on tap, on glow, on resize or when a card is added.
- Lighthouse 13.9.1 (mobile), three runs per page on production, 24 Dec 2026:

  | Page    | Performance | Accessibility | Best practices | SEO |
  | ------- | ----------- | ------------- | -------------- | --- |
  | `/`     | 91, 92, 91  | 100           | 100            | 100 |
  | `/demo` | 84, 79, 78  | 100           | 100            | 100 |

  Layout shift is 0 on both pages; LCP is 1.7 s on `/` and 2.3–2.5 s on `/demo`. Performance moves a few points between runs with network timing; the ranges are from three runs each.

- Live checks against production, 24 Dec 2026, all 77 passed: `verify-isolation` 19/19, `verify-makecards` 12/12, `verify-speak` 8/8, `verify-report` 19/19 (including the Sunday bridge run) and `verify-share` 19/19. Each script creates and deletes its own test users.

- Card-word accuracy on production, 24 Dec 2026, measured before Nova 2 Lite joined the object detection (`scripts/bench-cards.ts`, 12 CC0 multi-object scenes, 1 of them an Indian home): 95.7% of the home-language words shown were correct (45/47), and 97.2% (35/36) on held-out words. A native Hindi and Kannada speaker marked all 42 words she reviewed correct (Hindi 23/23, Kannada 19/19). The word check catches 5 of 7 wrong meanings on the photos; the other two are objects the vision step named wrong. Median 7.1 s from upload to suggestions. The full run cost $0.04. See [docs/BENCHMARK.md](docs/BENCHMARK.md).

- Cards and board buttons are at least 48 px, and every card has a screen-reader label in both languages. axe (WCAG 2.1 AA) finds no issues on the signed-in pages.

## Cost

Amplify Gen 3's Basic plan is $0/month within its allowances. S3, Rekognition, Bedrock, Polly and the bridge Lambda/EventBridge schedule are separate AWS services and may incur charges (the bridge rounds to $0.00 a month). See [docs/COST.md](docs/COST.md).

## Privacy

The Gen 3 [privacy page](https://bol.amplify.app/privacy) says this in plain words for parents:

- Every row is owner-only. Photos and recordings sit under the parent's own S3 prefix, with no public links. Only a therapist the parent shares with can see that one board and its latest report, read-only, for 90 days.
- The AI services see only what they need: a scene photo (Rekognition, Amazon Nova), a single word (Polly, and Translate when Bol doubts it), and the week's tap counts, top words, first name and age (Nova Lite). Voice Monkey receives sentences only if the parent adds a token. The demo calls none of them.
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

Bol was built step by step in VS Code and Kiro IDE with the **AWS Agent Toolkit `aws-amplify` skill**. [docs/AGENT_TOOLKIT.md](docs/AGENT_TOOLKIT.md) records which skill references were used, what changed, where the build departed from the plan and why, and how it was verified.

## Contributing and licence

See [CONTRIBUTING.md](CONTRIBUTING.md). The child-safety rules there (cards never move, quotas on every AI call, owner-only data) are not optional.

[MIT](LICENSE)
