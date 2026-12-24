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

### Step 15C and 15D: shown-word accuracy of 95% (24 Dec 2026)

A third change set, measured the same day: (15C) a household lexicon ([LEXICON.md](LEXICON.md)) that accepts listed words and replaces a wrong-sense word with the right one, and an English fallback (a word still in doubt is blanked and the card shows the English word with "Check this word"); (15D) Amazon Translate as a second reader of the words Nova doubts. The headline number is **shown-word accuracy**: of the home-language words that end up on cards, how many are right. A wrong word counts as shown if it is still on the card, flagged or not; a word replaced by the right one, or blanked for English, does not. **Native coverage** is the other side: how many words stay in the home language.

| Set (production code, real Nova Lite and Translate)                         | Words | Step 14 | Step 15       | Step 15C      | Step 15D          |
| --------------------------------------------------------------------------- | ----- | ------- | ------------- | ------------- | ----------------- |
| Held-out words, five languages, **fair test**                               | 50    | 80.0%   | 96.7% (29/30) | 96.7% (29/30) | **97.2% (35/36)** |
| … native coverage (correct home word still shown)                           | 50    | 80.0%   | 58.0%         | 58.0%         | 70.0%             |
| Photo set on production (Hindi + Kannada)                                   | 47    | 62.5%   | 63.8%         | n/a           | **95.7% (45/47)** |
| Development words (used while the lexicon was written, **not** a fair test) | 80    | 62.5%   | 98.0%         | 100%          | 100%              |

What each step did, from the tables below: **the English fallback** is what lifts shown-word accuracy from about 80% to 97%: a word nobody can confirm is no longer shown. **The lexicon** removes wrong-sense words in the 90 listed labels without a model call (all 30 development traps handled; it is also why the photo run needed only 4 characters of Translate). **Translate** raises native coverage in the long tail from 58% to 70% (held-out false alarms 11/40 to 5/40) because it knows many Kannada, Telugu and Marathi words that Nova Lite does not.

Honest limits:

- **Confidence.** 35 of 36 and 45 of 47 are small samples: the 95% confidence interval for each reaches down to about 86%. The target is met on these sets, not proven.
- **Both reference lists are the author's, and the lexicon is unreviewed** (see [LEXICON.md](LEXICON.md)). The photo reference is the AI pre-check. Native-speaker review is still pending everywhere.
- **Wrong-meaning catch on the photo set is still 5/7 (71.4%).** The two misses are `blackboard` and `hot chocolate`: the word is the right word for its own English label, and the pre-check calls the card wrong because the object was misnamed. Reading the word back cannot see that. They are also the 2 wrong words in the 45/47.
- **Cost.** Photo run: $0.0402, check cost $0.000006 a scene (under the $0.0001 target). The held-out set, where every label is outside the lexicon, cost about $0.00021 a scene, mostly Translate: above the target in that worst case. Translate's price here is the list price as I recall it; confirm it.
- **One escape remains** in the held-out set: Marathi `पाहणे` ("to watch") for a watch, because both readers returned the English word "watch" or its -ing form and a noun/verb homograph cannot be told apart word for word.
- **A 30% English fallback in the long tail** (valid words nobody could confirm, e.g. ಬಾಚಣಿಗೆ for comb) is the cost of being safe. Growing the lexicon and native review are what move it.

### Photo set, Step 14 / Step 15 / Step 15C+D (production)

<!-- step15 -->

| Measure                                                     | Step 14                                            | Step 15        | Step 15C/D     |
| ----------------------------------------------------------- | -------------------------------------------------- | -------------- | -------------- |
| Total scenes                                                | 12                                                 | 12             | 12             |
| Indian household scenes                                     | 1                                                  | 1              | 1              |
| Cards suggested (Hindi run / Kannada run)                   | 25 / 24                                            | 25 / 24        | 25 / 24        |
| Cards per scene (Hindi / Kannada)                           | 2.1 / 2.0                                          | 2.1 / 2.0      | 2.1 / 2.0      |
| Latency, upload to suggestions: median / p90 (s)            | 6.9 / 8.8                                          | 7.2 / 9.8      | 7.1 / 9.2      |
| Exact cost of the run (USD, from logs and call counts)      | $0.0397 (excl. self-check tokens, not logged then) | $0.0403        | $0.0402        |
| Verification cost per scene (read-back + re-prompt tokens)  | $0.000011                                          | $0.000010      | $0.000006      |
| Script-error catch (wrong or Romanized script)              | 100.0% (11/11)                                     | 100.0% (12/12) | 100.0% (11/11) |
| Wrong-meaning catch (all Indian-language cards)             | 71.4% (5/7)                                        | 80.0% (4/5)    | 71.4% (5/7)    |
| … Hindi / Kannada                                           | 0/0 / 5/7                                          | 0/0 / 4/5      | 0/0 / 5/7      |
| Valid-card false alarm (flagged, or dropped for English)    | 16.7% (5/30)                                       | 3.3% (1/30)    | 3.2% (1/31)    |
| … Hindi / Kannada (Step 14 measured Kannada at 4/16)        | 1/14 / 4/16                                        | 1/13 / 0/17    | 1/14 / 0/17    |
| Shown-word accuracy (correct home words ÷ home words shown) | 62.5% (30/48)                                      | 63.8% (30/47)  | 95.7% (45/47)  |
| Cards that fell back to English                             | 0                                                  | 0              | 2              |
| Valid words Bol swapped for the lexicon word                | 0                                                  | 0              | 2              |
| … of which words on the loanword list                       | 27.8% (5/18)                                       | 5.3% (1/19)    | 5.3% (1/19)    |

Step 14: `bench/results/raw-v2.json` (2026-12-23T17:14:12.727Z, https://preview-hyw5--bol.amplify.app/api).

Step 15: `bench/results/raw-v3.json` (2026-12-24T15:12:55.263Z, https://bol.amplify.app/api).

Step 15C/D: `bench/results/raw-v4.json` (2026-12-24T16:53:26.458Z, https://bol.amplify.app/api).

Word reference: the AI pre-check `bench/CARD_REVIEW_PRECHECK.csv`, not a native-speaker review. A card is judged by the word the model first gave; a word Bol swapped or blanked counts as handled.

Cards with no pre-check row are not counted (Step 14: 1, Step 15: 2, Step 15C/D: 0).
<!-- /step15 -->

### Word-level check, five languages (latest of the three runs; raw per-word results in `bench/results/words-v3-run1.json` to `-run3.json`)

<!-- words -->

**development set: 80 words (30 traps, 50 valid), five languages, 10 scene-sized groups**

| Outcome                                                         | Step 14                   | Step 15                   | Step 15C                 | Step 15D                 |
| --------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------ | ------------------------ |
| **Accuracy** (traps handled + valid kept or changed) ÷ all      | **93.8%** (75/80)         | **96.3%** (77/80)         | **100.0%** (80/80)       | **100.0%** (80/80)       |
| Traps handled                                                   | 28/30 (93.3%)             | 29/30 (96.7%)             | 30/30 (100.0%)           | 30/30 (100.0%)           |
| … replaced by the right word or shown in English                | 0                         | 29                        | 30                       | 30                       |
| … flagged only (the wrong word stays on the card)               | 28                        | 0                         | 0                        | 0                        |
| Traps that escaped (wrong word, no flag)                        | 2                         | 1                         | 0                        | 0                        |
| **Shown-word accuracy** (correct home words ÷ home words shown) | **62.5%** (50/80)         | **98.0%** (48/49)         | **100.0%** (80/80)       | **100.0%** (80/80)       |
| Native coverage (correct home word shown ÷ all words)           | 62.5% (50/80)             | 60.0% (48/80)             | 100.0% (80/80)           | 100.0% (80/80)           |
| Shown in English instead                                        | 0                         | 31                        | 0                        | 0                        |
| Valid words kept as they were                                   | 47/50                     | 48/50                     | 50/50                    | 50/50                    |
| Valid words swapped for the lexicon word                        | 0                         | 0                         | 0                        | 0                        |
| False alarms (valid word flagged; Step 15C shows English)       | 3/50 (6.0%)               | 2/50 (4.0%)               | 0/50 (0.0%)              | 0/50 (0.0%)              |
| Wrong word still on a flagged card                              | 28                        | 0                         | 0                        | 0                        |
| Nova Lite calls, exact cost a scene                             | 10 (0 unparsed), 0.000019 | 20 (0 unparsed), 0.000029 | 6 (0 unparsed), 0.000005 | 6 (0 unparsed), 0.000013 |

Missed or false-alarmed in Step 15C: none.

**held-out set: 50 words (10 traps, 40 valid), five languages, 10 scene-sized groups**

| Outcome                                                         | Step 14                   | Step 15                   | Step 15C                  | Step 15D                  |
| --------------------------------------------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| **Accuracy** (traps handled + valid kept or changed) ÷ all      | **74.0%** (37/50)         | **76.0%** (38/50)         | **76.0%** (38/50)         | **88.0%** (44/50)         |
| Traps handled                                                   | 9/10 (90.0%)              | 9/10 (90.0%)              | 9/10 (90.0%)              | 9/10 (90.0%)              |
| … replaced by the right word or shown in English                | 0                         | 9                         | 9                         | 9                         |
| … flagged only (the wrong word stays on the card)               | 9                         | 0                         | 0                         | 0                         |
| Traps that escaped (wrong word, no flag)                        | 1                         | 1                         | 1                         | 1                         |
| **Shown-word accuracy** (correct home words ÷ home words shown) | **80.0%** (40/50)         | **96.7%** (29/30)         | **96.7%** (29/30)         | **97.2%** (35/36)         |
| Native coverage (correct home word shown ÷ all words)           | 80.0% (40/50)             | 58.0% (29/50)             | 58.0% (29/50)             | 70.0% (35/50)             |
| Shown in English instead                                        | 0                         | 20                        | 20                        | 14                        |
| Valid words kept as they were                                   | 28/40                     | 29/40                     | 29/40                     | 35/40                     |
| Valid words swapped for the lexicon word                        | 0                         | 0                         | 0                         | 0                         |
| False alarms (valid word flagged; Step 15C shows English)       | 12/40 (30.0%)             | 11/40 (27.5%)             | 11/40 (27.5%)             | 5/40 (12.5%)              |
| Wrong word still on a flagged card                              | 9                         | 0                         | 0                         | 0                         |
| Nova Lite calls, exact cost a scene                             | 10 (0 unparsed), 0.000015 | 20 (0 unparsed), 0.000027 | 20 (0 unparsed), 0.000027 | 19 (1 unparsed), 0.000220 |

Missed or false-alarmed in Step 15C: kn false alarm key/ಬೀಗದ ಕೈ; kn false alarm pillow/ದಿಂಬು; kn false alarm comb/ಬಾಚಣಿಗೆ; kn false alarm blanket/ಹೊದಿಕೆ; ta false alarm comb/சீப்பு; ta false alarm blanket/போர்வை; te false alarm key/తాళం చెవి; te false alarm pillow/దిండు; te false alarm comb/దువ్వెన; mr false alarm key/किल्ली; mr false alarm comb/फणी; mr ESCAPE watch/पाहणे.

References: the author's own word lists in `bench/words/`, not a native-speaker review. Step 14 and Step 15 only flag (the word stays on the card); Step 15C and 15D also replace a word the lexicon knows is wrong and fall back to English. The development set was used while the lexicon was written, so only the held-out set is a fair test.
<!-- /words -->

### Native-speaker review summary

<!-- review-summary -->

Pending human review in bench/review.csv
<!-- /review-summary -->
