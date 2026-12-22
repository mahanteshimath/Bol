/**
 * Live check of the Polly fallback voice through the Bol API on a Gen 3 backend. Creates two
 * throwaway users and a few cards, then cleans up. See scripts/lib.ts.
 *
 *   npx tsx scripts/verify-speak.ts
 *
 * Your AWS credentials only sign the admin calls and set the quota count.
 */
import { randomUUID } from 'node:crypto';
import {
  check,
  fail,
  finish,
  getQuota,
  makeUser,
  removeUsers,
  seedChild,
  setQuota,
  type TestUser,
} from './lib';

type Spoken = { error?: string; audio?: string; spoken?: string; needsRecording?: boolean };
const speak = (user: TestUser, cardId: string) => user.api<Spoken>('/speak', { cardId });
const isMp3 = (b: Buffer) =>
  b.length > 2000 &&
  (b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));

try {
  const a = await makeUser('speak-a');
  const b = await makeUser('speak-b');
  const hindi = await (
    await seedChild(a, 'Speak Hi', 'hi')
  ).card({ label: 'water', labelLocal: 'पानी' });
  const kannada = await (
    await seedChild(a, 'Speak Kn', 'kn')
  ).card({ label: 'water', labelLocal: 'ನೀರು' });

  const h = await speak(a, hindi);
  const hAudio = Buffer.from(h.audio ?? '', 'base64');
  console.log(`      hindi: ${hAudio.length} bytes, spoken ${h.spoken}`);
  check(
    'Hindi card: MP3 spoken in Hindi, no recording needed',
    !h.error && isMp3(hAudio) && h.spoken === 'hi' && h.needsRecording === false,
  );

  const k = await speak(a, kannada);
  const kAudio = Buffer.from(k.audio ?? '', 'base64');
  console.log(`      kannada: ${kAudio.length} bytes, spoken ${k.spoken}`);
  check(
    'Kannada card: English word, parent asked to record',
    !k.error && isMp3(kAudio) && k.spoken === 'en' && k.needsRecording === true,
  );

  // What the browser does next: save the MP3 in the parent's own folder.
  const key = a.media(`audio/${hindi}-polly.mp3`);
  await a.upload(key, hAudio, 'audio/mpeg');
  const { url } = await a.api<{ url?: string }>('/media/sign', { op: 'get', key });
  const back = url ? await fetch(url) : undefined;
  check(
    'MP3 saves to media/{userId}/audio/{cardId}-polly.mp3 and reads back',
    (await back?.arrayBuffer())?.byteLength === hAudio.length,
  );

  check('unknown card is NOT_FOUND', (await speak(a, randomUUID())).error === 'NOT_FOUND');
  check("B cannot make A's card speak", (await speak(b, hindi)).error === 'NOT_FOUND');

  await setQuota(a.id, 'speak', 299);
  check('300th call of the day works', !(await speak(a, hindi)).error);
  check('301st call is QUOTA_EXCEEDED', (await speak(a, hindi)).error === 'QUOTA_EXCEEDED');
  const count = await getQuota(a.id, 'speak');
  check(`a rejected call does not raise the count (${count})`, count === 300);
  await a.api('/media/delete-all');
} catch (e) {
  fail(e);
} finally {
  await removeUsers();
}
finish('speakFallback');
