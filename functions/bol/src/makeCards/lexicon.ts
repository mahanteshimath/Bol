/**
 * The household lexicon: for an English label, the home word each board language uses, in native
 * script. It is the first check on every card. The FIRST word in each list is the preferred one;
 * every word in the list is accepted. The everyday-loanword list in loanwords.ts is merged in, so a
 * loanword is accepted too.
 *
 *   word in the lexicon for its label    → accepted, no Nova call
 *   label in the lexicon, word not in it → the word is replaced by the preferred word (the card
 *                                          still goes to the parent for approval)
 *   label not in the lexicon             → the Nova back-translation and re-prompt checks decide,
 *                                          and a word still in doubt falls back to English
 *
 * STATUS: written by the author with AI help (Amazon Translate drafts and Nova read-backs were used
 * to find mistakes, never as the source of an entry). It has NOT been reviewed by native speakers.
 * Entries are everyday spoken nouns for the physical object, never a colour, verb or chart sense
 * ("table" is टेबल/मेज़, not तालिका). A held-out label list in bench/words/ (umbrella, comb, key,
 * lamp, mirror, watch, pillow, blanket) is deliberately NOT here, so it tests the fallback path.
 */
import { LOANWORD_LABELS, loanwordsFor, normalizeWord } from './loanwords';

export type Lang = 'kn' | 'hi' | 'ta' | 'te' | 'mr';
type Words = Partial<Record<Lang, string[]>>;

const ENTRIES: [labels: string[], words: Words][] = [
  // Furniture and things on the table
  [
    ['chair'],
    {
      kn: ['ಕುರ್ಚಿ', 'ಚೇರ್'],
      hi: ['कुर्सी', 'चेयर'],
      ta: ['நாற்காலி', 'சேர்'],
      te: ['కుర్చీ', 'చైర్'],
      mr: ['खुर्ची', 'चेअर'],
    },
  ],
  [
    ['table'],
    {
      kn: ['ಮೇಜು', 'ಟೇಬಲ್'],
      hi: ['मेज़', 'टेबल'],
      ta: ['மேசை', 'டேபிள்'],
      te: ['బల్ల', 'టేబుల్', 'మేజా'],
      mr: ['मेज', 'टेबल'],
    },
  ],
  [
    ['bed'],
    {
      kn: ['ಹಾಸಿಗೆ', 'ಮಂಚ', 'ಬೆಡ್'],
      hi: ['बिस्तर', 'पलंग', 'बेड'],
      ta: ['படுக்கை', 'கட்டில்', 'பெட்'],
      te: ['మంచం', 'బెడ్'],
      mr: ['पलंग', 'बेड'],
    },
  ],
  [['sofa', 'couch'], { kn: ['ಸೋಫಾ'], hi: ['सोफा'], ta: ['சோபா'], te: ['సోఫా'], mr: ['सोफा'] }],
  [
    ['door'],
    { kn: ['ಬಾಗಿಲು'], hi: ['दरवाज़ा', 'दरवाजा'], ta: ['கதவு'], te: ['తలుపు'], mr: ['दार', 'दरवाजा'] },
  ],
  [['window'], { kn: ['ಕಿಟಕಿ'], hi: ['खिड़की'], ta: ['ஜன்னல்'], te: ['కిటికీ'], mr: ['खिडकी'] }],
  [
    ['clock', 'wall clock'],
    { kn: ['ಗಡಿಯಾರ'], hi: ['घड़ी'], ta: ['கடிகாரம்'], te: ['గడియారం'], mr: ['घड्याळ'] },
  ],
  [
    ['fan'],
    {
      kn: ['ಫ್ಯಾನ್'],
      hi: ['पंखा', 'फैन'],
      ta: ['ஃபேன்', 'மின்விசிறி'],
      te: ['ఫ్యాన్', 'ఫ్యాను'],
      mr: ['पंखा', 'फॅन'],
    },
  ],
  // Kitchen and dining
  [
    ['cup'],
    {
      kn: ['ಕಪ್', 'ಲೋಟ'],
      hi: ['कप', 'प्याला'],
      ta: ['கப்', 'கோப்பை'],
      te: ['కప్పు', 'కప్'],
      mr: ['कप', 'पेला'],
    },
  ],
  [
    ['mug'],
    { kn: ['ಮಗ್', 'ಕಪ್'], hi: ['मग', 'कप'], ta: ['மக்', 'கப்'], te: ['మగ్', 'కప్పు'], mr: ['मग', 'कप'] },
  ],
  [
    ['glass', 'tumbler'],
    {
      kn: ['ಲೋಟ', 'ಗ್ಲಾಸ್', 'ಗ್ಲಾಸು'],
      hi: ['गिलास', 'ग्लास'],
      ta: ['டம்ளர்', 'கிளாஸ்'],
      te: ['గ్లాసు', 'గ్లాస్'],
      mr: ['ग्लास', 'पेला'],
    },
  ],
  [
    ['plate'],
    {
      kn: ['ತಟ್ಟೆ', 'ಪ್ಲೇಟ್'],
      hi: ['थाली', 'प्लेट'],
      ta: ['தட்டு', 'பிளேட்'],
      te: ['ప్లేట్', 'ప్లేటు', 'కంచం'],
      mr: ['ताट', 'प्लेट'],
    },
  ],
  [
    ['bowl'],
    {
      kn: ['ಬಟ್ಟಲು', 'ಬೌಲ್'],
      hi: ['कटोरी', 'कटोरा', 'बाउल'],
      ta: ['கிண்ணம்', 'பவுல்'],
      te: ['గిన్నె', 'బౌల్'],
      mr: ['वाटी', 'बाउल'],
    },
  ],
  [
    ['spoon'],
    {
      kn: ['ಚಮಚ', 'ಸ್ಪೂನ್'],
      hi: ['चम्मच', 'स्पून'],
      ta: ['கரண்டி', 'ஸ்பூன்'],
      te: ['చెంచా', 'స్పూన్'],
      mr: ['चमचा', 'स्पून'],
    },
  ],
  [
    ['fork'],
    {
      kn: ['ಫೋರ್ಕ್'],
      hi: ['काँटा', 'फोर्क'],
      ta: ['முள்கரண்டி', 'ஃபோர்க்', 'போர்க்'],
      te: ['ఫోర్క్'],
      mr: ['काटा', 'फोर्क'],
    },
  ],
  [
    ['knife'],
    { kn: ['ಚಾಕು', 'ಕತ್ತಿ'], hi: ['चाकू'], ta: ['கத்தி'], te: ['కత్తి', 'చాకు'], mr: ['चाकू', 'सुरी'] },
  ],
  [
    ['bottle', 'water bottle'],
    {
      kn: ['ಬಾಟಲ್', 'ಬಾಟಲಿ'],
      hi: ['बोतल', 'बॉटल'],
      ta: ['பாட்டில்', 'புட்டி'],
      te: ['బాటిల్', 'సీసా'],
      mr: ['बाटली', 'बॉटल'],
    },
  ],
  [
    ['jug', 'pitcher'],
    {
      kn: ['ಜಗ್', 'ಪಿಚರ್', 'ಹೂಜಿ'],
      hi: ['जग', 'पिचर'],
      ta: ['ஜக்', 'பிட்சர்'],
      te: ['జగ్', 'పిచ్చర్'],
      mr: ['जग', 'पिचर'],
    },
  ],
  [
    ['bucket'],
    {
      kn: ['ಬಕೆಟ್', 'ಬಾಲ್ದಿ'],
      hi: ['बाल्टी', 'बकेट'],
      ta: ['வாளி', 'பக்கெட்'],
      te: ['బకెట్', 'బక్కెట్'],
      mr: ['बादली', 'बकेट'],
    },
  ],
  [
    ['pan', 'frying pan'],
    {
      kn: ['ಪ್ಯಾನ್', 'ಬಾಣಲೆ'],
      hi: ['कड़ाही', 'पैन', 'तवा'],
      ta: ['கடாய்', 'பேன்'],
      te: ['పాన్', 'బాణలి'],
      mr: ['कढई', 'पॅन'],
    },
  ],
  [
    ['kettle'],
    { kn: ['ಕೆಟಲ್'], hi: ['केतली', 'कैटल'], ta: ['கெட்டில்'], te: ['కెటిల్'], mr: ['किटली', 'केटल'] },
  ],
  [
    ['tiffin box', 'lunch box', 'lunchbox'],
    {
      kn: ['ಟಿಫಿನ್ ಬಾಕ್ಸ್', 'ಊಟದ ಡಬ್ಬಿ'],
      hi: ['टिफिन', 'टिफिन बॉक्स'],
      ta: ['டிபன் பாக்ஸ்', 'டிஃபின் பெட்டி'],
      te: ['టిఫిన్ బాక్స్', 'లంచ్ బాక్స్'],
      mr: ['डबा', 'टिफिन'],
    },
  ],
  // Food and drink
  [
    ['water'],
    { kn: ['ನೀರು'], hi: ['पानी'], ta: ['தண்ணீர்', 'நீர்'], te: ['నీళ్లు', 'నీరు'], mr: ['पाणी'] },
  ],
  [['milk'], { kn: ['ಹಾಲು'], hi: ['दूध'], ta: ['பால்'], te: ['పాలు'], mr: ['दूध'] }],
  [
    ['rice'],
    {
      kn: ['ಅನ್ನ', 'ಅಕ್ಕಿ'],
      hi: ['चावल'],
      ta: ['சாதம்', 'அரிசி'],
      te: ['అన్నం', 'బియ్యం'],
      mr: ['भात', 'तांदूळ'],
    },
  ],
  [['egg'], { kn: ['ಮೊಟ್ಟೆ'], hi: ['अंडा'], ta: ['முட்டை'], te: ['గుడ్డు'], mr: ['अंडे'] }],
  [
    ['banana'],
    { kn: ['ಬಾಳೆಹಣ್ಣು'], hi: ['केला'], ta: ['வாழைப்பழம்'], te: ['అరటిపండు'], mr: ['केळं', 'केळे'] },
  ],
  [['apple'], { kn: ['ಸೇಬು'], hi: ['सेब'], ta: ['ஆப்பிள்'], te: ['ఆపిల్'], mr: ['सफरचंद'] }],
  [['mango'], { kn: ['ಮಾವಿನಹಣ್ಣು'], hi: ['आम'], ta: ['மாம்பழம்'], te: ['మామిడిపండు'], mr: ['आंबा'] }],
  [
    ['orange'],
    {
      kn: ['ಕಿತ್ತಳೆ', 'ಆರೆಂಜ್'],
      hi: ['संतरा', 'ऑरेंज'],
      ta: ['ஆரஞ்சு'],
      te: ['నారింజ', 'ఆరెంజ్'],
      mr: ['संत्रे', 'ऑरेंज'],
    },
  ],
  [
    ['biscuit', 'cookie'],
    { kn: ['ಬಿಸ್ಕತ್ತು', 'ಬಿಸ್ಕೆಟ್'], hi: ['बिस्कुट'], ta: ['பிஸ்கட்'], te: ['బిస్కెట్'], mr: ['बिस्कीट'] },
  ],
  [
    ['bread'],
    {
      kn: ['ಬ್ರೆಡ್'],
      hi: ['ब्रेड', 'डबल रोटी'],
      ta: ['பிரெட்', 'ரொட்டி'],
      te: ['బ్రెడ్'],
      mr: ['ब्रेड', 'पाव'],
    },
  ],
  [
    ['chocolate'],
    { kn: ['ಚಾಕೊಲೇಟ್', 'ಚಾಕೋಲೇಟ್'], hi: ['चॉकलेट'], ta: ['சாக்லேட்'], te: ['చాక్లెట్'], mr: ['चॉकलेट'] },
  ],
  [
    ['tea'],
    {
      kn: ['ಚಹಾ', 'ಟೀ'],
      hi: ['चाय'],
      ta: ['தேநீர்', 'டீ', 'டீ'],
      te: ['టీ', 'తేనీరు'],
      mr: ['चहा', 'टी'],
    },
  ],
  [
    ['juice'],
    {
      kn: ['ಜ್ಯೂಸ್', 'ರಸ'],
      hi: ['जूस', 'रस'],
      ta: ['ஜூஸ்', 'சாறு'],
      te: ['జ్యూస్', 'రసం'],
      mr: ['ज्यूस', 'रस'],
    },
  ],
  // School and play
  [
    ['book'],
    {
      kn: ['ಪುಸ್ತಕ', 'ಬುಕ್'],
      hi: ['किताब', 'बुक'],
      ta: ['புத்தகம்', 'புக்'],
      te: ['పుస్తకం', 'బుక్'],
      mr: ['पुस्तक', 'वही', 'बुक'],
    },
  ],
  [
    ['pen'],
    { kn: ['ಪೆನ್', 'ಲೇಖನಿ'], hi: ['पेन', 'कलम'], ta: ['பேனா'], te: ['పెన్', 'పెన్ను'], mr: ['पेन', 'लेखणी'] },
  ],
  [
    ['pencil'],
    { kn: ['ಪೆನ್ಸಿಲ್'], hi: ['पेंसिल'], ta: ['பென்சில்'], te: ['పెన్సిల్'], mr: ['पेन्सिल', 'पेन्सिल्'] },
  ],
  [
    ['eraser', 'rubber'],
    {
      kn: ['ರಬ್ಬರ್', 'ಅಳಿಸುವ ರಬ್ಬರ್'],
      hi: ['रबर'],
      ta: ['அழிப்பான்', 'ரப்பர்'],
      te: ['రబ్బరు', 'ఎరేజర్'],
      mr: ['खोडरबर', 'रबर'],
    },
  ],
  [
    ['ruler'],
    {
      kn: ['ಸ್ಕೇಲ್', 'ರೂಲರ್'],
      hi: ['स्केल', 'पटरी'],
      ta: ['அளவுகோல்', 'ஸ்கேல்'],
      te: ['స్కేల్', 'రూలర్'],
      mr: ['पट्टी', 'स्केल'],
    },
  ],
  [
    ['bag', 'school bag', 'backpack'],
    {
      kn: ['ಬ್ಯಾಗ್', 'ಚೀಲ'],
      hi: ['बैग', 'थैला'],
      ta: ['பை', 'பேக்'],
      te: ['బ్యాగ్', 'సంచి'],
      mr: ['बॅग', 'पिशवी'],
    },
  ],
  [
    ['ball'],
    { kn: ['ಚೆಂಡು', 'ಬಾಲ್'], hi: ['गेंद', 'बॉल'], ta: ['பந்து'], te: ['బంతి', 'బాల్'], mr: ['चेंडू', 'बॉल'] },
  ],
  [
    ['balloon'],
    { kn: ['ಬಲೂನು', 'ಬಲೂನ್'], hi: ['गुब्बारा'], ta: ['பலூன்'], te: ['బెలూన్', 'బుడగ'], mr: ['फुगा'] },
  ],
  [['doll'], { kn: ['ಗೊಂಬೆ'], hi: ['गुड़िया'], ta: ['பொம்மை'], te: ['బొమ్మ'], mr: ['बाहुली'] }],
  [
    ['toy'],
    {
      kn: ['ಆಟಿಕೆ', 'ಗೊಂಬೆ'],
      hi: ['खिलौना'],
      ta: ['பொம்மை', 'விளையாட்டுப் பொருள்'],
      te: ['బొమ్మ', 'ఆట వస్తువు'],
      mr: ['खेळणे'],
    },
  ],
  [['scissors'], { kn: ['ಕತ್ತರಿ'], hi: ['कैंची'], ta: ['கத்தரிக்கோல்'], te: ['కత్తెర'], mr: ['कात्री'] }],
  [
    ['blackboard'],
    {
      kn: ['ಕಪ್ಪುಹಲಗೆ', 'ಬ್ಲ್ಯಾಕ್ಬೋರ್ಡ್'],
      hi: ['ब्लैकबोर्ड', 'तख्ता'],
      ta: ['கரும்பலகை', 'பிளாக்போர்டு'],
      te: ['బ్లాక్బోర్డ్', 'నల్లబల్ల'],
      mr: ['फळा', 'ब्लॅकबोर्ड'],
    },
  ],
  // Electronics and appliances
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
  [['tv', 'television'], { kn: ['ಟಿವಿ'], hi: ['टीवी'], ta: ['டிவி'], te: ['టీవీ'], mr: ['टीव्ही'] }],
  [
    ['remote', 'remote control'],
    { kn: ['ರಿಮೋಟ್'], hi: ['रिमोट'], ta: ['ரிமோட்'], te: ['రిమోట్'], mr: ['रिमोट'] },
  ],
  [['laptop'], { kn: ['ಲ್ಯಾಪ್ಟಾಪ್'], hi: ['लैपटॉप'], ta: ['லேப்டாப்'], te: ['ల్యాప్టాప్'], mr: ['लॅपटॉप'] }],
  [
    ['fridge', 'refrigerator'],
    { kn: ['ಫ್ರಿಡ್ಜ್'], hi: ['फ्रिज'], ta: ['ஃபிரிட்ஜ்'], te: ['ఫ్రిజ్'], mr: ['फ्रीज'] },
  ],
  // Clothes and bathroom
  [
    ['slipper', 'slippers', 'chappal', 'sandal'],
    { kn: ['ಚಪ್ಪಲಿ'], hi: ['चप्पल'], ta: ['செருப்பு'], te: ['చెప్పులు', 'చెప్పు'], mr: ['चप्पल'] },
  ],
  [
    ['shoe', 'shoes'],
    {
      kn: ['ಶೂ', 'ಬೂಟು'],
      hi: ['जूता', 'जूते'],
      ta: ['ஷூ', 'காலணி'],
      te: ['షూ', 'బూటు'],
      mr: ['बूट', 'शूज'],
    },
  ],
  [
    ['toothbrush'],
    {
      kn: ['ಟೂತ್ಬ್ರಷ್', 'ಬ್ರಷ್'],
      hi: ['ब्रश', 'टूथब्रश'],
      ta: ['பிரஷ்', 'டூத்பிரஷ்'],
      te: ['బ్రష్', 'టూత్బ్రష్'],
      mr: ['ब्रश', 'टूथब्रश'],
    },
  ],
  [
    ['towel'],
    {
      kn: ['ಟವೆಲ್'],
      hi: ['तौलिया', 'टॉवेल'],
      ta: ['துண்டு', 'டவல்'],
      te: ['టవల్', 'తువ్వాలు'],
      mr: ['टॉवेल'],
    },
  ],
  // Vehicles
  [['bus'], { kn: ['ಬಸ್'], hi: ['बस'], ta: ['பஸ்', 'பேருந்து'], te: ['బస్సు', 'బస్'], mr: ['बस'] }],
  [['car'], { kn: ['ಕಾರ್'], hi: ['कार', 'गाड़ी'], ta: ['கார்'], te: ['కారు'], mr: ['कार', 'गाडी'] }],
  [
    ['bicycle', 'cycle', 'bike'],
    { kn: ['ಸೈಕಲ್'], hi: ['साइकिल'], ta: ['சைக்கிள்'], te: ['సైకిల్'], mr: ['सायकल'] },
  ],
  // Animals, nature, home
  [['cat'], { kn: ['ಬೆಕ್ಕು'], hi: ['बिल्ली'], ta: ['பூனை'], te: ['పిల్లి'], mr: ['मांजर'] }],
  [['dog'], { kn: ['ನಾಯಿ'], hi: ['कुत्ता'], ta: ['நாய்'], te: ['కుక్క'], mr: ['कुत्रा'] }],
  [['cow'], { kn: ['ಹಸು'], hi: ['गाय'], ta: ['பசு', 'மாடு'], te: ['ఆవు'], mr: ['गाय'] }],
  [
    ['bird'],
    {
      kn: ['ಹಕ್ಕಿ', 'ಪಕ್ಷಿ'],
      hi: ['चिड़िया', 'पक्षी'],
      ta: ['பறவை'],
      te: ['పక్షి'],
      mr: ['पक्षी', 'चिमणी'],
    },
  ],
  [['tree'], { kn: ['ಮರ'], hi: ['पेड़'], ta: ['மரம்'], te: ['చెట్టు'], mr: ['झाड'] }],
  [['flower'], { kn: ['ಹೂವು'], hi: ['फूल'], ta: ['பூ'], te: ['పువ్వు'], mr: ['फूल'] }],
  // ಗಿಡ is the everyday Kannada word; the formal ಸಸ್ಯ stays accepted (AI-assisted review, 24 Dec 2026)
  [
    ['plant', 'house plant', 'potted plant'],
    {
      kn: ['ಗಿಡ', 'ಸಸ್ಯ'],
      hi: ['पौधा'],
      ta: ['செடி', 'தாவரம்'],
      te: ['మొక్క'],
      mr: ['रोप', 'झाड'],
    },
  ],
  [
    ['moon'],
    {
      kn: ['ಚಂದ್ರ'],
      hi: ['चाँद', 'चांद'],
      ta: ['நிலா'],
      te: ['చంద్రుడు', 'చందమామ'],
      mr: ['चंद्र', 'चांद'],
    },
  ],
  [['sun'], { kn: ['ಸೂರ್ಯ'], hi: ['सूरज'], ta: ['சூரியன்'], te: ['సూర్యుడు'], mr: ['सूर्य'] }],
  [['house', 'home'], { kn: ['ಮನೆ'], hi: ['घर'], ta: ['வீடு'], te: ['ఇల్లు'], mr: ['घर'] }],
];

const LANGS: Lang[] = ['kn', 'hi', 'ta', 'te', 'mr'];
const stem = (w: string) => w.toLowerCase().replace(/e?s$/, '');
/** label key → language → accepted words (normalized) and the preferred word as written. */
const INDEX = new Map<string, { accepted: Set<string>; preferred?: string }>();
const slot = (label: string, lang: string) => {
  const key = `${lang}|${stem(label)}`;
  let e = INDEX.get(key);
  if (!e) INDEX.set(key, (e = { accepted: new Set() }));
  return e;
};
for (const [labels, words] of ENTRIES)
  for (const lang of LANGS)
    for (const label of labels) {
      const list = words[lang] ?? [];
      const e = slot(label, lang);
      if (list.length) e.preferred ??= list[0];
      for (const w of list) e.accepted.add(normalizeWord(w));
    }
// Loanwords from loanwords.ts count as accepted for their labels; the first one is the preferred
// word only where the lexicon above has no entry for that label and language.
for (const label of LOANWORD_LABELS)
  for (const lang of LANGS) {
    const list = loanwordsFor(label, lang);
    if (!list.length) continue;
    const e = slot(label, lang);
    e.preferred ??= list[0];
    for (const w of list) e.accepted.add(normalizeWord(w));
  }

const keys = (label: string, language: string) => {
  const words = label.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return [...new Set([words.join(' '), words[words.length - 1] ?? ''])].map(
    (h) => `${language}|${stem(h)}`,
  );
};
/** The entry for the whole label first, then for its last word ("water bottle" → "bottle"); `exact` says which. */
const entry = (label: string, language: string) => {
  const [whole, head] = keys(label, language);
  const a = INDEX.get(whole);
  if (a?.accepted.size) return { e: a, exact: true };
  const b = head ? INDEX.get(head) : undefined;
  return b?.accepted.size ? { e: b, exact: false } : undefined;
};

export type Verdict =
  | { kind: 'known' }
  /** The label is in the lexicon but this word is not one of its words: use `word` instead. */
  | { kind: 'replace'; word: string }
  /** The label is not in the lexicon: another check has to decide. */
  | { kind: 'unknown' };

/** What the lexicon says about a home word for an English label on a `language` board. */
export function lexiconVerdict(word: string, label: string, language: string): Verdict {
  const hit = entry(label, language);
  if (!hit) return { kind: 'unknown' };
  const w = normalizeWord(word);
  if (w && hit.e.accepted.has(w)) return { kind: 'known' };
  // Only a label the lexicon knows by its whole name is replaced: "apple juice" must not become "juice".
  return hit.exact && hit.e.preferred
    ? { kind: 'replace', word: hit.e.preferred }
    : { kind: 'unknown' };
}

/** Labels the lexicon covers (any language), for tests and the docs. */
export const LEXICON_LABELS = [...new Set(ENTRIES.flatMap(([labels]) => labels))];
export const lexiconWords = (label: string, language: string) => [
  ...(entry(label, language)?.e.accepted ?? []),
];
