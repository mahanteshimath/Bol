import { pickSpeech } from '../../amplify/functions/speakFallback/pick';
import type { Speakable } from './voice';

/**
 * "Speak on Alexa" through Voice Monkey (voicemonkey.io): its free Alexa skill makes an Echo say
 * any text. The caregiver connects once on each board device; the token stays on this device only.
 */
export type VoiceMonkey = { token: string; device: string; speakSentences: boolean };

const KEY = 'bol:voiceMonkey';
export const VOICE_MONKEY_CONNECT = 'https://app.voicemonkey.io';
export const AIR_HORN = 'soundbank://soundlibrary/alarms/air_horns/air_horn_01';

export const voiceMonkey = {
  get(): VoiceMonkey | undefined {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      return v?.token && v?.device ? v : undefined;
    } catch {
      return undefined;
    }
  },
  set: (v: VoiceMonkey | undefined) =>
    v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY),
};

export function announceUrl(
  vm: Pick<VoiceMonkey, 'token' | 'device'>,
  speech: string,
  opts: { language?: string; chime?: string } = {},
) {
  const u = new URL('https://api-v3.voicemonkey.io/announce');
  u.search = new URLSearchParams({
    token: vm.token,
    device: vm.device,
    speech,
    ...(opts.language && { language: opts.language }),
    ...(opts.chime && { chime: opts.chime }),
  }).toString();
  return u.toString();
}

/** What Alexa says for a sentence: Hindi words in Hindi, others in English (as Polly does). */
export function sentenceSpeech(cards: readonly Speakable[]) {
  const parts = cards.map(pickSpeech);
  return {
    speech: parts.map((p) => p.text).join(', '),
    language: parts.some((p) => p.spoken === 'hi') ? 'hi-IN' : 'en-IN',
  };
}

/**
 * Fire and forget: `no-cors` sends the request whatever CORS headers come back, and nothing on
 * the board waits for Alexa. Returns false when this device isn't connected.
 */
export function announce(speech: string, opts: { language?: string; chime?: string } = {}) {
  const vm = voiceMonkey.get();
  if (!vm) return false;
  void fetch(announceUrl(vm, speech, opts), { mode: 'no-cors' }).catch(() => undefined);
  return true;
}

/** Speak: also say the sentence on the connected Echo, when the caregiver turned that on. */
export function sayOnAlexa(cards: readonly Speakable[]) {
  if (!cards.length || !voiceMonkey.get()?.speakSentences) return;
  const { speech, language } = sentenceSpeech(cards);
  announce(speech, { language });
}
