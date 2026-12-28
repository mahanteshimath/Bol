export type Language = 'kn' | 'hi' | 'en' | 'ta' | 'te' | 'mr';
export type Category = 'people' | 'actions' | 'things' | 'describing' | 'social' | 'places';

export const LANGUAGES: Record<Language, string> = {
  kn: 'Kannada',
  hi: 'Hindi',
  en: 'English',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
};

export const CATEGORY_COLORS: Record<Category, string> = {
  people: '#EAB308',
  actions: '#16A34A',
  things: '#EA580C',
  describing: '#2563EB',
  social: '#DB2777',
  places: '#9333EA',
};

export const GRID_SIZES = [
  { columns: 2, rows: 2 }, // Beginners: four extra-large tiles.
  { columns: 3, rows: 4 },
  { columns: 4, rows: 5 },
  { columns: 5, rows: 6 },
] as const;

type CoreWord = {
  id: string;
  label: string;
  icon: string;
  category: Category;
  local: Record<Language, string>;
};

export const CORE_WORDS: readonly CoreWord[] = [
  {
    id: 'i-want',
    label: 'I want',
    icon: '🙋',
    category: 'actions',
    local: {
      kn: 'ನನಗೆ ಬೇಕು',
      hi: 'मुझे चाहिए',
      en: 'I want',
      ta: 'எனக்கு வேணும்',
      te: 'నాకు కావాలి',
      mr: 'मला हवं',
    },
  },
  {
    id: 'more',
    label: 'more',
    icon: '➕',
    category: 'describing',
    local: { kn: 'ಇನ್ನೂ', hi: 'और', en: 'more', ta: 'இன்னும்', te: 'ఇంకా', mr: 'अजून' },
  },
  {
    id: 'stop',
    label: 'stop',
    icon: '✋',
    category: 'actions',
    local: { kn: 'ನಿಲ್ಲಿಸು', hi: 'रुको', en: 'stop', ta: 'நிறுத்து', te: 'ఆపు', mr: 'थांब' },
  },
  {
    id: 'help',
    label: 'help',
    icon: '🤝',
    category: 'actions',
    local: { kn: 'ಸಹಾಯ', hi: 'मदद', en: 'help', ta: 'உதவி', te: 'సహాయం', mr: 'मदत' },
  },
  {
    id: 'all-done',
    label: 'all done',
    icon: '✅',
    category: 'social',
    local: { kn: 'ಮುಗೀತು', hi: 'हो गया', en: 'all done', ta: 'முடிஞ்சது', te: 'అయిపోయింది', mr: 'झालं' },
  },
  {
    id: 'yes',
    label: 'yes',
    icon: '👍',
    category: 'social',
    local: { kn: 'ಹೌದು', hi: 'हाँ', en: 'yes', ta: 'ஆமா', te: 'అవును', mr: 'हो' },
  },
  {
    id: 'no',
    label: 'no',
    icon: '👎',
    category: 'social',
    local: { kn: 'ಇಲ್ಲ', hi: 'नहीं', en: 'no', ta: 'இல்ல', te: 'వద్దు', mr: 'नाही' },
  },
  {
    id: 'go',
    label: 'go',
    icon: '➡️',
    category: 'actions',
    local: { kn: 'ಹೋಗು', hi: 'चलो', en: 'go', ta: 'போ', te: 'వెళ్ళు', mr: 'चल' },
  },
];

/**
 * Quick needs for adults (after a stroke, paralysis, in old age). Not stored as cards: they show
 * above the board when switched on, and are spoken by the phone's voice.
 */
export const NEEDS_WORDS: readonly CoreWord[] = [
  {
    id: 'pain',
    label: 'pain',
    icon: '🤕',
    category: 'describing',
    local: { kn: 'ನೋವು', hi: 'दर्द', en: 'pain', ta: 'வலி', te: 'నొప్పి', mr: 'दुखतंय' },
  },
  {
    id: 'toilet',
    label: 'toilet',
    icon: '🚽',
    category: 'places',
    local: { kn: 'ಟಾಯ್ಲೆಟ್', hi: 'टॉयलेट', en: 'toilet', ta: 'டாய்லெட்', te: 'టాయిలెట్', mr: 'टॉयलेट' },
  },
  {
    id: 'water',
    label: 'water',
    icon: '💧',
    category: 'things',
    local: { kn: 'ನೀರು', hi: 'पानी', en: 'water', ta: 'தண்ணீர்', te: 'నీళ్ళు', mr: 'पाणी' },
  },
  {
    id: 'medicine',
    label: 'medicine',
    icon: '💊',
    category: 'things',
    local: { kn: 'ಔಷಧಿ', hi: 'दवा', en: 'medicine', ta: 'மருந்து', te: 'మందు', mr: 'औषध' },
  },
  {
    id: 'turn-me',
    label: 'turn me',
    icon: '🔄',
    category: 'actions',
    local: {
      kn: 'ತಿರುಗಿಸಿ',
      hi: 'करवट दिलाओ',
      en: 'turn me',
      ta: 'திருப்பி விடு',
      te: 'తిప్పండి',
      mr: 'कूस बदला',
    },
  },
  {
    id: 'hot',
    label: 'too hot',
    icon: '🥵',
    category: 'describing',
    local: { kn: 'ಸೆಖೆ', hi: 'गर्मी', en: 'too hot', ta: 'வெக்கை', te: 'వేడి', mr: 'गरम' },
  },
  {
    id: 'cold',
    label: 'too cold',
    icon: '🥶',
    category: 'describing',
    local: { kn: 'ಚಳಿ', hi: 'ठंड', en: 'too cold', ta: 'குளிரு', te: 'చలి', mr: 'थंडी' },
  },
  {
    id: 'call',
    label: 'call someone',
    icon: '📣',
    category: 'social',
    local: { kn: 'ಕರೆಯಿರಿ', hi: 'बुलाओ', en: 'call someone', ta: 'கூப்பிடு', te: 'పిలవండి', mr: 'बोलवा' },
  },
];

/** Quick-need tiles in the board's home language. Ids start with "need:" so usage can tell them apart. */
export const needCards = (language: Language) =>
  NEEDS_WORDS.map((w, i) => ({
    id: `need:${w.id}`,
    label: w.label,
    labelLocal: w.local[language],
    language,
    category: w.category,
    imageKey: BUILTIN_PREFIX + w.id,
    gridRow: 0,
    gridCol: i,
    isCore: true,
  }));

export const BUILTIN_PREFIX = 'builtin:';
export const coreIcon = (imageKey: string) =>
  [...CORE_WORDS, ...NEEDS_WORDS].find((w) => BUILTIN_PREFIX + w.id === imageKey)?.icon;

export type Cell = { gridRow: number; gridCol: number };
type Placed = Cell & { isCore: boolean };

/** The 8 core-word cards. They live in their own fixed row (gridRow 0, gridCol 0–7), outside the board grid. */
export function seedCoreCards(language: Language) {
  return CORE_WORDS.map((w, i) => ({
    label: w.label,
    labelLocal: w.local[language],
    language,
    category: w.category,
    imageKey: BUILTIN_PREFIX + w.id,
    audioSource: 'none' as const,
    gridRow: 0,
    gridCol: i,
    isCore: true,
  }));
}

/** Free board cells in reading order. Hidden cards keep their cell so un-hiding never collides. */
export function freeCells(cards: readonly Placed[], columns: number, rows: number): Cell[] {
  const taken = new Set(cards.filter((c) => !c.isCore).map((c) => `${c.gridRow},${c.gridCol}`));
  const free: Cell[] = [];
  for (let gridRow = 0; gridRow < rows; gridRow++)
    for (let gridCol = 0; gridCol < columns; gridCol++)
      if (!taken.has(`${gridRow},${gridCol}`)) free.push({ gridRow, gridCol });
  return free;
}

/** The same word however it was typed: "Cup", "cup " and "cups" are one. */
export const wordKey = (label: string) => label.toLowerCase().trim().replace(/e?s$/, '');

/**
 * Which suggested cards start ticked: not the ones already on the board, and no more than the board
 * has room for.
 */
export function defaultTicks(
  labels: readonly string[],
  onBoard: ReadonlySet<string>,
  free: number,
) {
  let left = free;
  return labels.map((label) => left > 0 && !onBoard.has(wordKey(label)) && left-- > 0);
}

/**
 * Resizing never moves a card, so a size is only allowed if every placed card still fits. Hidden
 * cards count too: they keep their cell, which must still exist when they are shown again.
 */
export function canResize(cards: readonly Placed[], columns: number, rows: number) {
  return cards.every((c) => c.isCore || (c.gridRow < rows && c.gridCol < columns));
}
