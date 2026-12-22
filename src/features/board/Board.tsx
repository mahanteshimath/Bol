import { useReducer } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { OfflineBadge } from '../../components/OfflineBadge';
import { ErrorState, Loading } from '../../components/States';
import { useBoard, useBoardMedia, useUsageSync } from '../../hooks/useBoard';
import { useGlow } from '../../hooks/useGlow';
import { LAST_CHILD } from '../../lib/db';
import { sentenceReducer } from '../../lib/sentence';
import { queueUsage } from '../../lib/sync';
import { localStamp } from '../../lib/usage';
import { voice } from '../../lib/voice';
import { BoardGrid, SentenceStrip, type TileCard } from './BoardGrid';
import { LockButton } from './LockButton';

/**
 * Child mode. Lives outside the sign-in screen so it opens offline from the device copy
 * even after the sign-in session has expired; only the lock leads back to parent pages.
 */
export default function Board() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const childId = params.get('child') ?? localStorage.getItem(LAST_CHILD);
  const { snapshot, error, reload } = useBoard(childId);
  const images = useBoardMedia(snapshot?.cards);
  const glowIds = useGlow(snapshot);
  const [sentence, dispatch] = useReducer(sentenceReducer<TileCard>, []);
  useUsageSync();

  const toParent = (
    <Link to="/app" className="mt-4 inline-block text-lg font-semibold underline">
      Go to parent home
    </Link>
  );
  if (!childId)
    return (
      <main className="p-6 text-center">
        <h1 className="text-xl font-semibold">No board yet</h1>
        <p className="mt-2 text-slate-600">Add your child in parent home to set up a board.</p>
        {toParent}
      </main>
    );
  if (error)
    return (
      <main className="p-6 text-center">
        <ErrorState message={error} onRetry={reload} />
        {toParent}
      </main>
    );
  if (!snapshot) return <Loading label="Opening the board…" />;

  const { child, board, cards } = snapshot;

  function tap(card: TileCard) {
    void voice.speak(card); // First, so nothing delays the sound.
    dispatch({ type: 'add', item: card });
    void queueUsage({ type: 'tap', childId: child.id, ...localStamp(), cardId: card.id });
  }

  function speakSentence() {
    void voice.speakAll(sentence);
    if (sentence.length >= 2)
      void queueUsage({
        type: 'sentence',
        childId: child.id,
        date: localStamp().date,
        length: sentence.length,
      });
  }

  return (
    <main className="mx-auto min-h-dvh max-w-3xl p-1 select-none">
      <h1 className="sr-only">{child.name}&apos;s board</h1>
      <div className="flex items-center gap-2 px-1">
        <OfflineBadge />
        <span className="ml-auto" />
        <LockButton onUnlock={() => navigate('/app')} />
      </div>
      <SentenceStrip
        sentence={sentence}
        images={images}
        onSpeak={speakSentence}
        onUndo={() => dispatch({ type: 'undo' })}
        onClear={() => dispatch({ type: 'clear' })}
      />
      <BoardGrid
        cards={cards}
        columns={board.columns ?? 4}
        rows={board.rows ?? 5}
        images={images}
        onTap={tap}
        glowIds={glowIds}
      />
      {!cards.some((c) => !c.isCore) && (
        <p className="mt-3 text-center text-slate-600">
          Picture cards you add in parent home will appear here.
        </p>
      )}
    </main>
  );
}
