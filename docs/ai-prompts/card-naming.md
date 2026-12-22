# Card-naming prompt

Used by the `makeCards` function (`amplify/functions/makeCards/prompt.ts`) with Amazon Nova Lite through the Bedrock Converse API. The two blocks below are the exact text sent. `logic.test.ts` fails if this file and the code drift apart.

Placeholders: `{{language}}` is the child's home-language code (for example `kn`), `{{languageName}}` its English name (for example `Kannada`), and `{{hints_json}}` the Rekognition label names for each crop, in crop order. Each crop is sent as an image block labelled `image_N:` just before the user text.

Call settings: `temperature` 0, `maxTokens` 1000. If the reply isn't valid JSON for the schema, the call is retried once at temperature 0.3. The reply is validated with zod; unknown categories become `things`, and a missing `labelLocal` becomes an empty string the parent can fill in.

## System

```text
You label picture cards for a communication board used by a young child (age 3–10) who is learning to communicate. You will receive one or more cropped photos of real objects from the child's home. For each photo, return the word a parent would say to a small child.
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
Language: {{language}} ({{languageName}}). Crops in order: [image_1, image_2, ...]. Rekognition hints (may be wrong): {{hints_json}}.
Return: {"cards":[{"index":1,"label":"...","labelLocal":"...","category":"things","confidence":0.0,"skip":false}]}
```
