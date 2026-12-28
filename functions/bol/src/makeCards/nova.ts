import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { TranslateClient, TranslateTextCommand } from '@aws-sdk/client-translate';
import { DETECT_MODEL_ID, NOVA_MODEL_ID } from './config';
import { parseGlosses, parseObjects, parseWordList } from './logic';
import { DETECT, GLOSS, LANGUAGE_NAMES, NOUN, render } from './prompt';

export type Usage = { inputTokens?: number; outputTokens?: number };

/** One text-only Nova Lite call at temperature 0. Shared by the API and scripts/bench-words.ts. */
async function converseText(bedrock: BedrockRuntimeClient, text: string, maxTokens: number) {
  const res = await bedrock.send(
    new ConverseCommand({
      modelId: NOVA_MODEL_ID,
      messages: [{ role: 'user', content: [{ text }] }],
      inferenceConfig: { maxTokens, temperature: 0 },
    }),
  );
  return { text: res.output?.message?.content?.[0]?.text ?? '', usage: res.usage as Usage };
}

/** The second detector: named boxes for the objects in one scene JPEG (the DETECT prompt). */
export async function askObjects(bedrock: BedrockRuntimeClient, photo: Uint8Array) {
  const res = await bedrock.send(
    new ConverseCommand({
      modelId: DETECT_MODEL_ID,
      messages: [
        {
          role: 'user',
          content: [{ image: { format: 'jpeg', source: { bytes: photo } } }, { text: DETECT }],
        },
      ],
      inferenceConfig: { maxTokens: 900, temperature: 0 },
    }),
  );
  const text = res.output?.message?.content?.map((c) => c.text ?? '').join('') ?? '';
  return { objects: parseObjects(text), usage: res.usage as Usage };
}
/** Home words → their literal English meanings (the GLOSS prompt). Throws when the reply doesn't fit. */
export async function askGlosses(bedrock: BedrockRuntimeClient, words: string[], language: string) {
  const languageName = LANGUAGE_NAMES[language] ?? language;
  const { text, usage } = await converseText(
    bedrock,
    render(GLOSS, { languageName, words_json: JSON.stringify(words) }),
    200,
  );
  const glosses = parseGlosses(text, words.length);
  if (!glosses) throw new Error('Gloss reply could not be parsed');
  return { glosses, usage };
}

/**
 * The same words read back into English by Amazon Translate: a second, independent reader. Words go
 * in one request, one per line (at most a scene's 8 cards, far under the 10,000-byte limit). Throws
 * when the lines don't come back one for one. Single words have no context, so Translate is only a
 * vote next to Nova's gloss, never the source of a card's word.
 */
export async function askTranslateGlosses(
  client: TranslateClient,
  words: string[],
  language: string,
) {
  const res = await client.send(
    new TranslateTextCommand({
      Text: words.map((w) => w.replace(/\s*\n\s*/g, ' ')).join('\n'),
      SourceLanguageCode: language,
      TargetLanguageCode: 'en',
    }),
  );
  const lines = (res.TranslatedText ?? '').split(/\r?\n/).map((l) => l.trim());
  if (lines.length !== words.length) throw new Error('Translate lines did not match the words');
  return { glosses: lines, characters: words.join('\n').length };
}

/** English object labels → the one everyday home word for each (the NOUN prompt). Throws when the reply doesn't fit. */
export async function askEverydayWords(
  bedrock: BedrockRuntimeClient,
  objects: string[],
  language: string,
) {
  const languageName = LANGUAGE_NAMES[language] ?? language;
  const { text, usage } = await converseText(
    bedrock,
    render(NOUN, { languageName, objects_json: JSON.stringify(objects) }),
    200,
  );
  const words = parseWordList(text, objects.length);
  if (!words) throw new Error('Everyday-noun reply could not be parsed');
  return { words, usage };
}
