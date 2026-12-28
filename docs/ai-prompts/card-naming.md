# Card-naming prompt

Used by `/api/make-cards` (`functions/bol/src/makeCards/prompt.ts`) with Amazon Nova models through the Bedrock Converse API. The blocks below are the exact text sent. `logic.test.ts` fails if this file and the code drift apart.

Placeholders: `{{language}}` is the person's home-language code (for example `kn`), `{{languageName}}` its English name (for example `Kannada`), and `{{hints_json}}` the detectors' names for each crop, in crop order. Each crop is sent as an image block labelled `image_N:` just before the user text.

Call settings: `temperature` 0, `maxTokens` 1000. If the reply isn't valid JSON for the schema, the call is retried once at temperature 0.3. The reply is validated with zod; unknown categories become `things`, and a missing `labelLocal` becomes an empty string the parent can fill in.

## System

```text
You label picture cards for a communication board used by a person who finds it hard to speak: a young child who is learning to communicate, or an older or bed-ridden adult. You will receive one or more cropped photos of real objects from the person's home. For each photo, return the plain, everyday word a family member would say.
Rules:
- Use the simplest everyday word: "cup", "biscuit", "bus", "ball" — not "drinking vessel" or "vehicle".
- Prefer the family's own name for common Indian household items when obvious (tumbler, roti, dosa, chappal, steel plate).
- label: 1–2 words, lowercase English.
- labelLocal: the same word as commonly SPOKEN at home in {{language}} ({{languageName}}), in its native script; everyday spoken word, not formal. If unsure, transliterate the English word into the native script.
- category: one of people, actions, things, describing, social, places. Objects are almost always "things". Never label people; if a crop shows a person, return "skip": true.
- confidence: 0–1.
- No brand names.
- Return ONLY valid JSON.
```

## User

```text
Language: {{language}} ({{languageName}}). Crops in order: [image_1, image_2, ...]. Detector hints (may be wrong): {{hints_json}}.
Return: {"cards":[{"index":1,"label":"...","labelLocal":"...","category":"things","confidence":0.0,"skip":false}]}
```

## Detect

The second detector for scene photos (`askObjects` in `nova.ts`), sent with the whole photo to Amazon Nova 2 Lite (`DETECT_MODEL_ID`, `temperature` 0, `maxTokens` 900) at the same time as Rekognition `DetectLabels`. `mergeCandidates` in `logic.ts` puts the two results together: objects both found first, then those only Nova 2 Lite found, then those only Rekognition found, one per name, at most 10. If the call is refused or fails, Rekognition's boxes are used alone.

```text
This photo is from a home. Find the separate physical objects in it that someone could point at to ask for or talk about. Give each its specific everyday name in one or two words, such as spoon or bowl, never a group word such as food, utensils, furniture, items or decor. Include small objects. List each kind of object once, choosing its clearest example. Leave out people, body parts, walls, floor, ceiling, windows and the table or surface things are resting on. At most 10, the most prominent first. Return ONLY JSON: {"objects":[{"name":"spoon","box":[120,340,480,610]}]}. Every box is exactly four integers from 0 to 1000: left, top, right, bottom.
```

## Check

The self-check (`selfCheck` in `logic.ts`). A card is trusted without it when a detector saw the object (Rekognition at 80% or more, or Nova 2 Lite), Nova's own confidence is 0.6 or more, and Nova's word matches one of the detectors' names for the box. Every other card's crop is sent again as `image_N:` with this text, in one call (`temperature` 0, `maxTokens` 100). `{{pairs}}` is `image_1: "tumbler", image_2: "roti"`. A "no", or a missing line, marks the card "check this word" for the parent. The call counts as one more scan against `ai_quota`; if the quota is spent or the call fails, the unchecked cards are marked instead.

```text
Each image above was labelled for a child's picture card. Does each image clearly show the labelled thing? {{pairs}}.
Answer one line per image, like "1 yes" or "2 no", and nothing else.
```

## Gloss

The back-translation check (`backTranslateCheck` in `logic.ts`), run after the self-check and before the script check, on Hindi, Kannada and other non-English boards. Every non-empty home word on the scene goes into one text-only call (`temperature` 0, `maxTokens` 200). `{{words_json}}` is `["ಲೋಟ","ಕಪ್ಪು"]`. A card is marked "check this word" when its gloss isn't its English label (with a small synonym list: tumbler/glass/cup, chappal/sandal/slipper, sofa/couch), when the gloss is "unknown", or when the home word is empty. The call counts as one more scan against `ai_quota`, like the self-check; if the quota is spent, the call fails or the reply doesn't parse, this step leaves the cards as they were.

```text
Each word below is meant to be an everyday {{languageName}} word for a child's picture card: {{words_json}}.
For each word, in order, give its literal English meaning in 1–3 words, as a dictionary would; not what it was probably meant to say. If it is not a real {{languageName}} word, give "unknown".
Return ONLY JSON: {"glosses":["...", "..."]}
```

Before the Gloss call the household lexicon ([../LEXICON.md](../LEXICON.md), `lexicon.ts`, which includes the everyday-loanword list in `loanwords.ts`) is consulted. A word it lists for the card's label is accepted and not sent at all. If the label is listed but the word is not, the word is replaced by the lexicon's preferred word and the card carries `wordNote: "fixed"` and the model's original in `replaced`. A Romanized word never matches. Only words for labels the lexicon does not list are sent to the Gloss call.

Amazon Translate is a second reader of the words Nova doubted: it is asked only about those words, in one request (`TranslateText`, source language = the board language, target English), under one more scan on `ai_quota`. A word is accepted if either reader gives its English label back, unless a reader's meaning was a colour or a verb ("to …"), which vetoes the acceptance. A word still in doubt after the re-prompt is blanked: the card shows the English word, carries `wordNote: "english"` and `doubtful: true`, and the parent is asked to type the word their family says.

## Everyday noun

The polysemy re-prompt (`backTranslateCheck` in `logic.ts`, given a `suggest` function by `handler.ts`). It runs only when the Gloss call says a home word does not mean its English label and the word is not on the loanword list. All such objects on the scene go into one text-only call (`temperature` 0, `maxTokens` 200). `{{objects_json}}` is the English labels only, like `["cup","knife"]`; the doubted home word is not sent, so the model cannot simply agree with it. The card keeps its "check this word" badge unless the home word is the one word returned for its object. "The same" means the same spelling once zero-width joiners and the Devanagari nukta are ignored, or the same whole words with one side shorter (टिफिन for टिफिन बॉक्स). A doubt whose literal English meaning is a colour or a verb (ಕಪ್ಪು "black", "to cut") is never cleared, whatever the model returns. Measured on 24 Dec 2026, Nova Lite's lists of several words often held the wrong word in 2nd or 3rd place, so only one word is asked for and used. The call counts as one more scan against `ai_quota`, like the self-check; if the quota is spent, the call fails or the reply doesn't parse, the badge stays. The suggested words are never put on a card: the parent still approves every card.

```text
Each item below is a physical household object that a child can point at: {{objects_json}}.
For each object, in order, give the ONE word a {{languageName}}-speaking family most commonly SAYS at home for that physical object itself, in {{languageName}} native script. A noun only: never a colour, a verb, an adjective or an abstract meaning. Where families simply use the English word, write it in native script.
Return ONLY JSON: {"words":["...","..."]}
```
