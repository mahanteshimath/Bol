# Snap a scene: accuracy benchmark

How often does one photo of a real Indian home turn into the right cards, named correctly in Hindi and Kannada? And does the self-check catch the wrong ones? This page answers that with multi-object home scenes and native-speaker review. The target was 30 Indian scenes; 12 CC0 scenes are committed so far (see below). Every number here comes from a script in this repo and a CSV you can open.

## Status

| Step                                                                                                         | State                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Photo set: **12 CC0 scenes so far** (target 30; only 1 is Indian; no bathroom, toy corner or puja shelf yet) | [bench/SOURCES.md](../bench/SOURCES.md)                                                                                                           |
| Run against the live API (`scripts/bench-cards.ts`)                                                          | **Done (2026-12-23) on 12 CC0 scenes** against preview (`≈ $0.05`). 25 cards suggested, 0 errors, median 6.4 s / p90 9.4 s.                       |
| Native-speaker review (`bench/review.csv`)                                                                   | **Ready for review** — 25 rows with empty review columns in [bench/review.csv](../bench/review.csv). Run `npx tsx scripts/bench-score.ts` after. |
| Manual baseline (6 cards by hand vs one snap)                                                                | Protocol below; **times not recorded yet**                                                                                                        |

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
| Measure | Result |
|---|---|
| Scenes run | 12 |
| Cards suggested | 25 (2.1 a scene) |
| Object correct | not reviewed yet |
| Hindi name correct | not reviewed yet |
| Kannada name correct | not reviewed yet |
| Self-check on wrong Hindi cards | not reviewed yet |
| Self-check on wrong Kannada cards | not reviewed yet |
| Seconds, upload to suggestions | median 6.4, p90 9.4 |

Scored 2026-12-23 by `scripts/bench-score.ts`.
<!-- /score -->

Raw data: [bench/results/scenes.csv](../bench/results/scenes.csv) (one row per scene: labels Rekognition found, cards, names, flags, seconds), [bench/results/raw.json](../bench/results/raw.json), and the review sheet [bench/review.csv](../bench/review.csv).

## Manual baseline: 6 cards by hand vs one snap

A script can time the app but not a person's hands, so this needs a person with a phone and a stopwatch.

**By hand (6 cards).** In the signed-in app, for each of 6 things on one breakfast table: Add card → take the photo → crop → type the Hindi word → record the word → place it on the board. Start the watch at the first tap and stop it when the sixth card is on the board.

**One snap.** Snap a scene → take one photo of the same table → wait for suggestions → untick any wrong ones and fix a word if needed → Add. Start at the first tap, stop when the cards are on the board. Note how many cards it added and how many needed a fix.

| Who | Phone | 6 cards by hand | One snap (cards added, fixed) | Date |
| --- | ----- | --------------- | ----------------------------- | ---- |
|     |       | not yet         | not yet                       |      |

Record the times exactly as measured; one run each is fine, with a note if it's a first try.
