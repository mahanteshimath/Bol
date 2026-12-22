import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly';
import { adjustQuota, db, must, UUID } from '../shared/backend';
import { pickSpeech } from './pick';

type Result = { error?: string; audio?: string; spoken?: string; needsRecording?: boolean };

const polly = new PollyClient({});
const MAX_PER_DAY = 300;

/**
 * A computer voice for a card that has no recording. The text comes from the caller's own card (not
 * from the request), so this can't be used as a free text-to-speech service. The MP3 goes back to the
 * app, which saves it under media/{userId}/audio/{cardId}-polly.mp3 with the parent's own access.
 */
export async function speak(uid: string, cardId: unknown): Promise<Result> {
  if (typeof cardId !== 'string' || !UUID.test(cardId)) return { error: 'BAD_REQUEST' };
  const card = must(
    await db()
      .from('cards')
      .select('language, label, labelLocal')
      .eq('id', cardId)
      .eq('owner', uid)
      .maybeSingle(),
  ) as { language: string; label: string; labelLocal: string | null } | null;
  if (!card) return { error: 'NOT_FOUND' };
  const speech = pickSpeech({
    language: card.language ?? 'en',
    label: card.label ?? '',
    labelLocal: card.labelLocal ?? undefined,
  });
  if (!speech.text) return { error: 'BAD_REQUEST' };

  if (!(await adjustQuota(uid, 'speak', 1, MAX_PER_DAY))) return { error: 'QUOTA_EXCEEDED' };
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
    await adjustQuota(uid, 'speak', -1, MAX_PER_DAY).catch(() => undefined);
    return { error: 'FAILED' };
  }
}
