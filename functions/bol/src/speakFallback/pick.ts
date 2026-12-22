export type Speech = { text: string; spoken: 'hi' | 'en'; needsRecording: boolean };

/**
 * What Polly says for a card. Polly's Indian neural voice (Kajal) speaks English and Hindi; no Polly
 * voice speaks Kannada, Tamil, Telugu or Marathi. Those cards get the English word, and
 * `needsRecording` tells the app to ask the parent to record the home-language word themselves.
 */
export function pickSpeech(card: {
  language: string;
  label: string;
  labelLocal?: string | null;
}): Speech {
  const hindi = card.language === 'hi' ? card.labelLocal?.trim() : undefined;
  const spoken = hindi ? 'hi' : 'en';
  return {
    text: (hindi || card.label.trim()).slice(0, 60),
    spoken,
    needsRecording: spoken !== card.language,
  };
}
