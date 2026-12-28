import { getCard, speakFallback, updateCard, type Card } from './api';
import { uploadMedia } from './media';

let running = false;
let pausedUntil = 0;

/** Home languages Polly can't speak: those cards get the English word until the parent records theirs. */
export const needsParentVoice = (card: Pick<Card, 'language' | 'labelLocal'>) =>
  card.language !== 'en' && !(card.language === 'hi' && card.labelLocal?.trim());

/**
 * Gives every card with no recording a Polly voice, saved under media/{userId}/audio/,
 * so no card is ever silent. Runs when a board loads online. Returns true if any card changed.
 * After any failure it pauses for 10 minutes instead of retrying on every reload.
 */
export async function fillMissingVoices(cards: readonly Card[]): Promise<boolean> {
  if (running || Date.now() < pausedUntil || !navigator.onLine) return false;
  running = true;
  let changed = false;
  try {
    for (const card of cards.filter((c) => c.audioSource === 'none' && !c.audioKey)) {
      // Re-read first: the parent may have just recorded this card, and their voice must win.
      if ((await getCard(card.id)).audioSource !== 'none') continue;
      const res = await speakFallback(card.id);
      if (!res.audio) {
        pausedUntil = Date.now() + 10 * 60_000;
        break;
      }
      // A new name each time: other phones keep their copy by key, and a renamed card must not
      // go on playing the old word.
      const audioKey = await uploadMedia('audio', `${card.id}-polly-${Date.now()}`, res.audio);
      await updateCard({ id: card.id, audioKey, audioSource: 'polly' });
      changed = true;
    }
  } catch (e) {
    console.warn('Computer voices will retry later', e);
    pausedUntil = Date.now() + 10 * 60_000;
  } finally {
    running = false;
  }
  return changed;
}
