/**
 * Builds the static files behind /demo (public/demo): demo-board.json, a WebP picture per card, the
 * breakfast-table scene with its precomputed cards, and one MP3 per word. Run once and commit the
 * output: the demo itself makes no AI or backend calls.
 *
 *   $env:AWS_PROFILE='hackathon'; npx tsx scripts/build-demo-assets.ts path\to\pancakes.jpg
 *
 * Pictures: Twemoji (CC-BY 4.0), downloaded here. Voices: Amazon Polly (Kajal, neural, hi-IN), about
 * 300 characters in total. Scene photo: "Breakfast table with pancakes" (CC0, Unsplash) on Wikimedia
 * Commons. The scene's boxes and words are what Rekognition and Nova Lite returned for that photo in
 * scripts/verify-makecards.ts; the Hindi words are written by hand.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import sharp from 'sharp';
import { BUILTIN_PREFIX, CORE_WORDS } from '../src/lib/grid';

const OUT = 'public/demo';
const COLUMNS = 4;
const polly = new PollyClient({ region: 'us-east-1' });

type Item = { id: string; label: string; hi: string; category: string; emoji: string };
const BOARD: Item[] = [
  { id: 'water', label: 'water', hi: 'पानी', category: 'things', emoji: '1f4a7' },
  { id: 'milk', label: 'milk', hi: 'दूध', category: 'things', emoji: '1f95b' },
  { id: 'banana', label: 'banana', hi: 'केला', category: 'things', emoji: '1f34c' },
  { id: 'rice', label: 'rice', hi: 'चावल', category: 'things', emoji: '1f35a' },
  { id: 'biscuit', label: 'biscuit', hi: 'बिस्कुट', category: 'things', emoji: '1f36a' },
  { id: 'bed', label: 'bed', hi: 'बिस्तर', category: 'things', emoji: '1f6cf' },
  { id: 'tv', label: 'TV', hi: 'टीवी', category: 'things', emoji: '1f4fa' },
  { id: 'ball', label: 'ball', hi: 'गेंद', category: 'things', emoji: '26bd' },
  { id: 'bath', label: 'bath', hi: 'नहाना', category: 'things', emoji: '1f6c1' },
  { id: 'mama', label: 'mama', hi: 'मम्मी', category: 'people', emoji: '1f469' },
  { id: 'papa', label: 'papa', hi: 'पापा', category: 'people', emoji: '1f468' },
  { id: 'grandma', label: 'grandma', hi: 'दादी', category: 'people', emoji: '1f475' },
  { id: 'school', label: 'school', hi: 'स्कूल', category: 'places', emoji: '1f3eb' },
  { id: 'park', label: 'park', hi: 'पार्क', category: 'places', emoji: '1f333' },
  { id: 'happy', label: 'happy', hi: 'खुश', category: 'describing', emoji: '1f60a' },
  { id: 'sad', label: 'sad', hi: 'उदास', category: 'describing', emoji: '1f622' },
];

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});
const SCENE = [
  { id: 'pancake', label: 'pancake', hi: 'पैनकेक', box: box(0.14, 0.46, 0.47, 0.54) },
  { id: 'pitcher', label: 'pitcher', hi: 'जग', box: box(0.24, 0.0, 0.34, 0.41) },
  {
    id: 'hot-chocolate',
    label: 'hot chocolate',
    hi: 'हॉट चॉकलेट',
    box: box(0.58, 0.48, 0.22, 0.31),
  },
  { id: 'fork', label: 'fork', hi: 'काँटा', box: box(0.0, 0.0, 0.23, 0.19) },
];

// Made-up numbers for the sample report: 214 taps in the week, as in the product description.
const REPORT = {
  childName: 'Arjun',
  total: 214,
  previousTotal: 176,
  newWords: 11,
  uniqueWords: 18,
  sentences: 17,
  longestSentence: 3,
  daily: [
    { day: 'Mon', count: 28 },
    { day: 'Tue', count: 35 },
    { day: 'Wed', count: 31 },
    { day: 'Thu', count: 22 },
    { day: 'Fri', count: 38 },
    { day: 'Sat', count: 33 },
    { day: 'Sun', count: 27 },
  ],
  timeOfDay: [
    { part: 'Morning', count: 96 },
    { part: 'Afternoon', count: 71 },
    { part: 'Evening', count: 47 },
  ],
  topWords: [
    { label: 'I want', labelLocal: 'मुझे चाहिए', count: 41 },
    { label: 'water', labelLocal: 'पानी', count: 29 },
    { label: 'more', labelLocal: 'और', count: 24 },
    { label: 'banana', labelLocal: 'केला', count: 18 },
    { label: 'TV', labelLocal: 'टीवी', count: 15 },
  ],
  // Written to the rules in docs/ai-prompts/coach-note.md (3 sentences, under 70 words, no advice).
  coachNote:
    'Arjun communicated 214 times this week, up from 176 last week, and used 11 new words. Most of his taps came in the morning, with “I want” and “water” leading the way, so breakfast looks like his best time to ask for things. Next week, try photographing something he asks for at the table and model a two-word sentence like “more banana” while you eat together.',
};

const file = (name: string) => `${OUT}/${name}`;

async function say(text: string, name: string) {
  const res = await polly.send(
    new SynthesizeSpeechCommand({
      Engine: 'neural',
      VoiceId: 'Kajal',
      LanguageCode: 'hi-IN',
      OutputFormat: 'mp3',
      Text: text,
    }),
  );
  writeFileSync(file(name), await res.AudioStream!.transformToByteArray());
}

async function twemoji(code: string, name: string) {
  const res = await fetch(
    `https://raw.githubusercontent.com/jdecked/twemoji/main/assets/svg/${code}.svg`,
  );
  if (!res.ok) throw new Error(`Twemoji ${code}: ${res.status}`);
  await sharp(Buffer.from(await res.arrayBuffer()), { density: 600 })
    .resize(256, 256, { fit: 'contain', background: '#ffffff' })
    .flatten({ background: '#ffffff' })
    .webp({ quality: 85 })
    .toFile(file(name));
}

const photoPath = process.argv[2];
if (!photoPath) throw new Error('Usage: build-demo-assets.ts <breakfast photo.jpg>');
for (const dir of ['images', 'audio', 'scene']) mkdirSync(file(dir), { recursive: true });

const core = CORE_WORDS.map((w, i) => ({
  id: `core-${w.id}`,
  label: w.label,
  labelLocal: w.local.hi,
  category: w.category,
  imageKey: `${BUILTIN_PREFIX}${w.id}`,
  gridRow: 0,
  gridCol: i,
  isCore: true,
  audio: `audio/core-${w.id}.mp3`,
}));
for (const w of CORE_WORDS) await say(w.local.hi, `audio/core-${w.id}.mp3`);

const cards = BOARD.map((c, i) => ({
  id: c.id,
  label: c.label,
  labelLocal: c.hi,
  category: c.category,
  imageKey: `images/${c.id}.webp`,
  gridRow: Math.floor(i / COLUMNS),
  gridCol: i % COLUMNS,
  isCore: false,
  audio: `audio/${c.id}.mp3`,
}));
for (const c of BOARD) {
  await twemoji(c.emoji, `images/${c.id}.webp`);
  await say(c.hi, `audio/${c.id}.mp3`);
}

// The scene photo, scaled like the app scales a phone photo, and one square crop per card (as cropToCard does).
const scene = sharp(photoPath).rotate().resize({ width: 1024, withoutEnlargement: true });
const { data, info } = await scene.clone().toBuffer({ resolveWithObject: true });
await sharp(data).webp({ quality: 78 }).toFile(file('scene/breakfast.webp'));
const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
const sceneCards = [];
for (const s of SCENE) {
  const side = Math.round(
    Math.min(
      Math.max(s.box.width * info.width, s.box.height * info.height),
      info.width,
      info.height,
    ),
  );
  const left = Math.round(
    clamp((s.box.left + s.box.width / 2) * info.width - side / 2, info.width - side),
  );
  const top = Math.round(
    clamp((s.box.top + s.box.height / 2) * info.height - side / 2, info.height - side),
  );
  await sharp(data)
    .extract({ left, top, width: side, height: side })
    .resize(256, 256)
    .webp({ quality: 82 })
    .toFile(file(`images/${s.id}.webp`));
  await say(s.hi, `audio/${s.id}.mp3`);
  sceneCards.push({
    id: s.id,
    label: s.label,
    labelLocal: s.hi,
    category: 'things',
    box: s.box,
    imageKey: `images/${s.id}.webp`,
    audio: `audio/${s.id}.mp3`,
  });
}

writeFileSync(
  file('demo-board.json'),
  JSON.stringify(
    {
      child: { name: 'Arjun', language: 'hi' },
      grid: { columns: COLUMNS, rows: 5 },
      cards: [...core, ...cards],
      scene: { photo: 'scene/breakfast.webp', cards: sceneCards },
      report: REPORT,
    },
    null,
    2,
  ),
);
console.log(
  `Wrote ${core.length + cards.length} board cards, ${sceneCards.length} scene cards to ${OUT}`,
);
