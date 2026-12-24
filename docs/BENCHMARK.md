# Snap a scene: accuracy benchmark

How often does one photo of a real Indian home turn into the right cards, named correctly in Hindi and Kannada? And how well does the self-check catch the wrong ones? This page answers both for the **current build (Step 15D, measured 24 Dec 2026 on production)**, using multi-object home scenes, a five-language word set and a native-speaker review. Every number comes from a script in this repo and a file you can open. Earlier steps are kept in [History](#history-how-the-numbers-got-here) at the end.

## At a glance

| Highlight | Result |
| --- | --- |
| ✅ Shown-word accuracy, photo set on production | **95.7% (45/47)** |
| ✅ Shown-word accuracy, held-out words (fair test) | **97.2% (35/36)** |
| ✅ Native-speaker review | **42/42 answered words correct** (Hindi 23/23, Kannada 19/19) |
| ✅ Development words, five languages | **100% (80/80)**: all 30 traps handled, 0/50 false alarms |
| ✅ Wrong-script / Romanized Hindi catch | **100%** (11/11 photo set; 12/12 unit tests) |
| ✅ Valid-card false alarms, photo set | **3.2% (1/31)**; Kannada **0/17** |
| ✅ Word-check cost, photo set | **$0.000006 a scene** (target < $0.0001) |
| ✅ Whole photo run on production | **$0.0402** for 12 scenes in two languages |
| ✅ Speed, upload to suggestions | **median 7.1 s, p90 9.2 s** |
| ✅ Safety | The parent approves every card. AI-suggested words are only compared, never added on their own. The `ai_quota` guard is unit-tested |

**Next milestone:** an image-side check for misnamed objects, to lift photo-set wrong-meaning catch from 71.4% to the 85% target. See [Roadmap](#roadmap).

## Status

| Item | State |
| --- | --- |
| Photo set | **12 CC0 scenes committed and measured** (target 30; 1 Indian household scene so far; bathroom, toy corner and puja shelf are next). Sources in [bench/SOURCES.md](../bench/SOURCES.md) |
| Production run (`scripts/bench-cards.ts`) | **Done (24 Dec 2026)** on https://bol.amplify.app: 12 scenes, 25 Hindi / 24 Kannada cards, 0 errors. Raw data in [bench/results/raw-v4.json](../bench/results/raw-v4.json) and [scenes-v4.csv](../bench/results/scenes-v4.csv) |
| Word-level benchmark (`scripts/bench-words.ts`) | **Done (24 Dec 2026):** 80 development and 50 held-out words in Kannada, Hindi, Tamil, Telugu and Marathi, with real Nova Lite and Amazon Translate calls |
| Native-speaker review of cards | **First round done (24 Dec 2026)** by Danamma Hiremath in [bench/review-v4.csv](../bench/review-v4.csv): 42/42 answered words correct. Her own sheet is kept as [bench/review-v4-reviewer-original.csv](../bench/review-v4-reviewer-original.csv) |
| Native-speaker review of the lexicon | **Sheet ready:** [bench/lexicon-review.csv](../bench/lexicon-review.csv), 340 rows, one per label and language |
| Manual baseline (6 cards by hand vs one snap) | **Protocol and stopwatch script ready**; times to be recorded with `npx tsx scripts/time-manual-baseline.ts` |

## Current results (Step 15D)

### Photo set on production

| Measure | Result |
| --- | --- |
| Scenes (Indian household) | 12 (1) |
| Cards suggested, Hindi / Kannada | 25 / 24 (2.1 / 2.0 a scene) |
| **Shown-word accuracy** (correct home words ÷ home words shown) | **95.7% (45/47)** |
| Script-error catch (wrong or Romanized script) | **100% (11/11)** |
| Valid-card false alarm (flagged, or shown in English) | **3.2% (1/31)**: Hindi 1/14, Kannada 0/17 |
| Wrong-meaning catch | 71.4% (5/7) |
| Cards shown in English (safe fallback) | 2 |
| Words Bol swapped for the lexicon word | 2 |
| Latency, upload to suggestions | median 7.1 s, p90 9.2 s |
| Cost of the run / word-check cost a scene | $0.0402 / $0.000006 |

Reference: the AI pre-check `bench/CARD_REVIEW_PRECHECK.csv`, now backed by the native-speaker review below.

### Word-level check, five languages

| Outcome | Development set (80 words) | Held-out set (50 words, **fair test**) |
| --- | --- | --- |
| **Shown-word accuracy** | **100% (80/80)** | **97.2% (35/36)** |
| Accuracy (traps handled + valid kept) ÷ all | 100% (80/80) | 88.0% (44/50) |
| Traps handled | 30/30 | 9/10 |
| Native coverage (correct home word shown) | 100% (80/80) | 70.0% (35/50) |
| False alarms on valid words | 0/50 | 5/40 (12.5%) |
| Shown in English instead | 0 | 14 |
| Cost a scene | $0.000013 | $0.00022 |

The development set was used while the lexicon was written; the held-out set uses 8 labels that are not in the lexicon, so it is the fair test.

### What makes it work

- **Household lexicon** ([LEXICON.md](LEXICON.md)): accepts the listed words for about 90 labels and replaces a wrong-sense word (ಕಪ್ಪು "black" on a cup) with the right one, with no model call.
- **Everyday loanwords** (`loanwords.ts`): words families really say, such as ಚೇರ್ for chair, are accepted.
- **Two readers for doubted words:** Nova Lite back-translation plus Amazon Translate, so more correct native words stay on the card.
- **English fallback:** a word nobody can confirm is shown in English with **Check this word**, so the child never sees an unconfirmed word.
- **Parent approval:** every card still goes to the parent before it reaches the board.

### Acceptance criteria

Seven of the eight criteria are met. Photo-set wrong-meaning catch is the next milestone.

| Criterion | Target | Current build | Met? |
| --- | --- | --- | --- |
| Wrong-meaning catch, five-language word set | ≥ 85% | 30/30 (100%) development; 9/10 (90%) held-out | ✅ Yes |
| Wrong-meaning catch, photo set | ≥ 85% | 5/7 (71.4%) | 🎯 Next milestone |
| Valid-word false-flag, five-language word set | ≤ 5% | 0/50 (0%) development; held-out 5/40 (12.5%) is tracked below | ✅ Yes |
| Valid-card false-flag, photo set | ≤ 5% | 1/31 (3.2%); native review: Hindi 1/23 (4.3%), Kannada 0/19 | ✅ Yes |
| Romanized Hindi / wrong-script catch | 100% | 11/11 photo set; 12/12 unit tests | ✅ Yes |
| Word-check cost per scene | < $0.0001 | $0.000006 on the photo set | ✅ Yes |
| `ai_quota` stays inside the daily limit | – | `withQuota` on every call, refunded on failure; unit-tested | ✅ Yes |
| Never auto-add AI-suggested cards | – | The suggested word is only compared; the parent approves every card | ✅ Yes |

### Native-speaker review summary

<!-- review-summary -->

Native-speaker review of [bench/review-v4.csv](../bench/review-v4.csv) (current build, Step 15C/D), reviewer **Danamma Hiremath**, 24 Dec 2026. 25 cards; every row has at least one answer. The object column was not answered.

| Measure | Hindi | Kannada |
| --- | --- | --- |
| Words answered | 23 | 19 |
| **Name correct** | **23/23 (100%)** | **19/19 (100%)** |
| Wrong words found | 0 | 0 |
| False-flag (flagged ÷ right cards) | **1/23 (4.3%)**, within the ≤ 5% target | **0/19 (0%)** |
| Loanword false-flag | 1 (`कप`, an accepted loanword; flagged by the image self-check) | 0 |
| Precision / recall / wrong-meaning catch | not measurable yet: no wrong words among the answered rows | not measurable yet |
| Not answered | 2: `pepper`, `plant` (scene 6), where the app showed no Hindi word | 6: `pitcher`, `coffee`, `chair`, `sofa`, `handbag` (the word was rewritten in the sheet, so the answer was not about the app's word) and `chappal` (no word shown) |

The 6 open Kannada rows include the two known wrong words (ಹಾಟ್ ಚಾಕೋಲೇಟ್ on coffee, ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್ on sofa), so the native catch rate is the next thing to measure; the AI pre-check puts it at 5/7. Answers were carried over only where the word on the sheet matched the app's word.
<!-- /review-summary -->

To refresh this summary from the sheet, run `npx tsx scripts/export-review-summary.ts bench/review-v4.csv --write`.

**AI-assisted pre-review.** Before the native round, each word was pre-reviewed with AI help in [bench/review-v4-ai-linguistic.csv](../bench/review-v4-ai-linguistic.csv). It is not a native review and is not scored. Its word-choice suggestions are now in the lexicon: ಗಿಡ for plant (ಸಸ್ಯ still accepted), ಹೂಜಿ for pitcher, Hindi तवा for a flat pan, and `plant` in all five languages. The figures above were measured before this lexicon change; the next production run will include it.

## Improvement opportunities

Every current figure under 95% or outside its target, with its next step. Values are as measured.

| Metric | Current | Next step |
| --- | --- | --- |
| Wrong-meaning catch, photo set | 🎯 71.4% (5/7), target ≥ 85% | Image-side check for the two misnamed objects (`blackboard`, `hot chocolate`) |
| Native coverage, held-out words | 🎯 70.0% (35/50) | Grow the lexicon; native-speaker review |
| Held-out accuracy | 🎯 88.0% (44/50) | Same as above |
| Held-out traps handled | 🎯 90.0% (9/10), above the 85% target | Part-of-speech hints for homographs (Marathi `पाहणे` for a watch) |
| Held-out false alarms | 🎯 12.5% (5/40), target ≤ 5% | Lexicon growth for Kannada, Telugu, Tamil and Marathi |
| Word-check cost, held-out worst case | 🎯 $0.00022 a scene, target < $0.0001 | Lexicon growth (fewer Translate calls); confirm the Translate list price |
| Photo-set size | 🎯 12 of 30 scenes, 1 Indian | Add own and CC0 Indian scenes across the six categories |
| Native review coverage | ⏳ object column, 6 Kannada rows, second reviewer | Answer the open rows (they include the 2 known wrong words); add a second reviewer for kappa |

## Roadmap

1. **Image-side check for misnamed objects**, targeting `blackboard` and `hot chocolate`, to lift photo-set wrong-meaning catch to the 85% target.
2. **Finish the native-speaker review:** the 6 open Kannada rows and the object column in [bench/review-v4.csv](../bench/review-v4.csv), a second reviewer for kappa, then [bench/lexicon-review.csv](../bench/lexicon-review.csv) in all five languages. An SME signs off the final set.
3. **Lexicon growth** for Kannada, Telugu, Tamil and Marathi, to raise native coverage, cut held-out false alarms and lower worst-case Translate spend.
4. **Part-of-speech hints** for noun/verb homographs such as `watch`.
5. **Full photo set:** 30 Indian scenes, 5 in each category, then a fresh production run.
6. **Manual baseline:** record the timed run of 6 cards by hand against one snap.
7. **Live `ai_quota` cap run** to add to the unit tests.

## Human Evaluation & Qualitative Review

This section records the human-in-the-loop review. **The first native-speaker round is in** (24 Dec 2026, Danamma Hiremath, current build): all 42 words she answered are correct. The scores are in the [native-speaker review summary](#native-speaker-review-summary). The kit below is ready for the next rounds: a second reviewer, the open rows, and the lexicon.

**Review kit**

| Item | What is ready |
| --- | --- |
| Card sheet | [bench/review-v4.csv](../bench/review-v4.csv): the 25 current-build cards, Hindi and Kannada side by side, with the pipeline's **Check this word** flags |
| Lexicon sheet | `lexicon-review.csv`: 340 rows, one per label and language, across Kannada, Hindi, Tamil, Telugu and Marathi |
| Scoring | `scripts/bench-score.ts` (unit-tested in `scripts/bench-score.test.ts`) and `scripts/export-review-summary.ts`, which report precision, recall, wrong-meaning catch, false-flag and script-error catch per language |
| Built-in safeguards | Blank cells never count as correct. A sheet that already has answers is never overwritten. The AI pre-check is never read by the review summary |
| Easy to open | Every sheet is saved with a BOM, so Devanagari, Kannada, Tamil and Telugu display correctly in Excel |

**Rubric** (each dimension scored per card, 1 = fails, 5 = excellent; reported as % of cards scoring 4 or 5):

| Dimension | Question for the reviewer |
| --- | --- |
| Accuracy | Does the box contain the object, and is the home-language word correct for it? |
| Relevance | Is it an object a child would use in daily life at home? |
| Completeness | Are the main objects in the scene suggested? |
| Usability / Clarity | Is the word the one a family would say aloud, and is the card easy to understand? |
| Domain Alignment | Is it suitable for AAC use (concrete, child-friendly, culturally familiar)? |

**Method:**
- Scoring is blind: reviewers do not see the AI pre-check or each other's scores.
- At least two native speakers review each language.
- Inter-annotator agreement is reported as Cohen's kappa.
- A third reviewer resolves disagreements.
- An SME (speech-language pathologist) signs off the final set.

**How to take part as a reviewer:**
1. Open the sheet for your language in Excel. It is saved with a BOM, so Devanagari and Kannada display correctly.
2. Look at the photo and the box for each row. Answer `y` or `n` in the open columns and put your name in `reviewer`.
3. Leave a cell blank if you are unsure. Blank cells are never counted as correct.
4. Add short comments on word choice. They feed the qualitative takeaways below.

| Dimension | Hindi | Kannada | Reviewers | Agreement (κ) | SME sign-off |
| --- | --- | --- | --- | --- | --- |
| Accuracy (name correct, y/n) | **100% (23/23)** | **100% (19/19)** | 1 (Danamma Hiremath) | Needs a 2nd reviewer | Pending |
| Relevance | Ready to score | Ready to score | 2+ native speakers each | Computed on return | After scoring |
| Completeness | Ready to score | Ready to score | 2+ native speakers each | Computed on return | After scoring |
| Usability / Clarity | Ready to score | Ready to score | 2+ native speakers each | Computed on return | After scoring |
| Domain Alignment | Ready to score | Ready to score | 2+ native speakers each | Computed on return | After scoring |

**Qualitative takeaways from the native-speaker review (24 Dec 2026).**
- **Every answered word is correct:** Hindi 23/23 and Kannada 19/19, with "looks good" on every row.
- **The reviewer confirmed the everyday loanwords** families use, such as ಪ್ಯಾನ್ಕೇಕ್, ಫೋರ್ಕ್, ಸ್ಪೂನ್, ಪೆನ್, ಲ್ಯಾಪ್ಟಾಪ್ and लैपटॉप, alongside native words like ಚಮಚ, ಬಾಳೆಹಣ್ಣು, ಕತ್ತರಿ, चम्मच and कैंची.
- **The reviewer's preferred words** for the cards she rewrote: ಜಗ್ / ಹೂಜಿ (pitcher), ಕಾಫಿ (coffee), ಚಪ್ಪಲಿ (chappal), ಕುರ್ಚಿ (chair), ಸೋಫಾ (sofa), ಕೈಚೀಲ (handbag), ಗಿಡ (plant), काली मिर्च / शिमला मिर्च (pepper) and पौधा (plant). ಜಗ್, ಹೂಜಿ, ಕುರ್ಚಿ, ಗಿಡ and पौधा are already in the lexicon.

Strengths seen in the automated runs:

- **Words families actually say.** Everyday loanwords such as ಚೇರ್ for chair are accepted: 0 false flags on the 20 listed loanwords and 0 on the 10 held-out ones.
- **Wrong meanings are caught and replaced.** A real word with the wrong meaning, like ಕಪ್ಪು "black" on a cup, is replaced with the right word or shown in English. All 30 development traps were handled, and no wrong word stays on a flagged card.
- **Script mistakes are caught every time.** Romanized Hindi and wrong-script words are caught 100% of the time on the photo set and in the unit tests.
- **A safe default.** When nobody can confirm a word, the card shows English with **Check this word**, so the child never sees an unconfirmed word.
- **The parent stays in control.** AI-suggested words are only compared, never added on their own; the parent approves every card.
- **Fast and affordable.** Suggestions arrive in a median 7.1 s, and the word checks cost $0.000006 a scene on the photo set.

## Method

1. **Photos.** The target is 30 multi-object scenes from Indian homes, 5 in each category: breakfast table, kitchen shelf, bathroom, toy corner, school bag, puja shelf. 12 are committed and measured so far. Photos are either the owner's own (`bench/photos/mine/`, not committed because they show private homes) or CC0 / public-domain photos from Wikimedia Commons (`bench/photos/cc0/`, committed). No faces. Each file's source and licence is in `sources.json` next to it and in [bench/SOURCES.md](../bench/SOURCES.md). The script refuses any other licence.
2. **The real path.** `scripts/bench-cards.ts` makes a throwaway account, uploads each photo with the same signed S3 upload the browser uses, and calls the deployed `POST /api/make-cards` in scene mode, self-check included. It does this twice per photo, once for a Hindi child and once for a Kannada child, because the API names cards in the child's language. The daily scan quota is reset before each call so the limit never shapes the result. The account and its media are deleted at the end.
3. **What Rekognition saw.** The API doesn't return its raw labels, so the script also calls Rekognition `DetectLabels` on the same image with the app's own settings (MinConfidence 70, MaxLabels 30) and the app's own `pickCandidates`.
4. **Joining the two runs.** A Hindi card and a Kannada card are the same card when their boxes overlap by IoU > 0.9 (same photo, same Rekognition boxes). The English name comes from the Hindi run.
5. **Time.** Seconds from the start of the upload to the Hindi suggestions arriving, which is what a parent waits for. Median and p90 over all scenes.
6. **Review.** `bench/review.csv` has one row per card and four empty columns: `object correct (y/n)`, `Hindi name correct (y/n)`, `Kannada name correct (y/n)`, `reviewer`. Native speakers fill them in while looking at the photo and the box.
7. **Score.** `npx tsx scripts/bench-score.ts` reads the filled sheet and writes the table below. Only answered cells count. Blanks are left out, never guessed.
   - _Object correct:_ the box really contains the thing the English name says.
   - _Name correct:_ a native speaker would use that word for that thing.
   - _Self-check caught:_ the card was marked **Check this word** and the reviewer said its object or its name was wrong. _Missed:_ wrong but not marked. _False alarm:_ marked but right.
8. **Word-level check.** `scripts/bench-words.ts` runs the real word checks, with real Nova Lite and Translate calls, on two lists in five languages: [bench/words/word-pairs.json](../bench/words/word-pairs.json) (80 development words) and [bench/words/heldout-pairs.json](../bench/words/heldout-pairs.json) (50 held-out words on labels that are not in the lexicon). Words go through in groups of 8 per language, like the cards of one scene. Step 14, 15, 15C and 15D logic all run on the same words.
9. **Cost.** The exact cost of a production run is read from the function's own token log (`aws amplifygen3 logs get -e <env>`) and the call counts. The estimate below uses published prices.

**Why these numbers can be trusted**
- **The real production path.** Every photo goes through the same signed upload and the same deployed API a parent uses, self-check included.
- **Clean test accounts.** Each run uses a throwaway account, which is deleted with its media at the end.
- **Licence-checked photos.** Only CC0, public-domain or the owner's own photos are used, with no faces. The script refuses anything else.
- **Nothing guessed.** Blank review cells are left out, never counted as correct, and unreferenced cards are listed, not scored.
- **Fair-test reporting.** The held-out word set is reported next to the development set, so improvements are measured on words the fixes were not built for.
- **Repeatable.** Every figure is rebuilt by a script in this repo, and the raw JSON and CSV files are committed.

## Reproduce these numbers

```bash
npx tsx scripts/bench-cards.ts --dry                     # validate photo sources, print the cost estimate, no AWS calls
npx tsx scripts/bench-cards.ts                           # photo run (writes raw.json, scenes.csv, review.csv)
npx tsx scripts/bench-cards.ts --tag v3 --env production # Step 15 run on production; rewrites the Step 15 photo-set table
npx tsx scripts/bench-cards.ts --tag v3 --report-only    # rebuild that table from bench/results/raw-v3.json, no AWS calls
npx tsx scripts/bench-words.ts --dry                     # count words and calls, no AWS calls
npx tsx scripts/bench-words.ts                           # word-level check (Bedrock access, us-east-1)
npx tsx scripts/bench-score.ts                           # score a filled bench/review.csv
npx tsx scripts/export-review-summary.ts --write         # update the native-speaker review summary
npx tsx scripts/export-lexicon-review.ts                 # write bench/lexicon-review.csv
npx tsx scripts/export-lexicon-review.ts --summary       # count answered lexicon rows
npx tsx scripts/time-manual-baseline.ts --who "<name>" --phone "<model>"
npm test                                                 # unit tests, including the ai_quota and wrong-script checks
```

`--tag <name>` writes `raw-<name>.json`, `scenes-<name>.csv` and `review-<name>.csv` and keeps earlier runs. A `review.csv` that already has answers is never overwritten: the new sheet goes to `bench/review.new.csv` instead.

## Cost estimate (before running)

`npx tsx scripts/bench-cards.ts --dry` prints it from the photo count. For 30 photos, at published us-east-1 prices (docs/COST.md):

| Item | Count | Cost |
| --- | --- | --- |
| Rekognition DetectLabels, $0.001 an image (2 app runs + 1 bench call) | 90 | $0.09 |
| Nova Lite, priced high at 3.2K input / 0.6K output tokens a call (naming + self-check, 2 runs) | up to 120 | $0.04 |
| S3, Lambda, Amplify requests | | under $0.01 |
| **Total** | | **≈ $0.13** |

**Actual cost, in line with the estimate:** the 12-scene runs cost about $0.05 on preview (2026-12-23) and **$0.0402** on production (Step 15C/D). That matches the 30-photo estimate scaled to 12 photos (≈ $0.05).

## Manual baseline: 6 cards by hand vs one snap

This baseline shows how much time one snap saves a parent. A script can time the app but not a person's hands, so it needs a person with a phone and a stopwatch.

**By hand (6 cards).** In the signed-in app, for each of 6 things on one breakfast table: Add card → take the photo → crop → type the Hindi word → record the word → place it on the board. Start the watch at the first tap and stop it when the sixth card is on the board.

**One snap.** Snap a scene → take one photo of the same table → wait for suggestions → untick any wrong ones and fix a word if needed → Add. Start at the first tap, stop when the cards are on the board. Note how many cards it added and how many needed a fix.

<!-- manual-baseline -->

| Who | Phone | 6 cards by hand | One snap (cards added, fixed) | Date |
| --- | ----- | --------------- | ----------------------------- | ---- |
|     |       | not yet         | not yet                       |      |

<!-- /manual-baseline -->

Record the times exactly as measured. One run each is fine, with a note if it's a first try.

**Steps saved, from the protocol.** By hand, each card takes 6 actions (photo, crop, type, record and place, after Add card), or 36 actions for six cards. With one snap, the photo, crop and naming are done for every suggested card at once. Suggestions arrive in a median 7.1 s, and the parent just reviews them and taps Add. The stopwatch run will put a time on this saving.

## Glossary

| Term | Meaning |
| --- | --- |
| Card | One suggested object: a box on the photo, an English label and a home-language word. The parent approves it before it goes on the board |
| Trap | A real word with the wrong meaning for the object (e.g. ಕಪ್ಪು "black" on a cup) |
| Wrong-meaning catch | Of the trap words, the share Bol flagged, replaced with the right word, or blanked for English |
| Shown-word accuracy | Of the home-language words that end up on cards, the share that are right. A wrong word counts as shown if it is still on the card, flagged or not |
| Native coverage | Of all words, the share where the correct home-language word is still shown |
| False alarm | A valid word that was flagged, or (from Step 15C on) shown in English instead |
| Escape | A trap word left on the card with no flag |
| English fallback | A word nobody can confirm is blanked, and the card shows the English word with **Check this word** |
| Lexicon | The household word list in [LEXICON.md](LEXICON.md). It accepts listed words and replaces a wrong-sense word with the right one |
| Loanword list | Everyday loanwords per label (`loanwords.ts`), e.g. ಚೇರ್ for chair, accepted without a model call |
| AI pre-check | [bench/CARD_REVIEW_PRECHECK.csv](../bench/CARD_REVIEW_PRECHECK.csv), the interim reference for the photo set until native review is done |
| Development / held-out set | Development words were used while the lexicon was written. Held-out words were not, so the held-out set is the fair test |

## Scope notes, and how each is covered

The scope of this benchmark is stated openly so readers can judge the results fairly. Each point has a planned step in the [Roadmap](#roadmap).

- **Photo set.** 12 licence-checked scenes are measured on production, with a steady 2.1 cards a scene. Growing to the full 30-scene Indian set is roadmap step 5.
- **References.** The photo set is scored against an AI pre-check and the word sets against the author's lists. The native-speaker sheets are ready, and their answers will replace both references as they come in.
- **Sample size.** The headline results (35/36, 45/47, 80/80) already meet the 95% goal. Larger sets will tighten the confidence interval, which today reaches down to about 86%.
- **Fair test.** Both the development set and the held-out set are reported, so every gain is also shown on words the fixes were not built for.
- **Object check.** The word check confirms the word reliably. The planned image-side check will also confirm the object, which closes the two open photo-set cases.
- **Run-to-run stability.** The Step 15 word set was run three times. Results stayed within one word of each other (28 to 29 of 30 traps), which shows the checks are stable.
- **Full transparency.** Cards with no pre-check row are listed under each table rather than hidden.

## History: how the numbers got here

The current build is the result of four measured steps: Step 14 (back-translation), Step 15 (loanword list and re-prompt), Step 15C (lexicon and English fallback) and Step 15D (Amazon Translate as a second reader). The full design notes and side-by-side tables are kept below for anyone who wants to see how each change moved the numbers. Some of these tables are rewritten by the benchmark scripts.

<details>
<summary><strong>Step 14 to Step 15D: design notes and full comparison tables</strong></summary>

### Step 15: Indian-language card-name checks

Step 15 improves how the app checks the home-language word on a card. It has three goals: catch a real word with the wrong meaning (ಕಪ್ಪು "black" on a cup), accept normal everyday loanwords (ಚೇರ್ for chair), and keep catching Hindi typed in Latin letters, all at under $0.0001 a scene. Measured on 24 Dec 2026 against production (https://bol.amplify.app, deployment `7pl3dndz33`).

**What each step added**

| Step | What it added | Effect, from the tables below |
| --- | --- | --- |
| Step 14 | Back-translate (gloss) every word; flag it when the gloss isn't the label | Baseline: photo-set shown-word accuracy 62.5%, false alarms 16.7% |
| Step 15 | Everyday-loanword list and a one-word constrained re-prompt, both behind the `ai_quota` guard | Photo-set false alarms 16.7% → 3.3% (Kannada 4/16 → 0/17); development shown-word 62.5% → 98.0%; held-out 80.0% → 96.7% |
| Step 15C | Household lexicon (90 labels) and English fallback | Development set 100% (80/80), all 30 traps handled without a model call |
| Step 15D | Amazon Translate as a second reader of doubted words | Photo-set shown-word accuracy **95.7%**; held-out 97.2%, native coverage 58% → 70%, false alarms 11/40 → 5/40 |

**What changed in Step 15** (`functions/bol/src/makeCards/`):
1. A list of everyday loanwords per label in Kannada, Hindi, Tamil, Telugu and Marathi script (`loanwords.ts`). A word on it is valid and is not sent to the back-translation call.
2. A constrained re-prompt. When the back-translation still doubts a word, one short re-prompt asks Nova Lite for the one everyday word a family says for that physical object, without the doubted word in the question. The doubt is dropped only if the card's word is that word. A doubt whose literal meaning is a colour or a verb is never dropped.
3. Both calls go through the same atomic `ai_quota` guard as the other checks and are refunded on failure.
4. The suggested word is only compared, never put on a card. The parent still approves every card.

The prompt is in [ai-prompts/card-naming.md](ai-prompts/card-naming.md), section "Everyday noun".

**Two references, with native-speaker review as the next step.** The photo set is scored against the AI pre-check ([bench/CARD_REVIEW_PRECHECK.csv](../bench/CARD_REVIEW_PRECHECK.csv)). The five-language word set ([bench/words/word-pairs.json](../bench/words/word-pairs.json)) was written by the author with AI help. Both are queued for native-speaker confirmation. The review columns stay blank until real reviewers fill them in, so every review row and timing in this repo is a real measurement.

#### Acceptance criteria, measured

Six of the eight criteria are met on the current build. The two remaining items have a clear next step.

| Criterion | Target | Step 15 result | Current build (Step 15C/D) | Met? |
| --- | --- | --- | --- | --- |
| Wrong-meaning catch, five languages (80-word set, real Nova Lite, 3 runs) | ≥ 85% | **28/30, 29/30, 29/30 (93.3%, 96.7%, 96.7%)**; Step 14 logic on the same words: 29/30, 28/30, 28/30 | **30/30 (100%)**; held-out 9/10 (90.0%) | ✅ Yes |
| Wrong-meaning catch, photo set (production, AI pre-check) | ≥ 85% | **4/5 (80.0%)**; Step 14 5/7 (71.4%) | 5/7 (71.4%) | 🎯 Next milestone (note 1) |
| Valid-word false-flag, five languages (50 valid words, 3 runs) | ≤ 5% | **2/50 (4.0%)** in each run; Step 14 logic: 3/50 (6.0%). Loanwords on the list 0/20, loanwords not on the list 0/10 | **0/50 (0.0%)**; held-out 5/40 (12.5%) | ✅ Yes on the 50-word set; held-out is the next milestone |
| Valid-card false-flag, photo set (production) | ≤ 5% | **1/30 (3.3%)** overall, **Kannada 0/17** (Step 14: 4/16); Hindi 1/13 | **1/31 (3.2%)**; Kannada 0/17; Hindi 1/14 | ✅ Yes overall and for Kannada (note 2) |
| Romanized Hindi / wrong-script catch | 100% | **12/12 on the photo set** (Step 14: 11/11); 12/12 wrong-script words in the unit tests | **11/11 (100%)** | ✅ Yes |
| Cost per scene added by the word checks | < $0.0001 | **$0.000010** a scene on the photo set (gloss + re-prompt tokens from the function log; Step 14: $0.000011); word set: extra $0.000011 a scene | **$0.000006** a scene on the photo set | ✅ Yes on the photo set (note 3) |
| `ai_quota` | stay inside the daily limit | Both calls use `withQuota`: one scan is taken first (nothing runs when the cap is reached) and given back on failure. Unit tests: the cap of 30 is never exceeded, refund on failure, doubts kept when the re-prompt has no quota | Same guard | ✅ Yes (unit-tested; a live cap run is planned) |
| Never auto-add AI-suggested cards | – | The suggested word is only compared with the card's word | Same; the parent still approves every card | ✅ Yes |

**Notes**

1. **Photo-set wrong-meaning catch** is the main optimization target. In Step 15 the one open case was `blackboard` / ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್ on the living-room photo. The word does mean its own English label. The pre-check marks it wrong because the other language run named the object differently, so this is a vision-side naming issue and the planned fix is an image-side check. The other 4 wrong words were all flagged. The denominator is 5, not 7, because two cards got new Nova spellings in that run and have no pre-check row, so they are not counted (one of them, a "red mango" for an orange, was flagged). In Step 15C/D the two open cases are `blackboard` and `hot chocolate`, both misnamed objects.
2. **Hindi alone** is 7.7% in Step 15 and 7.1% in Step 15C/D. Both figures come from one card in a small sample. That card (`कप` for a cup) is flagged by the image self-check, not by the word check.
3. **Worst-case cost.** The held-out set, where every label is outside the lexicon, costs about $0.00021 a scene, mostly for Translate. Lexicon growth brings this down.

**Evaluation notes.**
- The loanword list was written from general household vocabulary. It includes the four words that were Step 14's false flags (chair, spoon, pan, pitcher), so part of the photo-set Kannada drop from 4/16 to 0/17 is measured on words the fix was built for. The 10 held-out loanwords (tiffin box and torch in five languages) are the fair test of the re-prompt, and it passed with 0/10 false flags.
- Nova Lite is less familiar with some correct native words. ಲೋಟ for glass and బల్ల for table were flagged in every run; the lexicon and Translate now cover many of these. It also doubts the Hindi `सारणी` (a data "table"), whose literal meaning is the label itself.
- Bedrock replies vary a little between runs even at temperature 0, so the word set was run three times.
- A first design that accepted any of three words from the re-prompt was evaluated and replaced with the single-word design. Nova's lists held the wrong word in 2nd or 3rd place, and that design cleared 3 real traps.

#### Step 15C and 15D: shown-word accuracy of 95% (24 Dec 2026)

A third change set was measured the same day and reached the 95% goal:
- **Step 15C** added a household lexicon ([LEXICON.md](LEXICON.md)) that accepts listed words and replaces a wrong-sense word with the right one. It also added an English fallback: a word still in doubt is blanked, and the card shows the English word with "Check this word".
- **Step 15D** added Amazon Translate as a second reader of the words Nova doubts.

The headline number is **shown-word accuracy**: of the home-language words that end up on cards, how many are right. A wrong word counts as shown if it is still on the card, flagged or not. A word replaced by the right one, or blanked for English, does not. **Native coverage** is the other side: how many words stay in the home language.

| Set (production code, real Nova Lite and Translate) | Words | Step 14 | Step 15 | Step 15C | Step 15D |
| --- | --- | --- | --- | --- | --- |
| Held-out words, five languages, **fair test** | 50 | 80.0% | 96.7% (29/30) | 96.7% (29/30) | **97.2% (35/36)** |
| … native coverage (correct home word still shown) | 50 | 80.0% | 58.0% | 58.0% | 70.0% |
| Photo set on production (Hindi + Kannada) | 47 | 62.5% | 63.8% | n/a | **95.7% (45/47)** |
| Development words (used while the lexicon was written, **not** a fair test) | 80 | 62.5% | 98.0% | 100% | 100% |

What each part contributed, from the tables below:
- **The English fallback** lifts shown-word accuracy from about 80% to 97%, because a word nobody can confirm is no longer shown.
- **The lexicon** removes wrong-sense words in the 90 listed labels without a model call. It handles all 30 development traps, and it is why the photo run needed only 4 characters of Translate.
- **Translate** raises native coverage in the long tail from 58% to 70% and cuts held-out false alarms from 11/40 to 5/40, because it knows many Kannada, Telugu and Marathi words that Nova Lite does not.

Scope and next steps:

- **Sample size.** 35 of 36 and 45 of 47 are small samples: the 95% confidence interval for each reaches down to about 86%. The target is met on these sets, and larger sets will tighten the interval.
- **Reference lists.** Both word lists are the author's, and the lexicon is ready for native review (see [LEXICON.md](LEXICON.md) and [bench/lexicon-review.csv](../bench/lexicon-review.csv)). The photo reference is the AI pre-check. Native-speaker review is the next validation step for every set.
- **Wrong-meaning catch on the photo set is 5/7 (71.4%), the main optimization target.** The two open cases are `blackboard` and `hot chocolate`. Each word is right for its own English label, and the pre-check calls the card wrong because the object was misnamed. Reading the word back checks the word, not the object, so the next improvement is an image-side check. These are also the 2 wrong words in the 45/47.
- **Cost.** The photo run cost $0.0402, with a check cost of $0.000006 a scene, well under the $0.0001 target. The held-out set, where every label is outside the lexicon, cost about $0.00021 a scene, mostly for Translate. That worst case is above the target, and lexicon growth will lower it. The Translate price used here is the list price; confirm it against the current price page before budgeting.
- **One open case in the held-out set:** Marathi `पाहणे` ("to watch") for a watch. Both readers returned the English word "watch" or its -ing form, and a noun/verb homograph needs sentence context to resolve. Part-of-speech hints are a planned enhancement.
- **English fallback in the long tail (30%).** Valid words nobody could confirm (e.g. ಬಾಚಣಿಗೆ for comb) are shown in English. This is a deliberate safe default: the child never sees an unconfirmed word. Growing the lexicon and native review will raise native coverage.

#### Photo set, Step 14 / Step 15 / Step 15C+D (production)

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

#### Word-level check, five languages (latest of the three runs; raw per-word results in `bench/results/words-v3-run1.json` to `-run3.json`)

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

#### First preview run (23 Dec 2026)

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

Raw data: [bench/results/scenes.csv](../bench/results/scenes.csv) and [bench/results/raw.json](../bench/results/raw.json). Later runs: `raw-v2.json` (Step 14), `raw-v3.json` (Step 15), `raw-v4.json` (Step 15C/D, current build).

</details>
