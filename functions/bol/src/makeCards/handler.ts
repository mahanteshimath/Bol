import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { DetectLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { adjustQuota, db, must, UUID } from '../shared/backend';
import { DETECT_MODEL_ID, MAX_CHECKS_PER_DAY, MAX_PER_DAY, NOVA_MODEL_ID } from './config';
import { cropJpeg, decodeJpeg, type Raster } from './crop';
import {
  backTranslateCheck,
  checkScript,
  mergeCandidates,
  parseReply,
  parseVerdicts,
  pickCandidates,
  selfCheck,
  toSuggestions,
  WHOLE_IMAGE,
  withQuota,
  type Candidate,
  type Suggestion,
} from './logic';
import { TranslateClient } from '@aws-sdk/client-translate';
import { askEverydayWords, askGlosses, askObjects, askTranslateGlosses, type Usage } from './nova';
import { CHECK, LANGUAGE_NAMES, render, SYSTEM, USER } from './prompt';

type Args = { imageKey: string; mode: 'single' | 'scene'; childId: string };
type Result = { error?: string; cards: Suggestion[] };

const s3 = new S3Client({});
const rekognition = new RekognitionClient({});
const bedrock = new BedrockRuntimeClient({ region: process.env.BEDROCK_REGION });
const translateClient = new TranslateClient({ region: process.env.BEDROCK_REGION });

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_MODEL_BYTES = 3.5 * 1024 * 1024; // Converse refuses larger images.
const fail = (error: string): Result => ({ error, cards: [] });
/**
 * Both detectors at once. Either one alone is enough to carry on: a model the role may not call, or
 * a passing error, costs some objects and never the whole scan. Throws only when both fail.
 */
async function findObjects(photo: Uint8Array, raster: Raster) {
  const [rek, vision] = await Promise.allSettled([
    rekognition.send(
      new DetectLabelsCommand({ Image: { Bytes: photo }, MinConfidence: 70, MaxLabels: 30 }),
    ),
    DETECT_MODEL_ID
      ? askObjects(
          bedrock,
          photo.length <= MAX_MODEL_BYTES ? photo : cropJpeg(raster, WHOLE_IMAGE, 1280),
        )
      : Promise.resolve(undefined),
  ]);
  if (vision.status === 'rejected')
    console.warn('Second detector failed', (vision.reason as Error).name);
  const seen = vision.status === 'fulfilled' ? vision.value : undefined;
  if (rek.status === 'rejected') {
    if (!seen?.objects.length) throw rek.reason;
    console.warn('Rekognition failed', (rek.reason as Error).name);
  }
  const boxed = rek.status === 'fulfilled' ? pickCandidates(rek.value.Labels ?? []) : [];
  return {
    candidates: mergeCandidates(boxed, seen?.objects ?? []),
    counts: { rekognition: boxed.length, vision: seen?.objects.length ?? 0 },
    usage: seen?.usage,
  };
}

async function nameCrops(candidates: Candidate[], crops: Uint8Array[], language: string) {
  const languageName = LANGUAGE_NAMES[language] ?? language;
  const content = [
    ...crops.flatMap((bytes, i) => [
      { text: `image_${i + 1}:` },
      { image: { format: 'jpeg' as const, source: { bytes } } },
    ]),
    {
      text: render(USER, {
        language,
        languageName,
        hints_json: JSON.stringify(candidates.map((c) => c.hints)),
      }),
    },
  ];
  let tokens = { inputTokens: 0, outputTokens: 0 };
  for (let attempt = 0; ; attempt++) {
    const res = await bedrock.send(
      new ConverseCommand({
        modelId: NOVA_MODEL_ID,
        system: [{ text: render(SYSTEM, { language, languageName }) }],
        messages: [{ role: 'user', content }],
        inferenceConfig: { maxTokens: 1500, temperature: attempt ? 0.3 : 0 },
      }),
    );
    tokens = {
      inputTokens: tokens.inputTokens + (res.usage?.inputTokens ?? 0),
      outputTokens: tokens.outputTokens + (res.usage?.outputTokens ?? 0),
    };
    const text = res.output?.message?.content?.[0]?.text ?? '';
    try {
      return { named: parseReply(text), tokens };
    } catch (e) {
      if (attempt === 1) {
        console.warn('Nova reply could not be parsed:', text.slice(0, 400));
        throw e;
      } // Otherwise retry once on a reply that isn't the JSON we asked for.
    }
  }
}

type Extra = { check?: Usage; gloss?: Usage; noun?: Usage; translateChars?: number };
const checkQuota = (uid: string) => (by: 1 | -1) =>
  adjustQuota(uid, 'check', by, MAX_CHECKS_PER_DAY);

/** The self-check's Nova yes/no over the doubtful crops; counted on its own quota, given back if it fails. */
function checkCrops(uid: string, crops: Uint8Array[], labels: string[], extra: Extra) {
  return withQuota(
    checkQuota(uid),
    async () => {
      const pairs = labels.map((l, i) => `image_${i + 1}: ${JSON.stringify(l)}`).join(', ');
      const res = await bedrock.send(
        new ConverseCommand({
          modelId: NOVA_MODEL_ID,
          messages: [
            {
              role: 'user',
              content: [
                ...crops.flatMap((bytes, i) => [
                  { text: `image_${i + 1}:` },
                  { image: { format: 'jpeg' as const, source: { bytes } } },
                ]),
                { text: render(CHECK, { pairs }) },
              ],
            },
          ],
          inferenceConfig: { maxTokens: 100, temperature: 0 },
        }),
      );
      extra.check = res.usage;
      return parseVerdicts(res.output?.message?.content?.[0]?.text ?? '', labels.length);
    },
    'self-check',
  );
}
/** The back-translation check's Nova call: home words → English glosses; counted on its own quota, given back if it fails. */
const glossWords = (uid: string, words: string[], language: string, extra: Extra) =>
  withQuota(
    checkQuota(uid),
    async () => {
      const { glosses, usage } = await askGlosses(bedrock, words, language);
      extra.gloss = usage;
      return glosses;
    },
    'back-translation check',
  );
/**
 * Amazon Translate as a second reader, asked only about the words Nova doubted. Counted on the
 * checks quota, given back if it fails; a word it reads back as its label is accepted.
 */
const translateWords = (uid: string, words: string[], language: string, extra: Extra) =>
  withQuota(
    checkQuota(uid),
    async () => {
      const { glosses, characters } = await askTranslateGlosses(translateClient, words, language);
      extra.translateChars = characters;
      return glosses;
    },
    'second-reader check',
  );
/**
 * The polysemy re-prompt (only when the gloss doubted a word): everyday home nouns for the physical
 * objects. Counted on the checks quota, given back if it fails; when the cap is reached the doubts stand.
 */
const everydayWords = (uid: string, objects: string[], language: string, extra: Extra) =>
  withQuota(
    checkQuota(uid),
    async () => {
      const { words, usage } = await askEverydayWords(bedrock, objects, language);
      extra.noun = usage;
      return words;
    },
    'everyday-noun check',
  );
/** POST /api/make-cards: the caller's own photo (under their media/ prefix) and their own child. */
export async function makeCards(uid: string, args: Partial<Args>): Promise<Result> {
  const started = Date.now();
  const { imageKey = '', mode = 'single', childId = '' } = args;
  const sceneKey = new RegExp(`^media/${uid}/scenes/[\\w.-]+$`);
  if (!sceneKey.test(imageKey) || !UUID.test(childId) || !['single', 'scene'].includes(mode))
    return fail('BAD_REQUEST');

  // The child and the photo must both belong to the caller.
  const child = must(
    await db()
      .from('children')
      .select('primaryLanguage')
      .eq('id', childId)
      .eq('owner', uid)
      .maybeSingle(),
  ) as { primaryLanguage: string } | null;
  if (!child) return fail('NOT_FOUND');
  const language = child.primaryLanguage ?? 'en';

  const object = await s3
    .send(new GetObjectCommand({ Bucket: process.env.MEDIA_BUCKET, Key: imageKey }))
    .catch(() => undefined);
  if (!object?.Body) return fail('NOT_FOUND');
  if ((object.ContentLength ?? 0) > MAX_IMAGE_BYTES) return fail('BAD_REQUEST');
  const photo = await object.Body.transformToByteArray();

  if (!(await adjustQuota(uid, 'scan', 1, MAX_PER_DAY))) return fail('QUOTA_EXCEEDED');
  try {
    const timing = { detect: 0, nova: 0, check: 0 };
    let candidates: Candidate[] = [];
    let detected: Awaited<ReturnType<typeof findObjects>> | undefined;
    const raster = decodeJpeg(photo);
    if (mode === 'scene') {
      const t = Date.now();
      detected = await findObjects(photo, raster);
      timing.detect = Date.now() - t;
      candidates = detected.candidates;
    }
    // One card from the whole photo: what "single" means, and the fallback when a scene has no objects.
    if (!candidates.length) candidates = [{ box: WHOLE_IMAGE, hints: [], score: 1 }];

    const crops = candidates.map((c) => cropJpeg(raster, c.box, c.box === WHOLE_IMAGE ? 512 : 256));
    const t = Date.now();
    const { named, tokens } = await nameCrops(candidates, crops, language);
    timing.nova = Date.now() - t;

    const suggested = toSuggestions(candidates, named);
    const extra: Extra = {};
    const c = Date.now();
    const checked = await selfCheck(suggested, candidates, (idx, labels) =>
      checkCrops(
        uid,
        idx.map((i) => crops[i]),
        labels,
        extra,
      ),
    );
    const cards = checkScript(
      await backTranslateCheck(
        checked,
        language,
        (words) => glossWords(uid, words, language, extra),
        (objects) => everydayWords(uid, objects, language, extra),
        { second: (words) => translateWords(uid, words, language, extra) },
      ),
      language,
    );
    timing.check = Date.now() - c;
    // Only counts and timings are logged, never image data.
    console.log(
      JSON.stringify({
        event: 'makeCards',
        mode,
        candidates: candidates.length,
        detected: detected?.counts,
        detectTokens: detected?.usage,
        cards: cards.length,
        doubtful: cards.filter((x) => x.doubtful).length,
        ms: { total: Date.now() - started, ...timing },
        tokens,
        glossTokens: extra.gloss,
        nounTokens: extra.noun,
        checkTokens: extra.check,
        translateChars: extra.translateChars,
      }),
    );
    return { cards };
  } catch (e) {
    console.error('makeCards failed', e);
    await adjustQuota(uid, 'scan', -1, MAX_PER_DAY).catch(() => undefined); // A failed scan doesn't cost the parent one.
    return fail('FAILED');
  }
}
