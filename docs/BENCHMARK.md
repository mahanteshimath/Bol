# Snap a scene: accuracy benchmark

How often does one photo of a real Indian home turn into the right cards, named correctly in Hindi and Kannada? And does the self-check catch the wrong ones? This page answers that with multi-object home scenes and native-speaker review. The target was 30 Indian scenes; 12 CC0 scenes are committed so far (see below). Every number here comes from a script in this repo and a CSV you can open.

## Status

| Step                                                                                                         | State                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Photo set: **12 CC0 scenes so far** (target 30; only 1 is Indian; no bathroom, toy corner or puja shelf yet) | [bench/SOURCES.md](../bench/SOURCES.md)                                                                                                                                                                                                                                                       |
| Run against the live API (`scripts/bench-cards.ts`)                                                          | **Done (2026-12-23) on 12 CC0 scenes** against preview (`≈ $0.05`). 25 cards suggested, 0 errors, median 6.4 s / p90 9.4 s. **Step 15 run (2026-12-24) against production: see [Step 15](#step-15-indian-language-card-name-checks).**                                                        |
| Native-speaker review (`bench/review.csv`)                                                                   | **Pending human review in bench/review.csv** — 25 rows with empty review columns ([bench/review.csv](../bench/review.csv); the Step 15 cards are in [bench/review-v3.csv](../bench/review-v3.csv), also empty). After they are filled in: `npx tsx scripts/export-review-summary.ts --write`. |
| Manual baseline (6 cards by hand vs one snap)                                                                | Protocol below; **times not recorded yet**. Record them with `npx tsx scripts/time-manual-baseline.ts --who "<name>" --phone "<model>"` (a person with a phone and the script's stopwatch).                                                                                                   |

## Method

1. **Photos.** 30 multi-object scenes from Indian homes, 5 in each category: breakfast table, kitchen shelf, bathroom, toy corner, school bag, puja shelf. They are either the owner's own photos (`bench/photos/mine/`, not committed because they are private homes) or CC0 / public-domain photos from Wikimedia Commons (`bench/photos/cc0/`, committed). No faces. Each file's source and licence is in `sources.json` next to it and in [bench/SOURCES.md](../bench/SOURCES.md); the script refuses any other licence.
2. **The real path.** `scripts/bench-cards.ts` makes a throwaway account, uploads each photo with the same signed S3 upload the browser uses, and calls the deployed `POST /api/make-cards` in scene mode, self-check included. It does this twice per photo, once for a Hindi child and once for a Kannada child, because the API names cards in the child's language. The daily scan quota is reset before each call so the limit never shapes the result. The account and its media are deleted at the end.
3. **What Rekognition saw.** The API doesn't return its raw labels, so the script also calls Rekognition `DetectLabels` on the same image with the app's own settings (MinConfidence 70, MaxLabels 30) and the app's own `pickCandidates`.
4. **Joining the two runs.** A Hindi card and a Kannada card are the same card when their boxes overlap by IoU > 0.9 (same photo, same Rekognition boxes). The English name comes from the Hindi run.
5. **Time.** Seconds from the start of the upload to the Hindi suggestions arriving: what a parent waits for. Median and p90 over all scenes.
6. **Review.** `bench/review.csv` has one row per card and four empty columns: `object correct (y/n)`, `Hindi name correct (y/n)`, `Kannada name correct (y/n)`, `reviewer`. Native speakers fill them in, looking at the photo and the box.
7. **Score.** `npx tsx scripts/bench-score.ts` reads the filled sheet and writes the table below. Only answered cells count; blanks are left out, never guessed.
   - _Object correct:_ the box really contains the thing the English name says.
   - _Name correct:_ a native speaker would use that word for that thing.
   - _Self-check caught:_ the card was marked **Check this word** and the reviewer said its object or its name was wrong. _Missed:_ wrong but not marked. _False alarm:_ marked but right.

## Cost estimate (before running)

`npx tsx scripts/bench-cards.ts --dry` prints it from the photo count. For 30 photos, at published us-east-1 prices (docs/COST.md):

| Item                                                                                           | Count     | Cost        |
| ---------------------------------------------------------------------------------------------- | --------- | ----------- |
| Rekognition DetectLabels, $0.001 an image (2 app runs + 1 bench call)                          | 90        | $0.09       |
| Nova Lite, priced high at 3.2K input / 0.6K output tokens a call (naming + self-check, 2 runs) | up to 120 | $0.04       |
| S3, Lambda, Amplify requests                                                                   |           | under $0.01 |
| **Total**                                                                                      |           | **≈ $0.13** |

## Results

<!-- score -->

| Measure                           | Result              |
| --------------------------------- | ------------------- |
| Scenes run                        | 12                  |
| Cards suggested                   | 25 (2.1 a scene)    |
| Object correct                    | not reviewed yet    |
| Hindi name correct                | not reviewed yet    |
| Kannada name correct              | not reviewed yet    |
| Self-check on wrong Hindi cards   | not reviewed yet    |
| Self-check on wrong Kannada cards | not reviewed yet    |
| Seconds, upload to suggestions    | median 6.4, p90 9.4 |

Scored 2026-12-23 by `scripts/bench-score.ts`.
<!-- /score -->

Raw data: [bench/results/scenes.csv](../bench/results/scenes.csv) (one row per scene: labels Rekognition found, cards, names, flags, seconds), [bench/results/raw.json](../bench/results/raw.json), and the review sheet [bench/review.csv](../bench/review.csv).

## Manual baseline: 6 cards by hand vs one snap

A script can time the app but not a person's hands, so this needs a person with a phone and a stopwatch.

**By hand (6 cards).** In the signed-in app, for each of 6 things on one breakfast table: Add card → take the photo → crop → type the Hindi word → record the word → place it on the board. Start the watch at the first tap and stop it when the sixth card is on the board.

**One snap.** Snap a scene → take one photo of the same table → wait for suggestions → untick any wrong ones and fix a word if needed → Add. Start at the first tap, stop when the cards are on the board. Note how many cards it added and how many needed a fix.

<!-- manual-baseline -->

| Who | Phone | 6 cards by hand | One snap (cards added, fixed) | Date |
| --- | ----- | --------------- | ----------------------------- | ---- |
|     |       | not yet         | not yet                       |      |

<!-- /manual-baseline -->

Record the times exactly as measured; one run each is fine, with a note if it's a first try.

## Step 15: Indian-language card-name checks

Step 15 changes how the app checks the home-language word on a card. The aim: catch a real word with the wrong meaning (ಕಪ್ಪು "black" on a cup), do not flag a normal everyday loanword (ಚೇರ್ for chair), and keep catching Hindi typed in Latin letters, at under $0.0001 a scene. Measured on 24 Dec 2026 against production (https://bol.amplify.app, deployment `7pl3dndz33`).

**What changed** (`functions/bol/src/makeCards/`): (1) a list of everyday loanwords per label in Kannada, Hindi, Tamil, Telugu and Marathi script (`loanwords.ts`); a word on it is valid and is not sent to the back-translation call; (2) when the back-translation still doubts a word, one short constrained re-prompt asks Nova Lite for the one everyday word a family says for that physical object (the doubted word is not in the question), and the doubt is dropped only if the card's word is that word; a doubt whose literal meaning is a colour or a verb is never dropped; (3) both calls go through the same atomic `ai_quota` guard as the other checks and are refunded on failure; (4) the suggested word is only compared, never put on a card: the parent still approves every card. The prompt is in [ai-prompts/card-naming.md](ai-prompts/card-naming.md), section "Everyday noun".

**Two references, neither a native-speaker review.** The photo set is scored against the AI pre-check ([bench/CARD_REVIEW_PRECHECK.csv](../bench/CARD_REVIEW_PRECHECK.csv)). The five-language word set ([bench/words/word-pairs.json](../bench/words/word-pairs.json)) was written by the author with AI help. Both need native speakers to confirm; the real review columns are still empty and no review row or timing in this repo is made up.

### Acceptance criteria, measured

| Criterion                                                                 | Target                      | Result                                                                                                                                                                                                               | Met?                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrong-meaning catch, five languages (80-word set, real Nova Lite, 3 runs) | ≥ 85%                       | **28/30, 29/30, 29/30 (93.3%, 96.7%, 96.7%)**; Step 14 logic on the same words: 29/30, 28/30, 28/30                                                                                                                  | Yes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Wrong-meaning catch, photo set (production, AI pre-check)                 | ≥ 85%                       | **4/5 (80.0%)**; Step 14 5/7 (71.4%)                                                                                                                                                                                 | **No.** The one miss is `blackboard` / ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್ on the living-room photo: the word does mean its own English label, and the pre-check marks it wrong because the other language run named the object differently. That is a vision mistake, which reading the word back cannot see. The other 4 wrong words were all flagged. The denominator is 5, not 7, because two cards got new Nova spellings in this run and have no pre-check row, so they are not counted (one of them, a "red mango" for an orange, was flagged). |
| Valid-word false-flag, five languages (50 valid words, 3 runs)            | ≤ 5%                        | **2/50 (4.0%)** in each run; Step 14 logic: 3/50 (6.0%). Loanwords on the list 0/20, loanwords not on the list 0/10                                                                                                  | Yes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Valid-card false-flag, photo set (production)                             | ≤ 5%                        | **1/30 (3.3%)** overall, **Kannada 0/17** (Step 14: 4/16); Hindi 1/13                                                                                                                                                | Overall and Kannada yes. Hindi alone is 7.7% (one card); that card (`कप` for a cup) is flagged by the image self-check, not by the word check                                                                                                                                                                                                                                                                                                                                                                                |
| Romanized Hindi / wrong-script catch                                      | 100%                        | **12/12 on the photo set** (Step 14: 11/11); 12/12 wrong-script words in the unit tests                                                                                                                              | Yes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Cost per scene added by the word checks                                   | < $0.0001                   | **$0.000010** a scene on the photo set (gloss + re-prompt tokens from the function log; Step 14: $0.000011); word set: extra $0.000011 a scene                                                                       | Yes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ai_quota`                                                                | stay inside the daily limit | Both calls use `withQuota`: one scan taken first (nothing runs when the cap is reached), given back on failure. Unit tests: cap of 30 never exceeded, refund on failure, doubts kept when the re-prompt has no quota | Yes (unit-tested; no live cap run)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Never auto-add AI-suggested cards                                         | –                           | The suggested word is only compared with the card's word                                                                                                                                                             | Yes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Caveats that matter: the loanword list was written from general household vocabulary but includes the four words that were Step 14's false flags (chair, spoon, pan, pitcher), so the photo-set Kannada drop from 4/16 to 0/17 is partly measured on words the fix was built for; the 10 held-out loanwords (tiffin box and torch in five languages) are the fair test of the re-prompt (0/10). Nova Lite also does not know some correct native words (ಲೋಟ for glass, బల్ల for table were flagged in every run) and misses the Hindi `सारणी` (a data "table"), whose literal meaning is the label itself. Bedrock replies vary a little between runs even at temperature 0, which is why the word set was run three times. A first design that accepted any of three words from the re-prompt was tried and dropped: Nova's lists held the wrong word in 2nd or 3rd place and it cleared 3 real traps.

### Photo set, Step 14 vs Step 15

<!-- step15 -->

| Measure                                                          | Step 14 (before)                                   | Step 15 (after) |
| ---------------------------------------------------------------- | -------------------------------------------------- | --------------- |
| Total scenes                                                     | 12                                                 | 12              |
| Indian household scenes                                          | 1                                                  | 1               |
| Cards suggested (Hindi run / Kannada run)                        | 25 / 24                                            | 25 / 24         |
| Cards per scene (Hindi / Kannada)                                | 2.1 / 2.0                                          | 2.1 / 2.0       |
| Latency, upload to suggestions: median / p90 (s)                 | 6.9 / 8.8                                          | 7.2 / 9.8       |
| Exact cost of the run (USD, from logs and call counts)           | $0.0397 (excl. self-check tokens, not logged then) | $0.0403         |
| Verification cost per scene (gloss + re-prompt tokens)           | $0.000011                                          | $0.000010       |
| Script-error catch (wrong or Romanized script)                   | 100.0% (11/11)                                     | 100.0% (12/12)  |
| Wrong-meaning catch (all Indian-language cards)                  | 71.4% (5/7)                                        | 80.0% (4/5)     |
| … Hindi / Kannada                                                | 0/0 / 5/7                                          | 0/0 / 4/5       |
| Valid-card false-flag (every baseline false flag was a loanword) | 16.7% (5/30)                                       | 3.3% (1/30)     |
| … Hindi / Kannada (Step 14 measured Kannada at 4/16)             | 1/14 / 4/16                                        | 1/13 / 0/17     |
| … of which words on the loanword list                            | 27.8% (5/18)                                       | 5.3% (1/19)     |

Step 14: `bench/results/raw-v2.json` (2026-12-23T17:14:12.727Z). Step 15: `bench/results/raw-v3.json` (2026-12-24T15:12:55.263Z) against https://bol.amplify.app/api.

Word reference: the AI pre-check `bench/CARD_REVIEW_PRECHECK.csv`, not a native-speaker review.

Cards with no pre-check row are not counted (Step 14: 1, Step 15: 2).
<!-- /step15 -->

### Word-level check, five languages (latest of the three runs; raw per-word results in `bench/results/words-v3-run1.json` to `-run3.json`)

<!-- words -->

| Language     | Wrong-meaning catch, Step 14 | Wrong-meaning catch, Step 15 | Valid-word false-flag, Step 14 | Valid-word false-flag, Step 15 |
| ------------ | ---------------------------- | ---------------------------- | ------------------------------ | ------------------------------ |
| kn           | 6/6 (100.0%)                 | 6/6 (100.0%)                 | 1/10 (10.0%)                   | 1/10 (10.0%)                   |
| hi           | 5/6 (83.3%)                  | 5/6 (83.3%)                  | 0/10 (0.0%)                    | 0/10 (0.0%)                    |
| ta           | 5/6 (83.3%)                  | 6/6 (100.0%)                 | 0/10 (0.0%)                    | 0/10 (0.0%)                    |
| te           | 6/6 (100.0%)                 | 6/6 (100.0%)                 | 2/10 (20.0%)                   | 1/10 (10.0%)                   |
| mr           | 6/6 (100.0%)                 | 6/6 (100.0%)                 | 0/10 (0.0%)                    | 0/10 (0.0%)                    |
| **All five** | 28/30 (93.3%)                | 29/30 (96.7%)                | 3/50 (6.0%)                    | 2/50 (4.0%)                    |

| Valid words by kind      | False-flag, Step 14 | False-flag, Step 15 |
| ------------------------ | ------------------- | ------------------- |
| Native word              | 2/20 (10.0%)        | 2/20 (10.0%)        |
| Loanword on the list     | 1/20 (5.0%)         | 0/20 (0.0%)         |
| Loanword not on the list | 0/10 (0.0%)         | 0/10 (0.0%)         |

Words: 80 (30 traps, 50 valid) in 10 scene-sized groups. Reference: the author's list in `bench/words/word-pairs.json`, not a native-speaker review.
Traps not caught in Step 15: hi table/सारणी.
Valid words flagged in Step 15: kn native glass/ಲೋಟ; te native table/బల్ల.
Nova Lite calls and exact cost (token counts from Bedrock, published prices): Step 14 logic 10 calls, $0.000188 ($0.000019 a scene); Step 15 logic 20 calls, $0.000292 ($0.000029 a scene); extra per scene $0.000010.
<!-- /words -->

### Native-speaker review summary

<!-- review-summary -->

Pending human review in bench/review.csv
<!-- /review-summary -->
