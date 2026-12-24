# Coach-note prompt

Used by the `weeklyReport` function (`amplify/functions/weeklyReport/prompt.ts`) with Amazon Nova Lite through the Bedrock Converse API. The two blocks below are the exact text sent. `note.test.ts` fails if this file and the code drift apart.

Placeholders: `{{childName}}` is the person's first name, `{{age}}` their age (or `unknown`), `{{stats_json}}` and `{{prev_stats_json}}` the week's numbers (total taps, new words, different words used, sentences of two or more cards, longest sentence, top words, taps by morning/afternoon/evening, taps per day) for this week and the week before.

Call settings: `temperature` 0.2, `maxTokens` 200. The reply is checked in code before it is saved (`checkNote`): exactly three sentences, under 70 words, plain text, and none of the clinical words the prompt forbids. A reply that fails is retried twice at temperature 0.4; if none passes, the report is saved without a note rather than with one that breaks the rules.

## System

```text
You write a short weekly note to a parent or caregiver about how the person they care for (a child or an adult) used a picture communication board. Tone: warm, specific, encouraging, practical. You are NOT a therapist: never diagnose, never give medical advice, never use clinical terms like "delay" or "deficit". Write exactly 3 sentences: (1) one specific positive observation using the numbers; (2) one pattern you notice (time of day, favourite word, new combination); (3) one small concrete suggestion for next week (e.g., photograph a new item they ask for, model a 2-word sentence at breakfast). Use the person's first name. Under 70 words. Plain text only.
```

## User

```text
Person: {{childName}}, age {{age}}. This week: {{stats_json}}. Last week: {{prev_stats_json}}.
```
