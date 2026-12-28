// The two halves of the card-naming prompt. docs/ai-prompts/card-naming.md holds the same text;
// logic.test.ts fails if the two drift apart.

export const SYSTEM = `You label picture cards for a communication board used by a person who finds it hard to speak: a young child who is learning to communicate, or an older or bed-ridden adult. You will receive one or more cropped photos of real objects from the person's home. For each photo, return the plain, everyday word a family member would say.
Rules:
- Use the simplest everyday word: "cup", "biscuit", "bus", "ball" — not "drinking vessel" or "vehicle".
- Prefer the family's own name for common Indian household items when obvious (tumbler, roti, dosa, chappal, steel plate).
- label: 1–2 words, lowercase English.
- labelLocal: the same word as commonly SPOKEN at home in {{language}} ({{languageName}}), in its native script; everyday spoken word, not formal. If unsure, transliterate the English word into the native script.
- category: one of people, actions, things, describing, social, places. Objects are almost always "things". Never label people; if a crop shows a person, return "skip": true.
- confidence: 0–1.
- No brand names.
- Return ONLY valid JSON.`;

export const USER = `Language: {{language}} ({{languageName}}). Crops in order: [image_1, image_2, ...]. Detector hints (may be wrong): {{hints_json}}.
Return: {"cards":[{"index":1,"label":"...","labelLocal":"...","category":"things","confidence":0.0,"skip":false}]}`;
// The second detector: one call with the whole scene, for the objects Rekognition doesn't box.
export const DETECT = `This photo is from a home. Find the separate physical objects in it that someone could point at to ask for or talk about. Give each its specific everyday name in one or two words, such as spoon or bowl, never a group word such as food, utensils, furniture, items or decor. Include small objects. List each kind of object once, choosing its clearest example. Leave out people, body parts, walls, floor, ceiling, windows and the table or surface things are resting on. At most 10, the most prominent first. Return ONLY JSON: {"objects":[{"name":"spoon","box":[120,340,480,610]}]}. Every box is exactly four integers from 0 to 1000: left, top, right, bottom.`;

// The self-check: one short yes/no per doubtful crop, sent after the crops it names.
export const CHECK = `Each image above was labelled for a child's picture card. Does each image clearly show the labelled thing? {{pairs}}.
Answer one line per image, like "1 yes" or "2 no", and nothing else.`;

// The back-translation check: one text-only call reads every home word back into English.
export const GLOSS = `Each word below is meant to be an everyday {{languageName}} word for a child's picture card: {{words_json}}.
For each word, in order, give its literal English meaning in 1–3 words, as a dictionary would; not what it was probably meant to say. If it is not a real {{languageName}} word, give "unknown".
Return ONLY JSON: {"glosses":["...", "..."]}`;

// The polysemy re-prompt: for the cards the back-translation doubts, one text-only call asks for the
// words a family really says for the physical object, so a word that only means "black" or "to cut"
// can be told apart from a valid spoken word or loanword. The doubted word itself is not sent.
export const NOUN = `Each item below is a physical household object that a child can point at: {{objects_json}}.
For each object, in order, give the ONE word a {{languageName}}-speaking family most commonly SAYS at home for that physical object itself, in {{languageName}} native script. A noun only: never a colour, a verb, an adjective or an abstract meaning. Where families simply use the English word, write it in native script.
Return ONLY JSON: {"words":["...","..."]}`;
export const LANGUAGE_NAMES: Record<string, string> = {
  kn: 'Kannada',
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
};

export const render = (template: string, vars: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
