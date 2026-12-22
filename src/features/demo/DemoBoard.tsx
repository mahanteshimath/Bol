import { useReducer } from 'react';
import { sentenceReducer } from '../../lib/sentence';
import { voice } from '../../lib/voice';
import { BoardGrid, SentenceStrip, type TileCard } from '../board/BoardGrid';
import { useDemo } from './data';

/** Arjun's board, the same grid and sentence strip as the real child mode. */
export default function DemoBoard() {
  const demo = useDemo();
  const [sentence, dispatch] = useReducer(sentenceReducer<TileCard>, []);

  function tap(card: TileCard) {
    void voice.speak(card);
    dispatch({ type: 'add', item: card });
    demo.count('tap');
  }

  return (
    <section>
      <h1 className="sr-only">{demo.childName}&apos;s board (demo)</h1>
      <p className="px-1 text-slate-700">
        Tap a card to hear it. Tap up to six, then press Speak to say them together.
      </p>
      <SentenceStrip
        sentence={sentence}
        images={demo.images}
        onSpeak={() => {
          void voice.speakAll(sentence);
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
      />
    </section>
  );
}
