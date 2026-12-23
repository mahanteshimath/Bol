# Self-check v2: back-translation, measured

**The reference labels are an AI pre-check (`bench/CARD_REVIEW_PRECHECK.csv`), not a native-speaker review.** Native-speaker columns in `bench/review.csv` and `bench/review-v2.csv` are left empty on purpose. Treat every "wrong" and "correct" below as "wrong/correct according to the AI pre-check".

- **Before:** the 12 CC0 scenes in `bench/photos/cc0/`, run on 23 Dec 2026 (`f19bb85`, `bench/results/raw.json`). Checks were selfCheck → checkScript.
- **After:** the same 12 scenes, run against preview deployment `batzp9wyj1` on 23 Dec 2026 (`bench/results/raw-v2.json`, `bench/review-v2.csv`). Checks are selfCheck → backTranslateCheck → checkScript.
- Both runs used `scripts/bench-cards.ts` (one Hindi board and one Kannada board per photo, self-check included). The after run used `--tag v2`.

## Results

| Language | Run    | Cards | Wrong-script flagged | Wrong-meaning flagged | False flags on correct cards | Avg cards/photo | Avg s/photo | Extra cost/scene |
| -------- | ------ | ----: | -------------------: | --------------------: | ---------------------------: | --------------: | ----------: | ---------------: |
| Hindi    | before |    25 |             11 of 11 |                0 of 0 |                      1 of 14 |            2.08 |         7.2 |               $0 |
| Hindi    | after  |    25 |             11 of 11 |                0 of 0 |                      1 of 14 |            2.08 |         7.6 |        $0.000011 |
| Kannada  | before |    24 |               0 of 0 |            **0 of 7** |                      0 of 17 |            2.00 |         3.0 |               $0 |
| Kannada  | after  |    24 |               0 of 0 |            **5 of 7** |                  **4 of 16** |            2.00 |         3.4 |        $0.000011 |

How each column is counted:

- **Wrong-script:** the home word has a letter outside the board's script (checked in code, no reference needed).
- **Wrong-meaning / correct:** a card is matched to a pre-check row by photo and home word (zero-width joiners ignored); a word equal to the pre-check's suggested correction counts as correct. "Wrong-meaning" is a pre-check `n` in the right script. Cards whose word has no pre-check row aren't counted: 1 Hindi (`sambug` for orange, flagged by the script check) and 1 Kannada (ಕಪ್ಪು for the cup on study-desk-2; flagged; the pre-check says ಕಪ್ಪು means "black" on another photo, but this card has no row of its own).
- **Avg s/photo:** Hindi is upload + make-cards; Kannada is make-cards on the already-uploaded photo.
- **Extra cost/scene:** the back-translation call, from the function's own log: 25 calls averaged 92 input and 23 output tokens; at Nova Lite's $0.00006/1K in and $0.00024/1K out that is $0.000011 a scene. It also takes one scan from the parent's `ai_quota` (30 a day), the same as the self-check, so the AWS bill can't grow beyond the cap.

## What was caught and missed (Kannada)

- **Caught (5):** cup/ಕಪ್ಪು ("black"), knife/ಮಚ್ಚೆ ("scar"), scissors/ಕತ್ತರಿಸು ("cut"), orange/ಕೆಂಪು ಹಣ್ಣು ("red fruit"), banana/ಬಾನಾನ ("unknown").
- **Missed (2):** hot chocolate/ಹಾಟ್ ಚಾಕೋಲೇಟ್ and blackboard/ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್. In both, the Kannada word does mean the card's own English label. The pre-check marks them wrong because the Hindi run named the same objects "coffee" and "sofa". That is a vision mistake, not a translation one, and back-translation can't see it.
- **Not a card:** the pre-check's 8th failure, chappal with no Kannada word, was a Hindi-only box; the Kannada run made no card for it in either run, so there is nothing to flag.
- **False flags (4):** pitcher/ಪಿಚರ್ (Nova glossed it "picture"), pan/ಪ್ಯಾನ್ ("pen"), chair/ಚೇರ್ and spoon/ಸ್ಪೂನ್ ("unknown" when sent on their own). All four are English loanwords in Kannada script, which the naming prompt allows. A gloss prompt that said loanwords count gave the same answers, so it was not shipped. These cards now ask the parent to check a word that is fine.

## First deploy, before a matching fix

The first v2 run (deployment `advdy6addj`) caught 6 of 7 with 5 of 17 false flags. Nova glossed ಹ್ಯಾಂಡ್‌ಬ್ಯಾಗ್ as "hand bag" and ಬ್ಲ್ಯಾಕ್‌ಬೋರ್ಡ್ as "black board", which did not match "handbag" and "blackboard". `sameThing()` now also compares the words with their spaces removed. That fixed the handbag false flag, and it also un-flagged blackboard, which the pre-check counts as wrong (see "Missed" above). The table above is from the fixed deployment.
