import { CORE_WORDS, type Language } from '../../lib/grid';

/** What the demo's language buttons offer. `hi` is the default: Hindi with the English word under it. */
export type DemoLanguage = 'hi' | 'kn' | 'ta' | 'te' | 'mr' | 'en';
export const DEMO_LANGUAGES: readonly { id: DemoLanguage; label: string }[] = [
  { id: 'hi', label: 'Hindi + English' },
  { id: 'kn', label: 'Kannada' },
  { id: 'ta', label: 'Tamil' },
  { id: 'te', label: 'Telugu' },
  { id: 'mr', label: 'Marathi' },
  { id: 'en', label: 'English only' },
];
export const isDemoLanguage = (v: string | null): v is DemoLanguage =>
  DEMO_LANGUAGES.some((l) => l.id === v);

type Words = Record<'kn' | 'ta' | 'te' | 'mr', string>;
const w = (kn: string, ta: string, te: string, mr: string): Words => ({ kn, ta, te, mr });

/**
 * The demo's picture words in the four other languages (the 8 core words come from CORE_WORDS and
 * Hindi is in demo-board.json). Written by hand for this sample board: have a native speaker check
 * them before a real family relies on them.
 */
export const DEMO_WORDS: Record<string, Words> = {
  water: w('ನೀರು', 'தண்ணீர்', 'నీళ్లు', 'पाणी'),
  milk: w('ಹಾಲು', 'பால்', 'పాలు', 'दूध'),
  banana: w('ಬಾಳೆಹಣ್ಣು', 'வாழைப்பழம்', 'అరటిపండు', 'केळं'),
  rice: w('ಅನ್ನ', 'சாதம்', 'అన్నం', 'भात'),
  biscuit: w('ಬಿಸ್ಕತ್ತು', 'பிஸ்கட்', 'బిస్కెట్', 'बिस्कीट'),
  bed: w('ಹಾಸಿಗೆ', 'படுக்கை', 'మంచం', 'पलंग'),
  tv: w('ಟಿವಿ', 'டிவி', 'టీవీ', 'टीव्ही'),
  ball: w('ಚೆಂಡು', 'பந்து', 'బంతి', 'चेंडू'),
  bath: w('ಸ್ನಾನ', 'குளியல்', 'స్నానం', 'आंघोळ'),
  mama: w('ಅಮ್ಮ', 'அம்மா', 'అమ్మ', 'आई'),
  papa: w('ಅಪ್ಪ', 'அப்பா', 'నాన్న', 'बाबा'),
  grandma: w('ಅಜ್ಜಿ', 'பாட்டி', 'అమ్మమ్మ', 'आजी'),
  school: w('ಶಾಲೆ', 'பள்ளி', 'బడి', 'शाळा'),
  park: w('ಪಾರ್ಕ್', 'பூங்கா', 'పార్క్', 'बाग'),
  happy: w('ಖುಷಿ', 'மகிழ்ச்சி', 'సంతోషం', 'आनंदी'),
  sad: w('ದುಃಖ', 'வருத்தம்', 'బాధ', 'दुःखी'),
  pancake: w('ಪ್ಯಾನ್ಕೇಕ್', 'பான்கேக்', 'పాన్కేక్', 'पॅनकेक'),
  pitcher: w('ಜಗ್', 'ஜக்', 'జగ్', 'जग'),
  'hot-chocolate': w('ಹಾಟ್ ಚಾಕೊಲೇಟ್', 'ஹாட் சாக்லேட்', 'హాట్ చాక్లెట్', 'हॉट चॉकलेट'),
  fork: w('ಫೋರ್ಕ್', 'முள் கரண்டி', 'ఫోర్క్', 'काटा'),
};

/**
 * The word to show for a card in `lang`: undefined means "English only". Hindi keeps the
 * `current` word from demo-board.json.
 */
export function wordFor(id: string, current: string | null | undefined, lang: DemoLanguage) {
  if (lang === 'en') return undefined;
  if (lang === 'hi') return current ?? undefined;
  const core = CORE_WORDS.find((c) => `core-${c.id}` === id);
  return core ? core.local[lang as Language] : DEMO_WORDS[id]?.[lang];
}

/** A card relabelled for `lang`, keeping its place on the board. */
export function localize<T extends { id: string; labelLocal?: string | null; language: string }>(
  card: T,
  lang: DemoLanguage,
): T {
  return { ...card, labelLocal: wordFor(card.id, card.labelLocal, lang), language: lang };
}
