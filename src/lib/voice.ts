const SPEECH_LANG: Record<string, string> = {
  kn: 'kn-IN',
  hi: 'hi-IN',
  en: 'en-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
};

export type Speakable = { id: string; label: string; labelLocal?: string | null; language: string };

/** Browser voice: the home-language word if the phone has that voice, otherwise the English word. */
function say(card: Speakable): Promise<void> {
  const synth = window.speechSynthesis;
  if (!synth) return Promise.resolve();
  const lang = SPEECH_LANG[card.language] ?? 'en-IN';
  const hasLocal = synth.getVoices().some((v) => v.lang.replace('_', '-').startsWith(lang));
  const u = new SpeechSynthesisUtterance(
    hasLocal && card.labelLocal ? card.labelLocal : card.label,
  );
  u.lang = hasLocal ? lang : 'en-IN';
  return new Promise((resolve) => {
    u.onend = u.onerror = () => resolve();
    synth.cancel();
    synth.speak(u);
  });
}

let ctx: AudioContext | undefined;
let decoder: OfflineAudioContext | undefined;
const buffers = new Map<string, AudioBuffer>();
let current: AudioBufferSourceNode | undefined;
// Opening the speaker (AudioContext) can block a slow phone for a second, so it waits for the first
// tap; decoding uses an offline context, which opens no device, and its buffers play in any context.
const audio = () => (ctx ??= new AudioContext());
const decode = () => (decoder ??= new OfflineAudioContext(1, 1, 48000));

/**
 * Card audio is decoded ahead of time, so a tap plays from memory with no network or decode delay.
 * Order: the card's recording (parent voice, or cached Polly MP3) → the phone's built-in voice.
 */
export const voice = {
  async load(cardId: string, blob: Blob) {
    try {
      buffers.set(cardId, await decode().decodeAudioData(await blob.arrayBuffer()));
    } catch {
      buffers.delete(cardId); // A format this browser can't play: use the built-in voice instead.
    }
  },

  forget: (cardId: string) => buffers.delete(cardId),
  /** Skips any recording: the phone's built-in voice says the card's word. */
  speakBrowser: (card: Speakable): Promise<void> => say(card),
  async speakAllBrowser(cards: readonly Speakable[], gapMs = 150) {
    for (const [i, card] of cards.entries()) {
      if (i) await new Promise((r) => setTimeout(r, gapMs));
      await say(card);
    }
  },

  speak(card: Speakable): Promise<void> {
    const buffer = buffers.get(card.id);
    if (!buffer) return say(card);
    const ac = audio();
    void ac.resume(); // iOS starts contexts suspended until a tap.
    current?.stop();
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(ac.destination);
    current = src;
    return new Promise((resolve) => {
      src.onended = () => resolve();
      src.start();
    });
  },

  async speakAll(cards: readonly Speakable[], gapMs = 150) {
    for (const [i, card] of cards.entries()) {
      if (i) await new Promise((r) => setTimeout(r, gapMs));
      await this.speak(card);
    }
  },
};
