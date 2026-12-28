# Bol: a talking board built from their own world

## Overview

Bol (बोल) means "speak". It's a talking board for people who can't talk, built from their own world: a parent photographs the breakfast table, and Bol turns that one photo into picture cards in the family's language. Every card speaks in the parent's own voice. The person taps their own things, builds sentences of their own, and can say what's wrong right away with a HELP button. The board works offline, the cards never move, and a weekly report shows their expression growing.

## At a glance

- **Live app (Amplify Gen 3, production):** https://bol.amplify.app
- **Try it with no account:** https://bol.amplify.app/demo (a full Hindi board, a ready-made scene and a sample report)
- **Demo video (2:59):** [Watch the 2:59 demo on YouTube](https://youtu.be/Z1exoJ1osH4). It includes a real phone screen recording, sped up. The full 97-second recording, with no sound, is here: https://github.com/mahanteshimath/Bol/blob/main/brag-output/BOL.gif
- **Code (MIT):** https://github.com/mahanteshimath/Bol
- **Category:** Personal Expression
- **What it does:** one photo of the breakfast table becomes picture cards in the home language, each speaking in the parent's own voice. It works offline, in five Indian languages and English.
- **Built on:** AWS Amplify Gen 3 (hosting, Better Auth, PostgreSQL 17 with row-level security, the Data API and a Node.js 24 API), plus Amazon Rekognition, Amazon Bedrock (Nova 2 Lite and Nova Lite), Amazon Translate, Amazon Polly, Amazon S3 and an EventBridge schedule for the Sunday report.
- **Cost:** Amplify Basic plan $0 a month; about $0.002 per scene; daily limits cap the worst case at about $3.30 per family per month. Measured: about $1.57 for a month of building and testing (covered by credits, so $0.00 billed), and $0.04 for the full 12-scene benchmark on production.
- **Proof:** 203 unit tests, including tests that fail if a card ever moves. All 77 live checks passed on production on 24 Dec 2026 (isolation 19/19, card making 12/12, voice 8/8, reports 19/19, sharing 19/19). On the same day 95.7% of home-language words shown on the production photo set were correct (45/47) and 97.2% (35/36) on held-out words, and a native Hindi and Kannada speaker marked all 42 card words she reviewed correct. Lighthouse accessibility 100. The build is logged in docs/AGENT_TOOLKIT.md.

Bol is a communication tool for families. It is not therapy and it doesn't diagnose anything.

![Illustration: a mother sits on the floor recording a word on her phone while her son listens happily beside his steel tumbler](https://prod-assets.cosmic.aws.dev/a/3Nq9aoNRuu2FAPepPsYcUTLvgVm/bol-.webp?imgSize=1344x768)

*Every card speaks in Amma's own voice. (Illustration, not a screenshot.)*

## Why it matters

Arjun can't speak, but he has plenty to say.

He's 6, autistic and nonverbal, and he lives with Priya in Bengaluru. At home the family speaks Kannada, Hindi and English. Priya has a mid-range Android phone, and the internet drops out often. Arjun and Priya aren't one real family: they're the persona the demo is built around, and the problem they face is the one the research below describes.

Arjun's speech therapist suggests a picture board (AAC). Good AAC apps exist, with large symbol libraries. But a symbol of "a cup" isn't what Arjun means. He means his steel tumbler, his grandmother, his own idli plate. A board made of stock symbols speaks someone else's words. To make it his, Priya has to build photo cards one at a time: take a photo, crop it, type the word, record it, choose a spot, then do the next one. After a long day nobody gets past the third card, so the board never looks like Arjun's world, and he never quite has his own words.

This isn't just one family's problem. In one study of AAC cases reported by speech-language pathologists, only about 39% of systems were judged a long-term success and about 29% were abandoned ([Johnson et al., 2006](https://pubmed.ncbi.nlm.nih.gov/17114167/)). In a 2025 survey of 93 Indian speech-language pathologists, 46% named the cost of AAC as a frequent barrier and many cited gaps in training, and the authors note that most AAC tools are designed in English-speaking countries and rarely adapted to Indian languages ([Maingi et al., 2025](https://link.springer.com/article/10.1007/s10803-025-06990-x)). An expert group of the Indian Academy of Neurology estimates that about two million people in India live with aphasia ([Pauranik, 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6472241/)). Bol is built against those failure points: one household photo makes home-language cards in seconds, the cards never move so the hand learns where each one is, the board works offline, and it runs on AWS Amplify Gen 3's $0 Basic plan.

![Illustration: a boy at the breakfast table looks past dull stock icons on a tablet to his own steel tumbler and idli plate](https://prod-assets.cosmic.aws.dev/a/3Nq9Huv1D52OTuwnGd7IYUy2YVw/bol-.webp?imgSize=1344x768)

*Stock symbols aren't his things. (Illustration, not a screenshot.)*

## Personal expression

The aim of Bol is that a person who can't talk says what they mean, in their words, about their world, instead of picking from a stock symbol set.

![Illustration: a boy reaches toward a row of hanging picture cards while his grandmother smiles from her armchair](https://prod-assets.cosmic.aws.dev/a/3Nq9f8NnklzuFRNPpYdvixCZmLb/bol-.webp?imgSize=1344x768)

*His things, his words, his own sentence. (Illustration, not a screenshot.)*

- **Their things.** Cards are photos of Arjun's own tumbler, his grandmother and his idli plate, not clip-art.
- **Their language.** Every card carries the home-language word (Kannada, Hindi, Tamil, Telugu or Marathi) beside English, and the family can fix any word the AI suggests.
- **A familiar voice.** Each card speaks in a recording by the parent, so "water" sounds the way it does at home.
- **Their own sentences.** Tap up to 6 cards and press Speak. Core words like *I want*, *more*, *stop*, *yes*, *no*, *all done* and *go* let a child ask, refuse and comment, not only name things.
- **Feelings and needs.** A fixed row of quick needs (pain, toilet, water, medicine, turn me, hot, cold, call someone) and a HELP button mean an elderly or paralysed person can say what's wrong right away.
- **Heard across the house.** Once the Bol Alexa skill is linked, HELP rings every Echo in the house, and with a Voice Monkey token added the Echo also says each finished sentence, so the person is heard even when nobody is in the room. If no Echo is linked, HELP sounds an alarm on the screen instead.
- **Their board stays theirs.** Cards never move, the cards they usually want right now glow, and a caregiver lock (hold for 3 seconds) stops the board being closed or changed by accident.
- **Their progress.** The weekly report counts new words and the longest sentence, so the family sees expression grow, not just taps.

## What Bol does

Where other AAC apps add photo cards one at a time, Bol starts from the person's real things:

![Illustration: a parent photographs the breakfast table, a jug, an idli plate and a banana, and picture cards of the food float up from the phone](https://prod-assets.cosmic.aws.dev/a/3Nq9Tw0Boa7tn0JYWoANMqOsCXf/bol-.webp?imgSize=1344x768)

*One photo of the breakfast table becomes picture cards. (Illustration, not a screenshot.)*

- **Snap a scene.** One photo of the breakfast table can become several cards at once, up to 10. Amazon Rekognition and Amazon Nova 2 Lite both look for things in the photo, and Amazon Nova Lite names each one in the home language and in English. On the 12 benchmark photos, in a local run on 28 Dec 2026, this gave about 5.5 suggestions a photo; Rekognition alone gave about 2. Suggestions arrive in seconds. The parent ticks the cards she wants, fixes a word if needed, and the cards are on the board.
- **Amma's voice.** Each card plays a recording of up to 3 seconds that the parent makes by pressing and holding the record button. Bol doesn't clone voices. Until a card has a recording, a computer voice (Amazon Polly) fills in.
- **Sentence strip.** Tapped cards line up in a strip of up to 6 words. Speak says the whole sentence, with buttons to undo the last word or clear the strip.
- **Core words from day one.** Every new board starts with core words (*I want*, *more*, *stop*, *help*, *all done*, *yes*, *no*, *go*) in the home language. Cards are colour-coded by kind: people, actions, things, describing, social and places.
- **Edit the board by hand.** In parent mode, add a single card from any photo, change the words on a saved card, record or re-record a voice for any card, hide cards without deleting them, and choose a 2×2, 3×4, 4×5 or 5×6 grid.
- **Caregiver lock.** The board fills the screen, and leaving it needs a 3-second press, so a stray tap can't close or change it.
- **Cards never move.** A child learns where "water" is with their hand, not by reading. Bol never reorders, sorts or reflows the board, and resizing the grid refuses to push a card off. Instead, the cards usually wanted at this hour of the day glow. Tests fail the build if a card ever moves, and the database refuses to move a placed card.
- **A weekly report you can measure.** Taps against last week, different words, new words, sentences and the longest one, top words and time of day, plus a short plain-language note. The parent can print it, save it as a PDF, or share the board and its report read-only with a therapist for 90 days.
- **For anyone who can't tap well.** Per board, in Settings → Access: one-switch scanning (any key, a Bluetooth switch or a tap anywhere picks the lit row, then the lit card), dwell select for a head mouse or eye-gaze pointer, big high-contrast tiles, the quick-needs row, and a red HELP button that sounds an alarm. It suits an elderly parent or someone after a stroke as well as a child.
- **One-click Alexa.** Connect Alexa links the certified Bol Alexa skill, so HELP rings a doorbell chime on every Echo in the house, and a Voice Monkey token makes the Echo say each finished sentence aloud.
- **Works offline.** The board, photos and recordings live on the phone, and every tap speaks from memory. Taps sync when the phone is back online.
- **Try it with no account.** `/demo` is a full Hindi board, a ready-made scene and a sample report, and it makes no backend or AI calls.

Card words can be in Kannada, Hindi, English, Tamil, Telugu or Marathi. Bol installs from the browser as an app (PWA), so there's no app store.

![Side by side. Left: a generic stock-symbol board of emoji with English-only labels. Right: a real screenshot of the Bol demo board in Hindi with English underneath, after one breakfast photo added photo cards for pancake, jug, hot chocolate and fork.](https://prod-assets.cosmic.aws.dev/a/3NssVrpVL1QBCBMH7KSht1WcHac/bol-.webp?imgSize=1600x900)

*Left: a stock-symbol board (Twemoji, CC-BY 4.0). Right: a real Bol screenshot, /demo, 23 Dec 2026; the bottom row came from one breakfast photo (CC0, Wikimedia Commons).*

![Illustration: an elderly man in an armchair presses a red HELP button on his tablet, and a smart speaker on the kitchen counter lights up](https://prod-assets.cosmic.aws.dev/a/3Nq9jXVWO6GowEC5FTenPHcDv1k/bol-.webp?imgSize=1344x768)

*HELP is heard across the house. (Illustration, not a screenshot.)*

## What families said, and what changed

Four families tested Bol and asked for changes. All four are answered in the live app since 28 Dec 2026.

| Family | What they asked for | What Bol does now |
| --- | --- | --- |
| Pune | "2×2 beginner grid with extra-large tiles" | A 2 × 2 board size in Settings, with extra-large picture tiles and words. The 8 core words keep their own rows. |
| Bengaluru | "one-tap PDF or WhatsApp share for our therapist" | **Share report** sits beside **Print or save as PDF**. It opens the phone's share sheet, where WhatsApp appears, with a short text summary of the week. |
| Chennai | A child-lock | It was already there: hold the lock for 3 seconds to leave child mode. A one-time hint now tells the caregiver. |
| Hyderabad | A two-card phrase bar | It was already there: the sentence strip takes up to 6 cards. A one-time hint now shows how to use it. |

Two of the four requests were already built, and the families hadn't found them. A board that already has picture cards outside the top-left four cells keeps its size, because Bol never moves a card.

## The AI suggests. The parent decides.

A wrong word on a child's board isn't a typo: it's a word he learns. So the AI never adds anything to the board on its own. Rekognition and Nova only suggest cards, and a second check then compares each name with what the detectors saw and, for any doubtful crop, asks Nova a short yes-or-no question about it. A card the check isn't sure of is marked "Check this word". A third step checks each home word against a household word list of about 90 everyday things, accepts loanwords families really say, such as ಚೇರ್ for chair, and sends any word it doubts to two readers: Nova translates it back to English, and Amazon Translate gives a second opinion. A word nobody can confirm is shown in English with "Check this word", so the child never sees an unconfirmed word. It still misses some wrong meanings, so the parent's review is the step that matters. The parent ticks the cards she wants, fixes any word, and only then does a card reach the board. The word checks have their own daily limit, so they can't run up a bill. The weekly report works the same way: its numbers come from real taps, never from the AI, and the short note Nova writes is checked and dropped if it fails.

![Phone screenshot of Bol's Snap a scene screen: a breakfast-table photo with numbered orange boxes around a pancake, a jug, a cup of hot chocolate and a fork, and below it the first suggested card, पैनकेक (pancake), ticked for the parent to approve.](https://prod-assets.cosmic.aws.dev/a/3NxeJ5sGE116SX78sgWfGRaEkYZ/demo-snap-jpg.webp?imgSize=824x1830)

*Real screenshot of /demo on a phone. Numbered boxes are what Amazon Rekognition found; each card is ticked by the parent before it reaches the board. The demo shows a saved result and makes no AI calls. Photo: CC0, Wikimedia Commons.*

## How I built it

Bol runs on the new AWS Amplify (Gen 3) in us-east-1, configured by `amplify.jsonc` and deployed with `aws amplifygen3 deploy`. One Gen 3 app gives it hosting, Better Auth sign-in, a serverless PostgreSQL 17 database with row-level security, the Data API, and a Node.js 24 compute function that serves Bol's own API.

![Bol architecture on AWS Amplify Gen 3: the React PWA with an IndexedDB offline copy signs in with Better Auth and reads owner-only rows through the Data API on PostgreSQL 17 with row-level security. A Node.js 24 compute function runs the Bol API, which calls the AI services, uses server-only tables and signs private Amazon S3 URLs. An EventBridge Scheduler rule and a bridge Lambda trigger the Sunday report and forward Alexa directives.](https://raw.githubusercontent.com/mahanteshimath/Bol/main/docs/architecture/bol-architecture.drawio.png)

*Bol on the new AWS Amplify (Gen 3) in us-east-1, with the bridge Lambda and EventBridge schedule that run the Sunday report.*

- **Amplify Gen 3 hosting** serves the PWA at `*.amplify.app`, with the SPA routes in `amplify.jsonc` and separate preview and production environments.
- **Better Auth** handles email sign-in and requires a verified email. The parent and therapist roles live in a `profiles` table.
- **PostgreSQL 17 and the Data API** hold children, boards, cards, usage days, reports and shares, each owner-only through row-level security. `ai_quota` and `alexa_links` are server-only tables.
- **The Bol API** (Hono at `/api`) runs in the Node.js 24 compute function: make cards, speak, report, therapist share, media signing, account delete, Alexa and OAuth. It checks the Better Auth token against the backend's JWKS, then calls the Data API as `service_role`, filtering every query by owner. `verify-isolation.ts` proves this holds on production: one parent can't read or overwrite another's data (19 of 19 checks). The browser's own reads and writes go as the signed-in user, where row-level security applies. The compute role has only the permissions it needs: the media prefix in S3, Rekognition DetectLabels, Bedrock Nova, Translate and Polly.
- **Amazon S3** keeps photos and recordings private under `media/{userId}/`. The API hands out short-lived presigned URLs only for the caller's own prefix.
- **Amazon Rekognition** `DetectLabels` and **Amazon Nova 2 Lite** find the objects in a scene photo, **Amazon Nova Lite** names each crop in the home language and English and writes the weekly note, and **Amazon Polly** (neural voice Kajal) fills in until the parent records.
- **Schedule and Alexa:** Gen 3 has no scheduled functions, and Alexa Smart Home can't call the compute function directly. `infra/bridge.yaml` defines an EventBridge Scheduler rule (Sundays at 20:00 IST) and a small forwarding Lambda for the Sunday report and Alexa directives. It's deployed: the Sunday report runs on schedule, and the report check passes 19 out of 19, including a run through the bridge. Alexa directives go through the same bridge to the Gen 3 Alexa skill.
- **Alexa account linking:** Better Auth on Gen 3 offers OAuth only as a client, and Alexa needs an authorization server. So a small OAuth 2.0 authorization-code server runs inside the Bol API, with tokens stored hashed in `alexa_links`.

I built Bol step by step in VS Code and Kiro with the AWS Agent Toolkit `aws-amplify` skill. `docs/AGENT_TOOLKIT.md` records which skill references I used, what changed, where I departed from the skill and why, and how I verified it.

## My "aha" moment

The AI had the picture right and the word wrong. On a card for a cup, the English label said "cup" and the Kannada word was ಕಪ್ಪು, which means black. A knife got the word for "mole". My checks passed them: one asked whether the photo matched the English label, the other whether the word was in Kannada script. Neither read the word.

A child would have learned "black" for his cup. So Bol now reads the home-language word back into English before the parent sees it, and a word it can't confirm is shown in English with "Check this word". It changed how I test too: I check the thing the child actually sees, not the thing that is easy to check.

The same rule carries over to privacy. I don't trust the config on a child's data, I trust a script that tries to break it. `verify-isolation.ts` creates two parents and tries to read and overwrite one's data as the other, and it passes 19 out of 19 against production. Each check creates and deletes its own test users. And a smaller one: a daily AI limit only counts if the person being limited can't reset it, so the counter is a server-only table, spent with one atomic Postgres upsert that refuses once the limit is reached.

## A tip that helped

The `aws-amplify` skill's own references were the best resource I had. `references/backend-available.md` told me up front what isn't there yet: no scheduled functions, no storage category and no OAuth provider plugin. So I designed the bridge Lambda and Bol's own small OAuth server before writing code, not after a failed deploy.

Some practical tips for Windows. Update the AWS CLI first: version 2.42.7 answers `Found invalid choice 'amplifygen3'`, 2.44.6 works, and `aws amplifygen3 app list` makes a quick credentials check. Use Node.js 24 locally, because Gen 3's server code runs on Node.js 24. Check which copy of the skill your coding agent actually reads: the installer updated the copies for Claude and Cline, but the `~/.agents/skills` copy that GitHub Copilot reads was an older version, so I replaced it by hand. And stop git from rewriting your SQL migrations (`migrations/*.sql -text` in `.gitattributes`): my deploys failed with a checksum mismatch after a checkout changed the line endings of migrations that were already applied.

## What I learned and would do differently

- **Read the adapter list before designing around it.** I first planned a separate Lambda for Bol's server code, then found that Gen 3's Node.js adapter could serve the static app and the API together.
- **Test with busy photos, not tidy ones.** Rekognition only boxes some kinds of object, so a full table often gave two or three cards. Adding a second detector took my benchmark photos from about 2 suggestions to about 5.5.
- **Run CI from a clean clone.** One handler imported a generated module that only exists after a deploy. It passed on my machine and failed on a clean clone, which is exactly what CI is.
- **Offline is harder than it looks.** An expired session mustn't lock a child out of their voice, so child mode sits outside sign-in, reads the phone's copy first and treats sync as best effort.
- **Small speed fixes add up.** Creating an `AudioContext` blocked the demo for about 1.5 seconds on a slow phone. Decoding with an `OfflineAudioContext` takes 3 ms, and the real one opens on the first tap.
- **What I'd do differently:** use my own AWS account from day one (a cleanup script on a shared account once deleted roles my backend needed, mid-session), and put the board in front of families and a therapist in the first week, not the last.

## Known limitations

I'd rather say what isn't finished than have a judge find it.

- **The first tap after a quiet spell can be slow.** On the free Basic plan the backend sleeps after five idle minutes, so the next request takes a few seconds. The app shows "Waking up your board" and retries up to three times, so a parent waits a moment instead of seeing an error. Keeping it awake would use up the plan's allowance and pause the app. The child's board and `/demo` never wait, because they run from the phone.
- **AI card names can be wrong.** That's why the parent approves every card. On the 12-scene production benchmark (24 Dec 2026, before Nova 2 Lite joined the object detection), 45 of the 47 home-language words Bol showed were correct (95.7%), and 35 of 36 (97.2%) on words held back while the word list was written. A native Hindi and Kannada speaker marked all 42 words she reviewed correct (Hindi 23/23, Kannada 19/19). The limits are real: only 1 of the 12 scenes is an Indian home, there was one reviewer, and she didn't answer the two words the AI pre-check says are wrong. The word check catches 5 of 7 wrong meanings on the photos; the other two are objects the vision step named wrong, which no word check can see. On held-out words it doubted 5 of 40 correct words. Checking a scene's words costs about $0.000006.

## What it costs to run

Amplify Gen 3's Basic plan is $0 a month within its allowances: up to 25 apps and 2 backends, 5 vCPU-hours of compute and 1 GB of database storage per backend. On Basic, reaching an allowance pauses the resource instead of billing for it. The backend sleeps after five idle minutes and the next request wakes it, so idle costs nothing.

The AI services and S3 are outside the Amplify plan and bill at their own us-east-1 list prices:

| Action | Cost |
| --- | --- |
| Snap a scene (one photo) | about $0.002 |
| Computer voice for one card | about $0.00016 |
| Weekly report | about $0.0001 |
| A day of taps, or opening the demo | inside the Amplify allowance |

Every AI call is limited per parent per day in the server-only `ai_quota` table, with one atomic Postgres upsert: 30 scene scans, 120 word checks, 300 computer-voice words and 3 on-demand reports. That caps the worst case at about $3.30 per family per month. The bridge Lambda and its weekly schedule sit outside the Amplify plan too, and round to $0.00 a month. The full breakdown is in `docs/COST.md`. Measured in Cost Explorer for 1 to 24 December, Bol's own services came to about $1.57 for building, testing and benchmarking; credits covered it, so the bill was $0.00.

## Quality

203 unit tests, including tests that fail if a card ever moves: on tap, on glow, on resize or when a card is added. Lint, typecheck, tests and build run in CI on every push. On 24 Dec 2026 a Playwright test of `/demo` passed against production (https://bol.amplify.app) on a phone-sized screen, switching the demo through all six languages and failing if any request left the site. Lighthouse mobile on production (three runs per page, same day) scored 100 for accessibility, best practices and SEO on both the home page and the demo, with zero layout shift, and all 77 live checks passed: isolation 19/19, card making 12/12, voice 8/8, reports 19/19 and therapist sharing 19/19. Cards and board buttons are at least 48 px, every card has a screen-reader label in both languages, and axe found no WCAG 2.1 AA issues on the signed-in pages. "Delete everything" removes every row, every file and the copy on the phone, and then the account itself.
