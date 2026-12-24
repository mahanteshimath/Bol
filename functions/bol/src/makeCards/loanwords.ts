/**
 * Everyday English loanwords that families really say at home, written in each board language's own
 * script (kn Kannada, hi Hindi, ta Tamil, te Telugu, mr Marathi). A home word on this list for the
 * card's English label is a valid word, so the back-translation check does not ask Nova to read it
 * back: a dictionary-style gloss often says "unknown" or a lookalike ("pitcher" ~ "picture",
 * "pan" ~ "pen") for these.
 *
 * Kept small and attested on purpose. A word is listed only when it is a normal spoken word for that
 * object; wrong-meaning lookalikes are NOT here (ಕಪ್ಪು is "black", Tamil பால் is "milk", not "ball").
 * Only native-script spellings are listed, so a Romanized word never matches. Have a native speaker
 * review additions.
 */
type Lang = 'kn' | 'hi' | 'ta' | 'te' | 'mr';
type Words = Partial<Record<Lang, string[]>>;

const LOANWORDS: [labels: string[], words: Words][] = [
  [
    ['chair'],
    { kn: ['ಚೇರ್', 'ಚೇರು'], hi: ['चेयर'], ta: ['சேர்'], te: ['చైర్', 'ఛైర్'], mr: ['चेअर', 'चेयर'] },
  ],
  [['cup'], { kn: ['ಕಪ್'], hi: ['कप'], ta: ['கப்', 'கப்பு'], te: ['కప్', 'కప్పు'], mr: ['कप'] }],
  [['mug'], { kn: ['ಮಗ್'], hi: ['मग'], ta: ['மக்'], te: ['మగ్'], mr: ['मग'] }],
  [
    ['glass', 'tumbler'],
    {
      kn: ['ಗ್ಲಾಸ್', 'ಗ್ಲಾಸು'],
      hi: ['ग्लास', 'गिलास'],
      ta: ['கிளாஸ்'],
      te: ['గ్లాస్', 'గ్లాసు'],
      mr: ['ग्लास'],
    },
  ],
  [
    ['plate'],
    {
      kn: ['ಪ್ಲೇಟ್'],
      hi: ['प्लेट'],
      ta: ['பிளேட்', 'பிளேட்டு'],
      te: ['ప్లేట్'],
      mr: ['प्लेट'],
    },
  ],
  [
    ['bottle'],
    {
      kn: ['ಬಾಟಲ್', 'ಬಾಟಲಿ'],
      hi: ['बोतल', 'बॉटल'],
      ta: ['பாட்டில்'],
      te: ['బాటిల్'],
      mr: ['बाटली', 'बॉटल'],
    },
  ],
  [['table'], { kn: ['ಟೇಬಲ್'], hi: ['टेबल'], ta: ['டேபிள்'], te: ['టేబుల్'], mr: ['टेबल'] }],
  [
    ['phone', 'mobile phone', 'cell phone', 'mobile', 'telephone'],
    {
      kn: ['ಫೋನ್', 'ಮೊಬೈಲ್'],
      hi: ['फोन', 'मोबाइल'],
      ta: ['போன்', 'மொபைல்'],
      te: ['ఫోన్', 'మొబైల్'],
      mr: ['फोन', 'मोबाइल'],
    },
  ],
  [['spoon'], { kn: ['ಸ್ಪೂನ್'], hi: ['स्पून'], ta: ['ஸ்பூன்', 'ஸ்பூன'], te: ['స్పూన్'], mr: ['स्पून'] }],
  [['fork'], { kn: ['ಫೋರ್ಕ್'], hi: ['फोर्क'], ta: ['ஃபோர்க்', 'போர்க்'], te: ['ఫోర్క్'], mr: ['फोर्क'] }],
  [['pan', 'frying pan'], { kn: ['ಪ್ಯಾನ್'], hi: ['पैन'], ta: ['பேன்'], te: ['పాన్'], mr: ['पॅन'] }],
  [['pitcher'], { kn: ['ಪಿಚರ್'], hi: ['पिचर'], ta: ['பிட்சர்'], te: ['పిచ్చర్'], mr: ['पिचर'] }],
  [['jug'], { kn: ['ಜಗ್'], hi: ['जग'], ta: ['ஜக்'], te: ['జగ్'], mr: ['जग'] }],
  [['bucket'], { kn: ['ಬಕೆಟ್'], hi: ['बकेट'], ta: ['பக்கெட்'], te: ['బకెట్', 'బక్కెట్'], mr: ['बकेट'] }],
  [['bag'], { kn: ['ಬ್ಯಾಗ್'], hi: ['बैग'], ta: ['பேக்'], te: ['బ్యాగ్'], mr: ['बॅग'] }],
  [
    ['handbag'],
    {
      kn: ['ಹ್ಯಾಂಡ್ಬ್ಯಾಗ್'],
      hi: ['हैंडबैग'],
      ta: ['ஹேண்ட்பேக்'],
      te: ['హ్యాండ్బ్యాగ్'],
      mr: ['हँडबॅग'],
    },
  ],
  [['pen'], { kn: ['ಪೆನ್'], hi: ['पेन'], ta: ['பேனா'], te: ['పెన్', 'పెన్ను'], mr: ['पेन'] }],
  [['pencil'], { kn: ['ಪೆನ್ಸಿಲ್'], hi: ['पेंसिल'], ta: ['பென்சில்'], te: ['పెన్సిల్'], mr: ['पेन्सिल'] }],
  [['book'], { kn: ['ಬುಕ್'], hi: ['बुक'], ta: ['புக்'], te: ['బుక్'], mr: ['बुक'] }],
  [['notebook'], { kn: ['ನೋಟ್ಬುಕ್'], hi: ['नोटबुक'], ta: ['நோட்புக்'], te: ['నోట్బుక్'], mr: ['नोटबुक'] }],
  [['tv', 'television'], { kn: ['ಟಿವಿ'], hi: ['टीवी'], ta: ['டிவி'], te: ['టీవీ'], mr: ['टीव्ही'] }],
  [
    ['remote', 'remote control'],
    { kn: ['ರಿಮೋಟ್'], hi: ['रिमोट'], ta: ['ரிமோட்'], te: ['రిమోట్'], mr: ['रिमोट'] },
  ],
  [['laptop'], { kn: ['ಲ್ಯಾಪ್ಟಾಪ್'], hi: ['लैपटॉप'], ta: ['லேப்டாப்'], te: ['ల్యాప్టాప్'], mr: ['लॅपटॉप'] }],
  // Tamil "பால்" is milk, not ball, so ball has no Tamil entry.
  [['ball'], { kn: ['ಬಾಲ್'], hi: ['बॉल'], te: ['బాల్'], mr: ['बॉल'] }],
  [['bus'], { kn: ['ಬಸ್'], hi: ['बस'], ta: ['பஸ்'], te: ['బస్సు', 'బస్'], mr: ['बस'] }],
  [['car'], { kn: ['ಕಾರ್'], hi: ['कार'], ta: ['கார்'], te: ['కారు'], mr: ['कार'] }],
  [['bulb', 'light bulb'], { kn: ['ಬಲ್ಬ್'], hi: ['बल्ब'], ta: ['பல்பு'], te: ['బల్బు'], mr: ['बल्ब'] }],
  [['fan'], { kn: ['ಫ್ಯಾನ್'], hi: ['फैन'], ta: ['ஃபேன்'], te: ['ఫ్యాన్'], mr: ['फॅन'] }],
  [
    ['biscuit', 'cookie'],
    { kn: ['ಬಿಸ್ಕತ್ತು', 'ಬಿಸ್ಕೆಟ್'], hi: ['बिस्कुट'], ta: ['பிஸ்கட்'], te: ['బిస్కెట్'], mr: ['बिस्कीट'] },
  ],
  [['bread'], { kn: ['ಬ್ರೆಡ್'], hi: ['ब्रेड'], ta: ['பிரெட்'], te: ['బ్రెడ్'], mr: ['ब्रेड'] }],
  [
    ['chocolate'],
    { kn: ['ಚಾಕೊಲೇಟ್', 'ಚಾಕೋಲೇಟ್'], hi: ['चॉकलेट'], ta: ['சாக்லேட்'], te: ['చాక్లెట్'], mr: ['चॉकलेट'] },
  ],
  [
    ['hot chocolate'],
    {
      kn: ['ಹಾಟ್ ಚಾಕೊಲೇಟ್', 'ಹಾಟ್ ಚಾಕೋಲೇಟ್'],
      hi: ['हॉट चॉकलेट'],
      ta: ['ஹாட் சாக்லேட்'],
      te: ['హాట్ చాక్లెట్'],
      mr: ['हॉट चॉकलेट'],
    },
  ],
  [
    ['coffee'],
    { kn: ['ಕಾಫಿ'], hi: ['कॉफी', 'कॉफ़ी'], ta: ['காபி', 'காஃபி'], te: ['కాఫీ'], mr: ['कॉफी'] },
  ],
  [['tea'], { kn: ['ಟೀ'], ta: ['டீ'], te: ['టీ'] }],
  [['juice'], { kn: ['ಜ್ಯೂಸ್'], hi: ['जूस'], ta: ['ஜூஸ்'], te: ['జ్యూస్'], mr: ['ज्यूस'] }],
  [['sofa', 'couch'], { kn: ['ಸೋಫಾ'], hi: ['सोफा'], ta: ['சோபா'], te: ['సోఫా'], mr: ['सोफा'] }],
  [['bed'], { kn: ['ಬೆಡ್'], hi: ['बेड'], ta: ['பெட்'], te: ['బెడ్'], mr: ['बेड'] }],
  [
    ['blackboard'],
    {
      kn: ['ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್'],
      hi: ['ब्लैकबोर्ड'],
      ta: ['பிளாக்போர்டு'],
      te: ['బ్లాక్బోర్డ్'],
      mr: ['ब्लॅकबोर्ड'],
    },
  ],
  [['pancake'], { kn: ['ಪ್ಯಾನ್ಕೇಕ್'], hi: ['पैनकेक'], ta: ['பான்கேக்'], te: ['పాన్కేక్'], mr: ['पॅनकेक'] }],
  [['orange'], { kn: ['ಆರೆಂಜ್'], hi: ['ऑरेंज'], ta: ['ஆரஞ்சு'], te: ['ఆరెంజ్'], mr: ['ऑरेंज'] }],
  [
    ['cooker', 'pressure cooker'],
    { kn: ['ಕುಕ್ಕರ್'], hi: ['कुकर'], ta: ['குக்கர்'], te: ['కుక్కర్'], mr: ['कुकर'] },
  ],
  [
    ['mixer', 'blender', 'mixie'],
    { kn: ['ಮಿಕ್ಸಿ'], hi: ['मिक्सी'], ta: ['மிக்சி'], te: ['మిక్సీ'], mr: ['मिक्सर'] },
  ],
  [
    ['fridge', 'refrigerator'],
    { kn: ['ಫ್ರಿಡ್ಜ್'], hi: ['फ्रिज'], ta: ['ஃபிரிட்ஜ்'], te: ['ఫ్రిజ్'], mr: ['फ्रीज'] },
  ],
  [['toothbrush', 'brush'], { kn: ['ಬ್ರಷ್'], hi: ['ब्रश'], ta: ['பிரஷ்'], te: ['బ్రష్'], mr: ['ब्रश'] }],
  [['towel'], { kn: ['ಟವೆಲ್'], hi: ['टॉवेल'], ta: ['டவல்'], te: ['టవల్'], mr: ['टॉवेल'] }],
];

/**
 * A spelling reduced to what a reader sees: Unicode NFC, no zero-width joiners or marks, no
 * Devanagari nukta (फ़ = फ), one space between words. The same word typed two ways compares equal.
 */
export const normalizeWord = (word: string) =>
  word
    .normalize('NFC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]|\u093C/g, '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

const stem = (w: string) => w.toLowerCase().replace(/e?s$/, '');
const INDEX = new Map<string, Set<string>>();
for (const [labels, words] of LOANWORDS)
  for (const [lang, list] of Object.entries(words))
    for (const label of labels) {
      const key = `${lang}|${stem(label)}`;
      const set = INDEX.get(key) ?? new Set<string>();
      for (const w of list) set.add(normalizeWord(w));
      INDEX.set(key, set);
    }

/** The English label, then its last word ("water bottle" → "bottle", "coffee cups" → "cup"). */
function keys(label: string, language: string) {
  const words = label.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const heads = [words.join(' '), words[words.length - 1] ?? ''];
  return [...new Set(heads)].map((h) => `${language}|${stem(h)}`);
}

/** True when `word` is an accepted everyday loanword for the English `label` on a `language` board. */
export function isLoanword(word: string, label: string, language: string): boolean {
  const w = normalizeWord(word);
  return !!w && keys(label, language).some((k) => INDEX.get(k)?.has(w));
}

/** Every accepted loanword for a label (used by tests and docs). */
export const loanwordsFor = (label: string, language: string): string[] =>
  keys(label, language).flatMap((k) => [...(INDEX.get(k) ?? [])]);

export const LOANWORD_LABELS = LOANWORDS.flatMap(([labels]) => labels);
