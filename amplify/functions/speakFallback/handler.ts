import { DynamoDBClient, GetItemCommand } from '@aws-sdk/client-dynamodb';
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import type { AppSyncResolverEvent } from 'aws-lambda';
import { adjustQuota } from '../shared/quota';
import { pickSpeech } from './pick';

type Result = { error?: string; audio?: string; spoken?: string; needsRecording?: boolean };

const ddb = new DynamoDBClient({});
const polly = new PollyClient({});
const MAX_PER_DAY = 300;

/**
 * A computer voice for a card that has no recording. The text comes from the caller's own card (not
 * from the request), so this can't be used as a free text-to-speech service. The MP3 goes back to the
 * app, which saves it under media/{identityId}/audio/{cardId}-polly.mp3 with the parent's own access.
 */
export const handler = async (event: AppSyncResolverEvent<{ cardId: string }>): Promise<Result> => {
  const who = event.identity as { sub?: string; username?: string } | null;
  if (!who?.sub) return { error: 'BAD_REQUEST' };
  const owner = `${who.sub}::${who.username}`;

  const { Item } = await ddb.send(
    new GetItemCommand({
      TableName: process.env.CARD_TABLE,
      Key: { id: { S: event.arguments.cardId } },
    }),
  );
  if (Item?.owner?.S !== owner) return { error: 'NOT_FOUND' };
  const speech = pickSpeech({
    language: Item.language?.S ?? 'en',
    label: Item.label?.S ?? '',
    labelLocal: Item.labelLocal?.S,
  });
  if (!speech.text) return { error: 'BAD_REQUEST' };

  const quotaKey = `polly#${owner}#${new Date().toISOString().slice(0, 10)}`;
  if (!(await adjustQuota(quotaKey, 1, MAX_PER_DAY))) return { error: 'QUOTA_EXCEEDED' };
  try {
    const res = await polly.send(
      new SynthesizeSpeechCommand({
        Engine: 'neural',
        VoiceId: 'Kajal',
        LanguageCode: speech.spoken === 'hi' ? 'hi-IN' : 'en-IN',
        OutputFormat: 'mp3',
        Text: speech.text,
      }),
    );
    const bytes = await res.AudioStream!.transformToByteArray();
    console.log(
      JSON.stringify({ event: 'speakFallback', spoken: speech.spoken, bytes: bytes.length }),
    );
    return {
      audio: Buffer.from(bytes).toString('base64'),
      spoken: speech.spoken,
      needsRecording: speech.needsRecording,
    };
  } catch (e) {
    console.error('speakFallback failed', e);
    await adjustQuota(quotaKey, -1, MAX_PER_DAY).catch(() => undefined);
    return { error: 'FAILED' };
  }
};
