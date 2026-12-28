import { useReducer, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { OfflineBadge } from '../../components/OfflineBadge';
import { ErrorState, Loading } from '../../components/States';
import { useBoard, useBoardMedia, useUsageSync } from '../../hooks/useBoard';
import { useAccess } from '../../hooks/useAccess';
import { useGlow } from '../../hooks/useGlow';
import { sayOnAlexa } from '../../lib/alexa';
import { alexaHelp } from '../../lib/api';
import { LAST_CHILD } from '../../lib/db';
import { needCards, type Language } from '../../lib/grid';
import { callForHelp } from '../../lib/help';
import { sentenceReducer } from '../../lib/sentence';
import { queueUsage } from '../../lib/sync';
import { localStamp } from '../../lib/usage';
import { voice } from '../../lib/voice';
import { BoardGrid, HelpButton, SentenceStrip, type TileCard } from './BoardGrid';
import { CaregiverHints } from './CaregiverHints';
import { dismissHint, pendingHints } from './hints';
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
  const root = useRef<HTMLElement>(null);
  const location = useLocation();
  // Decided once, as child mode opens from a caregiver page: a hint never appears mid-use.
  const [hints, setHints] = useState(() => (location.state?.caregiver ? pendingHints() : []));
  useAccess(root, snapshot?.child ?? {});
  useUsageSync();

  const toParent = (
    <Link
      to="/app"
      className="mt-4 inline-flex min-h-12 items-center text-lg font-semibold underline"
    >
      Go to caregiver home
    </Link>
  );
  if (!childId)
    return (
      <main className="p-6 text-center">
        <h1 className="text-xl font-semibold">No board yet</h1>
        <p className="mt-2 text-slate-600">
          Add the person you care for in caregiver home to set up a board.
        </p>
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
    // Quick needs aren't board cards, so they stay out of the usage counts.
    if (!card.id.startsWith('need:'))
      void queueUsage({ type: 'tap', childId: child.id, ...localStamp(), cardId: card.id });
  }

  function speakSentence() {
    void voice.speakAll(sentence);
    sayOnAlexa(sentence);
    if (sentence.length >= 2)
      void queueUsage({
        type: 'sentence',
        childId: child.id,
        date: localStamp().date,
        length: sentence.length,
      });
  }

  return (
    <main ref={root} className="mx-auto min-h-dvh max-w-3xl p-1 select-none">
      <h1 className="sr-only">{child.name}&apos;s board</h1>
      <div data-noscan className="flex items-center gap-2 px-1">
        <OfflineBadge />
        <span className="ml-auto" />
        <LockButton onUnlock={() => navigate('/app')} />
      </div>
      {hints.length ? (
        <CaregiverHints
          pending={hints}
          onDismiss={(id) => {
            dismissHint(id);
            setHints((left) => left.filter((h) => h !== id));
          }}
        />
      ) : (
        <>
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
            big={!!child.bigTiles}
            needs={child.needsRow ? needCards(child.primaryLanguage as Language) : undefined}
          />
          {child.helpButton && <HelpButton onHelp={() => callForHelp(child.name, alexaHelp)} />}
          {!cards.some((c) => !c.isCore) && (
            <p className="mt-3 text-center text-slate-600">
              Picture cards you add in caregiver home will appear here.
            </p>
          )}
        </>
      )}
    </main>
  );
}
