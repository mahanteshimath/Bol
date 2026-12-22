import { useRef, useState, type PointerEvent } from 'react';
import { CATEGORY_COLORS, type Category } from '../../lib/grid';
import type { Box } from '../../lib/media';

const MIN_SIDE = 0.05; // A drawn box smaller than 5% of the photo is a stray tap.
const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);

type Shown = { id: string; box: Box; category: Category; checked: boolean };

/** The photo with a numbered box per card. While `drawing`, dragging on it adds a box of your own. */
export function SceneBoxes({
  url,
  items,
  drawing,
  onDraw,
}: {
  url: string;
  items: readonly Shown[];
  drawing: boolean;
  onDraw: (box: Box) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const from = useRef<{ x: number; y: number }>(undefined);
  const [draft, setDraft] = useState<Box>();

  const point = (e: PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - r.left) / r.width),
      y: clamp01((e.clientY - r.top) / r.height),
    };
  };
  const boxOf = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  });

  function finish() {
    if (draft && draft.width >= MIN_SIDE && draft.height >= MIN_SIDE) onDraw(draft);
    from.current = undefined;
    setDraft(undefined);
  }

  const place = (b: Box) => ({
    left: `${b.left * 100}%`,
    top: `${b.top * 100}%`,
    width: `${b.width * 100}%`,
    height: `${b.height * 100}%`,
  });
  return (
    <div
      ref={frame}
      // Touch scrolling only stops while drawing, so the page still scrolls normally otherwise.
      className={`relative mx-auto w-full max-w-xl select-none ${drawing ? 'cursor-crosshair touch-none' : ''}`}
      onPointerDown={(e) => {
        if (!drawing) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = point(e);
      }}
      onPointerMove={(e) => from.current && setDraft(boxOf(from.current, point(e)))}
      onPointerUp={finish}
      onPointerCancel={() => {
        from.current = undefined;
        setDraft(undefined);
      }}
    >
      <img
        src={url}
        alt="Your photo, with a box around each card"
        className="block w-full rounded-xl"
        draggable={false}
      />
      {items.map(
        (item, i) =>
          // A card made from the whole photo needs no box.
          (item.box.width < 0.98 || item.box.height < 0.98) && (
            <div
              key={item.id}
              aria-hidden
              className={`absolute rounded-md border-4 ${item.checked ? '' : 'border-dashed opacity-50'}`}
              style={{ ...place(item.box), borderColor: CATEGORY_COLORS[item.category] }}
            >
              <span className="absolute -top-px -left-px rounded-br-md bg-slate-900 px-1.5 text-sm font-bold text-white">
                {i + 1}
              </span>
            </div>
          ),
      )}
      {draft && (
        <div
          aria-hidden
          className="absolute rounded-md border-4 border-dashed border-slate-900 bg-white/30"
          style={place(draft)}
        />
      )}
    </div>
  );
}
