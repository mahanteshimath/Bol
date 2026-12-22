import { useEffect, useMemo, useState } from 'react';
import type { BoardSnapshot } from '../lib/db';
import { glowCardIds } from '../lib/stats';
import { localStamp } from '../lib/usage';

const NONE: ReadonlySet<string> = new Set();

/**
 * Ids of the cards to glow right now: the ones this child taps most at this hour of the day. It
 * re-checks every minute, so the glow moves on as the hours do. Off if the parent turned it off.
 * Taps made since the board was last synced aren't counted; fourteen days of history barely notices.
 */
export function useGlow(snapshot: BoardSnapshot | undefined): ReadonlySet<string> {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const timer = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return useMemo(
    () =>
      snapshot && snapshot.child.glow !== false
        ? new Set(glowCardIds(snapshot.usage ?? [], localStamp().date, hour))
        : NONE,
    [snapshot, hour],
  );
}
