import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_COLORS } from '../../lib/grid';
import { SceneBoxes } from '../board/SceneBoxes';
import { useDemo } from './data';

const button =
  'inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-lg font-semibold disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-slate-900';

/** A scripted Snap a scene: a real result, computed earlier, for one sample photo. */
export default function DemoScene() {
  const demo = useDemo();
  const [shown, setShown] = useState(false);
  const [ticked, setTicked] = useState(() => new Set(demo.scene.cards.map((c) => c.id)));
  const [added, setAdded] = useState<number>();
  const items = demo.scene.cards.map((c) => ({ ...c, checked: ticked.has(c.id) }));
  const onBoard = demo.scene.cards.every((c) => demo.cards.some((x) => x.id === c.id));

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Snap a scene</h1>
      <p className="text-lg">
        On your own board you take one photo of a table or a room. Bol finds the things in it and
        makes picture cards in about 10 seconds, and you can change every word before anything is
        saved.
      </p>

      {!shown ? (
        <>
          <img
            src={demo.scene.photo}
            alt="A breakfast table with pancakes, a blue and white pitcher, hot chocolate and a fork"
            className="mx-auto block w-full max-w-xl rounded-xl"
          />
          <button
            type="button"
            onClick={() => setShown(true)}
            className={`${button} bg-green-700 text-white`}
          >
            Find the things in this photo
          </button>
        </>
      ) : (
        <>
          <p role="status" className="rounded-xl bg-slate-100 p-3 text-slate-800">
            Sample result: Amazon Rekognition found the objects and Amazon Nova Lite named them,
            earlier, for this photo. The demo itself never calls AWS.
          </p>
          <SceneBoxes url={demo.scene.photo} items={items} drawing={false} onDraw={() => {}} />
          <ol aria-label="Suggested cards" className="space-y-3">
            {items.map((item, n) => (
              <li
                key={item.id}
                className="flex items-center gap-3 rounded-xl border-l-8 bg-white p-3 shadow-sm"
                style={{ borderColor: CATEGORY_COLORS[item.category] }}
              >
                <span className="text-sm font-bold">{n + 1}</span>
                <input
                  type="checkbox"
                  checked={item.checked}
                  disabled={onBoard}
                  onChange={(e) =>
                    setTicked((t) => {
                      const next = new Set(t);
                      if (e.target.checked) next.add(item.id);
                      else next.delete(item.id);
                      return next;
                    })
                  }
                  aria-label={`Add card ${n + 1}: ${item.label}`}
                  className="h-7 w-7"
                />
                <img
                  src={demo.images[item.imageKey]}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded-lg object-cover"
                />
                <p className="min-w-0 text-lg font-bold">
                  {item.labelLocal}
                  <span className="block text-base font-normal text-slate-700">{item.label}</span>
                </p>
              </li>
            ))}
          </ol>
          {added === undefined && !onBoard ? (
            <button
              type="button"
              disabled={ticked.size === 0}
              onClick={() => setAdded(demo.addScene(items.filter((i) => i.checked)))}
              className={`${button} bg-green-700 text-white`}
            >
              Add {ticked.size} card{ticked.size === 1 ? '' : 's'} to {demo.childName}&apos;s board
            </button>
          ) : (
            <p role="status" className="rounded-xl bg-green-50 p-4 text-lg text-green-900">
              {added ?? 0} cards added in the next free spaces. Nothing else moved.{' '}
              <Link to="/demo" className="font-semibold underline">
                Open the board
              </Link>{' '}
              and tap them.
            </p>
          )}
        </>
      )}
    </section>
  );
}
