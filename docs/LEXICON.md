# Household lexicon

`functions/bol/src/makeCards/lexicon.ts` holds the home word each board language uses for about 90 English household labels (counting alternate names such as phone / mobile phone) (cup, chair, table, bed, banana, slipper, bus, cat, and so on), in Kannada, Hindi, Tamil, Telugu and Marathi script. It is the first check on every suggested card.

| What the lexicon finds                                   | What Bol does                                                                                                                                                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The card's word is one of the words listed for its label | Accepts it. No Nova call.                                                                                                                                                                                                                                    |
| The label is listed, the card's word is not              | Replaces it with the preferred word (the first one listed) and tells the parent ("Bol changed X to the usual … word"). A wrong-sense word such as ಕಪ್ಪು "black" on a cup never reaches the card.                                                              |
| The label is not listed                                  | Nova reads the word back into English; if Nova doubts it, Amazon Translate reads it too and either may accept it; then one re-prompt asks for the everyday word; a word still in doubt is blanked and the card shows the English word with "Check this word" |

Every suggestion still goes to the parent, who approves, edits or unticks it. Nothing is added to a board automatically.

## Status: not reviewed by native speakers

The entries were written by the author with AI help. Amazon Translate and Nova read-backs were used to find mistakes, never as the source of an entry. Single-word machine translation was tested and rejected as the source: it returns the chart sense of "table" (तालिका, పట్టిక, सारणी), the material for "glass", formal words for "phone", and case-inflected forms (see [BENCHMARK.md](BENCHMARK.md)).

To have it reviewed: `npx tsx scripts/export-lexicon-review.ts` writes [bench/lexicon-review.csv](../bench/lexicon-review.csv), one row per label and language with empty review columns. After it is filled in, `npx tsx scripts/export-lexicon-review.ts --summary` counts the answers (it prints "Pending human review in bench/lexicon-review.csv" until then), and wrong entries are fixed in `lexicon.ts`.

## Adding a label

Add one line to `ENTRIES` in `lexicon.ts`: the English labels it covers, then the words per language, **preferred word first**. Rules: an everyday spoken noun for the physical object, never a colour, a verb or a chart sense; native script only; a regional or loanword variant goes after the preferred word. A label must be listed for all five languages (a test checks it). Labels in `bench/words/heldout-pairs.json` (umbrella, comb, key, lamp, mirror, watch, pillow, blanket) are kept out on purpose so the benchmark has a fair held-out set.

## Scope and next steps

- A multi-word label is matched by its whole name first, then its last word ("water bottle" accepts a bottle word). Only a whole-name match can replace a word, so "apple juice" is never turned into "juice".
- A noun that is also a verb in English ("watch") is resolved best with sentence context. The one open case in the held-out set (Marathi पाहणे) is the target for part-of-speech hints.
- Labels outside the lexicon depend on how well Nova Lite and Amazon Translate know the word. In the held-out set 30% of valid words in Kannada, Telugu, Tamil and Marathi fell back to English, a safe default. Growing the lexicon and native review will raise native coverage.

## Changes

- **24 Dec 2026, from the AI-assisted linguistic review** ([bench/review-v4-ai-linguistic.csv](../bench/review-v4-ai-linguistic.csv)): added `plant` / `house plant` / `potted plant` in all five languages, with ಗಿಡ preferred in Kannada and ಸಸ್ಯ still accepted. Also added ಹೂಜಿ for pitcher and Hindi तवा for pan. Still awaiting native-speaker review, like every entry.
