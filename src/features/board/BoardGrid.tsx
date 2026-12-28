import { CATEGORY_COLORS, coreIcon, type Category } from '../../lib/grid';

export type TileCard = {
  id: string;
  label: string;
  labelLocal?: string | null;
  language: string;
  category: string;
  imageKey: string;
  gridRow: number;
  gridCol: number;
  isCore: boolean;
  hidden?: boolean | null;
};

/** Emoji for core words, otherwise the cached photo (or a calm placeholder until it arrives). */
export function CardImage({ card, images }: { card: TileCard; images: Record<string, string> }) {
  const icon = coreIcon(card.imageKey);
  const url = images[card.imageKey];
  if (icon)
    return (
      <span aria-hidden className="text-[2.2rem] leading-none">
        {icon}
      </span>
    );
  if (url)
    return <img src={url} alt="" className="h-full min-h-0 w-full rounded-lg object-contain" />;
  return <span aria-hidden className="h-full w-full rounded-lg bg-slate-100" />;
}

function Tile({
  card,
  images,
  onTap,
  selected,
  glow,
  big,
  xl,
}: {
  card: TileCard;
  images: Record<string, string>;
  onTap: (card: TileCard) => void;
  selected?: boolean;
  glow?: boolean;
  big?: boolean;
  /** A tile on the 2 × 2 board: words sized to match it. */
  xl?: boolean;
}) {
  const long = (card.labelLocal || card.label).length > 9;
  const wordSize = xl
    ? long
      ? 'text-2xl sm:text-3xl'
      : 'text-3xl sm:text-5xl'
    : long
      ? 'text-sm'
      : big
        ? 'text-xl'
        : 'text-base';
  return (
    <button
      type="button"
      onClick={() => onTap(card)}
      aria-pressed={selected}
      aria-label={card.labelLocal ? `${card.labelLocal} ${card.label}` : card.label}
      className={`flex aspect-square min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl bg-white p-1 text-center ${big ? 'border-8' : 'border-4'}  focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
        card.hidden ? 'opacity-40' : ''
      } ${selected ? 'ring-4 ring-slate-900' : ''} ${
        // A soft halo only: no animation, and the card keeps its cell.
        glow ? 'shadow-[0_0_14px_5px_rgba(251,191,36,0.85)]' : ''
      }`}
      style={{ borderColor: CATEGORY_COLORS[card.category as Category] }}
    >
      <span className="flex min-h-0 w-full flex-1 items-center justify-center">
        <CardImage card={card} images={images} />
      </span>
      <span
        className={`line-clamp-2 w-full leading-tight font-bold break-words ${big ? 'text-black ' : ''}${wordSize}`}
      >
        {card.labelLocal || card.label}
      </span>
      {card.labelLocal && card.labelLocal !== card.label && (
        <span
          className={`w-full truncate leading-tight text-slate-700 ${xl ? 'text-lg sm:text-2xl' : 'text-xs'}`}
        >
          {card.label}
        </span>
      )}
    </button>
  );
}

/**
 * Core row on top, then the board in fixed reading order. Empty and hidden cells stay blank,
 * so every card keeps its position (product rule 1).
 */
export function BoardGrid({
  cards,
  columns,
  rows,
  images,
  onTap,
  selectedId,
  showHidden = false,
  glowIds,
  big = false,
  needs,
}: {
  cards: readonly TileCard[];
  columns: number;
  rows: number;
  images: Record<string, string>;
  onTap: (card: TileCard) => void;
  selectedId?: string;
  showHidden?: boolean;
  glowIds?: ReadonlySet<string>;
  /** Larger words and thicker high-contrast edges: for low vision or shaky hands. */
  big?: boolean;
  /** Quick needs (pain, toilet, water…) shown above everything else. */
  needs?: readonly TileCard[];
}) {
  const core = cards.filter((c) => c.isCore).sort((a, b) => a.gridCol - b.gridCol);
  const at = new Map(
    cards
      .filter((c) => !c.isCore && (showHidden || !c.hidden))
      .map((c) => [`${c.gridRow},${c.gridCol}`, c]),
  );
  const cells = Array.from({ length: rows * columns }, (_, i) =>
    at.get(`${Math.floor(i / columns)},${i % columns}`),
  );

  const tile = (c: TileCard, xl = false) => (
    <Tile
      key={c.id}
      card={c}
      images={images}
      onTap={onTap}
      selected={c.id === selectedId}
      glow={glowIds?.has(c.id)}
      big={big}
      xl={xl}
    />
  );
  return (
    <div className="space-y-2">
      {!!needs?.length && (
        <div aria-label="Quick needs" role="group" className="grid grid-cols-4 gap-1">
          {needs.map((c) => tile(c))}
        </div>
      )}
      <div
        aria-label="Core words"
        role="group"
        className={`grid grid-cols-4 gap-1 ${big ? '' : 'sm:grid-cols-8'}`}
      >
        {core.map((c) => tile(c))}
      </div>
      <div
        aria-label="Picture cards"
        role="group"
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {cells.map((c, i) =>
          c ? (
            tile(c, columns === 2)
          ) : (
            <div
              key={`empty-${i}`}
              aria-hidden
              className="aspect-square rounded-xl border-2 border-dashed border-slate-200"
            />
          ),
        )}
      </div>
    </div>
  );
}

/** Big red HELP: sounds an alarm on this device and calls the caregiver wherever Bol can reach. */
export function HelpButton({ onHelp }: { onHelp: () => void }) {
  return (
    <button
      type="button"
      onClick={onHelp}
      className="mt-2 flex min-h-24 w-full items-center justify-center gap-3 rounded-2xl bg-red-700 text-4xl font-black tracking-wide text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
    >
      <span aria-hidden>🔔</span> HELP
    </button>
  );
}

/** Up to 6 tapped cards, spoken together with Speak. */
export function SentenceStrip({
  sentence,
  images,
  onSpeak,
  onUndo,
  onClear,
}: {
  sentence: readonly TileCard[];
  images: Record<string, string>;
  onSpeak: () => void;
  onUndo: () => void;
  onClear: () => void;
}) {
  const button =
    'min-h-16 min-w-16 rounded-xl px-3 text-lg font-bold disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-slate-900';
  return (
    <div className="sticky top-0 z-10 flex items-center gap-2 bg-slate-50/95 py-2">
      <ol
        aria-label="Sentence"
        className="flex min-h-16 flex-1 items-center gap-1 overflow-x-auto rounded-xl border-2 border-slate-300 bg-white p-1"
      >
        {sentence.map((c, i) => (
          <li key={i} className="flex h-14 w-14 shrink-0 flex-col items-center justify-center">
            <span className="flex h-8 w-8 items-center justify-center text-[1.4rem]">
              <CardImage card={c} images={images} />
            </span>
            <span className="w-full truncate text-center text-xs font-semibold">
              {c.labelLocal || c.label}
            </span>
          </li>
        ))}
      </ol>
      <button
        onClick={onSpeak}
        disabled={!sentence.length}
        className={`${button} bg-green-700 text-white`}
      >
        Speak
      </button>
      <button
        onClick={onUndo}
        disabled={!sentence.length}
        aria-label="Undo last word"
        className={`${button} bg-white text-slate-900 ring-2 ring-slate-300`}
      >
        ↶
      </button>
      <button
        onClick={onClear}
        disabled={!sentence.length}
        aria-label="Clear sentence"
        className={`${button} bg-white text-slate-900 ring-2 ring-slate-300`}
      >
        ✕
      </button>
    </div>
  );
}
