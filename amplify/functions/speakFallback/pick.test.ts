import { describe, expect, it } from 'vitest';
import { pickSpeech } from './pick';

describe('pickSpeech', () => {
  it('speaks the Hindi word in Hindi', () => {
    expect(pickSpeech({ language: 'hi', label: 'water', labelLocal: ' पानी ' })).toEqual({
      text: 'पानी',
      spoken: 'hi',
      needsRecording: false,
    });
  });

  it('speaks English cards in English', () => {
    expect(pickSpeech({ language: 'en', label: 'water', labelLocal: 'water' })).toMatchObject({
      spoken: 'en',
      needsRecording: false,
    });
  });

  it.each(['kn', 'ta', 'te', 'mr'])(
    'has no %s voice: English word, ask for a recording',
    (language) => {
      expect(pickSpeech({ language, label: 'water', labelLocal: 'x' })).toEqual({
        text: 'water',
        spoken: 'en',
        needsRecording: true,
      });
    },
  );

  it('falls back to English when a Hindi card has no Hindi word', () => {
    expect(pickSpeech({ language: 'hi', label: 'water', labelLocal: '  ' })).toMatchObject({
      text: 'water',
      needsRecording: true,
    });
  });
});
