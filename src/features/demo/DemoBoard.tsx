import { useEffect, useReducer, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAccess } from '../../hooks/useAccess';
import { needCards, type Language } from '../../lib/grid';
import { callForHelp } from '../../lib/help';
import { sentenceReducer } from '../../lib/sentence';
import { voice } from '../../lib/voice';
import { BoardGrid, HelpButton, SentenceStrip, type TileCard } from '../board/BoardGrid';
import { useDemo } from './data';

const SCAN = [0, 1000, 1500, 2000, 3000];
const DWELL = [0, 800, 1200, 2000];
const seconds = (ms: number) => (ms ? `${ms / 1000} s` : 'Off');

/**
 * Arjun's board, the same grid and sentence strip as the real board. The access options live in
 * the address (?scan=1500&dwell=1200&big=1&needs=1&help=1) so a link can open them ready to try.
 */
export default function DemoBoard() {
  const demo = useDemo();
  const [sentence, dispatch] = useReducer(sentenceReducer<TileCard>, []);
  const [params, setParams] = useSearchParams();
  const [helpNote, setHelpNote] = useState(false);
  const root = useRef<HTMLElement>(null);
  const access = {
    scanMs: Number(params.get('scan')) || 0,
    dwellMs: Number(params.get('dwell')) || 0,
    bigTiles: params.has('big'),
    needsRow: params.has('needs'),
    helpButton: params.has('help'),
  };
  useAccess(root, access);
  const set = (key: string, value: string | number | boolean) =>
    setParams(
      (p) => {
        if (value) p.set(key, value === true ? '1' : String(value));
        else p.delete(key);
        return p;
      },
      { replace: true },
    );

  // A sentence built in one language is not carried over to another.
  useEffect(() => dispatch({ type: 'clear' }), [demo.language]);
  // The saved voices are Hindi (Polly): other languages use the phone's own voice, or the English word.
  const hindi = demo.language === 'hi';
  function tap(card: TileCard) {
    void (hindi ? voice.speak(card) : voice.speakBrowser(card));
    dispatch({ type: 'add', item: card });
    demo.count('tap');
  }

  const select = 'min-h-12 rounded-lg border-2 border-slate-300 bg-white px-2 text-lg';
  const check = 'flex min-h-12 items-center gap-2 text-lg';
  return (
    <section ref={root}>
      <h1 className="sr-only">{demo.childName}&apos;s board (demo)</h1>
      <p className="px-1 text-slate-700">
        Tap a card to hear it. Tap up to six, then press Speak to say them together.
      </p>
      <details data-noscan className="my-2 rounded-xl bg-white p-2 ring-2 ring-slate-200">
        <summary className="min-h-12 cursor-pointer py-2 text-lg font-semibold">
          Access options: for older adults and people who can&apos;t tap
        </summary>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={check}>
            Switch scanning
            <select
              className={select}
              value={access.scanMs}
              onChange={(e) => set('scan', Number(e.target.value))}
            >
              {SCAN.map((ms) => (
                <option key={ms} value={ms}>
                  {seconds(ms)}
                </option>
              ))}
            </select>
          </label>
          <label className={check}>
            Dwell to select
            <select
              className={select}
              value={access.dwellMs}
              onChange={(e) => set('dwell', Number(e.target.value))}
            >
              {DWELL.map((ms) => (
                <option key={ms} value={ms}>
                  {seconds(ms)}
                </option>
              ))}
            </select>
          </label>
          {(
            [
              ['big', 'Big, high-contrast cards', access.bigTiles],
              ['needs', 'Quick needs row', access.needsRow],
              ['help', 'HELP button', access.helpButton],
            ] as const
          ).map(([key, label, on]) => (
            <label key={key} className={check}>
              <input
                type="checkbox"
                className="h-6 w-6"
                checked={on}
                onChange={(e) => set(key, e.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
        {!!access.scanMs && (
          <p className="mt-2 text-slate-700">
            Scanning: press any key, or tap anywhere on the board, to choose the lit row, then the
            lit card.
          </p>
        )}
      </details>
      <SentenceStrip
        sentence={sentence}
        images={demo.images}
        onSpeak={() => {
          void (hindi ? voice.speakAll(sentence) : voice.speakAllBrowser(sentence));
          if (sentence.length >= 2) demo.count('sentence');
        }}
        onUndo={() => dispatch({ type: 'undo' })}
        onClear={() => dispatch({ type: 'clear' })}
      />
      <BoardGrid
        cards={demo.cards}
        columns={demo.grid.columns}
        rows={demo.grid.rows}
        images={demo.images}
        onTap={tap}
        big={access.bigTiles}
        needs={access.needsRow ? needCards(demo.language as Language) : undefined}
      />
      {access.helpButton && (
        <>
          <HelpButton
            onHelp={() => {
              callForHelp(demo.childName);
              setHelpNote(true);
            }}
          />
          {helpNote && (
            <p role="status" className="mt-2 rounded-xl bg-red-50 p-3 text-lg text-red-900">
              On a real board, HELP also rings the caregiver&apos;s Alexa in every room.
            </p>
          )}
        </>
      )}
    </section>
  );
}
