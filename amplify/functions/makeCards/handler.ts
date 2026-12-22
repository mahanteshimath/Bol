import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import {
  ConditionalCheckFailedException,
  DynamoDBClient,
  GetItemCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { DetectLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { AppSyncResolverEvent } from 'aws-lambda';
import { MAX_PER_DAY, NOVA_MODEL_ID } from './config';
import { cropJpeg, decodeJpeg } from './crop';
import {
  parseReply,
  pickCandidates,
  toSuggestions,
  WHOLE_IMAGE,
  type Candidate,
  type Suggestion,
} from './logic';
import { LANGUAGE_NAMES, render, SYSTEM, USER } from './prompt';

type Args = { imageKey: string; mode: 'single' | 'scene'; childId: string };
type Result = { error?: string; cards: Suggestion[] };

const ddb = new DynamoDBClient({});
const s3 = new S3Client({});
const rekognition = new RekognitionClient({});
const bedrock = new BedrockRuntimeClient({});

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const SCENE_KEY = /^media\/[^/]+\/scenes\/[\w.-]+$/;
const fail = (error: string): Result => ({ error, cards: [] });

/** Atomic: the condition and the increment happen in one write, so parallel taps can't overshoot. */
async function adjustQuota(key: string, by: 1 | -1) {
  await ddb.send(
    new UpdateItemCommand({
      TableName: process.env.AI_QUOTA_TABLE,
      Key: { id: { S: key } },
      UpdateExpression: 'ADD #c :by SET #t = :ttl',
      ConditionExpression: by === 1 ? 'attribute_not_exists(#c) OR #c < :max' : undefined,
      ExpressionAttributeNames: { '#c': 'count', '#t': 'ttl' },
      ExpressionAttributeValues: {
        ':by': { N: String(by) },
        ':ttl': { N: String(Math.floor(Date.now() / 1000) + 3 * 86400) },
        ...(by === 1 ? { ':max': { N: String(MAX_PER_DAY) } } : {}),
      },
    }),
  );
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
        inferenceConfig: { maxTokens: 1000, temperature: attempt ? 0.3 : 0 },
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

export const handler = async (event: AppSyncResolverEvent<Args>): Promise<Result> => {
  const started = Date.now();
  const { imageKey, mode, childId } = event.arguments;
  const who = event.identity as { sub?: string; username?: string } | null;
  if (!who?.sub || !SCENE_KEY.test(imageKey) || !['single', 'scene'].includes(mode))
    return fail('BAD_REQUEST');
  const owner = `${who.sub}::${who.username}`;

  // The child and the photo must both belong to the caller.
  const child = await ddb.send(
    new GetItemCommand({ TableName: process.env.CHILD_TABLE, Key: { id: { S: childId } } }),
  );
  if (child.Item?.owner?.S !== owner) return fail('NOT_FOUND');
  const language = child.Item.primaryLanguage?.S ?? 'en';

  const object = await s3
    .send(new GetObjectCommand({ Bucket: process.env.MEDIA_BUCKET, Key: imageKey }))
    .catch(() => undefined);
  if (!object?.Body || object.Metadata?.owner !== who.sub) return fail('NOT_FOUND');
  if ((object.ContentLength ?? 0) > MAX_IMAGE_BYTES) return fail('BAD_REQUEST');
  const photo = await object.Body.transformToByteArray();

  const quotaKey = `${owner}#${new Date().toISOString().slice(0, 10)}`;
  try {
    await adjustQuota(quotaKey, 1);
  } catch (e) {
    if (e instanceof ConditionalCheckFailedException) return fail('QUOTA_EXCEEDED');
    throw e;
  }

  try {
    const timing = { rekognition: 0, nova: 0 };
    let candidates: Candidate[] = [];
    if (mode === 'scene') {
      const t = Date.now();
      const { Labels = [] } = await rekognition.send(
        new DetectLabelsCommand({ Image: { Bytes: photo }, MinConfidence: 70, MaxLabels: 30 }),
      );
      timing.rekognition = Date.now() - t;
      candidates = pickCandidates(Labels);
    }
    // One card from the whole photo: what "single" means, and the fallback when a scene has no objects.
    if (!candidates.length) candidates = [{ box: WHOLE_IMAGE, hints: [], score: 1 }];

    const raster = decodeJpeg(photo);
    const crops = candidates.map((c) => cropJpeg(raster, c.box, c.box === WHOLE_IMAGE ? 512 : 256));
    const t = Date.now();
    const { named, tokens } = await nameCrops(candidates, crops, language);
    timing.nova = Date.now() - t;

    const cards = toSuggestions(candidates, named);
    // Only counts and timings are logged, never image data.
    console.log(
      JSON.stringify({
        event: 'makeCards',
        mode,
        candidates: candidates.length,
        cards: cards.length,
        ms: { total: Date.now() - started, ...timing },
        tokens,
      }),
    );
    return { cards };
  } catch (e) {
    console.error('makeCards failed', e);
    await adjustQuota(quotaKey, -1).catch(() => undefined); // A failed scan doesn't cost the parent one.
    return fail('FAILED');
  }
};
