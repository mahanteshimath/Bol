import { useEffect, type RefObject } from 'react';
import { press, START, step } from '../lib/scan';

export type Access = {
  scanMs?: number | null;
  dwellMs?: number | null;
  bigTiles?: boolean | null;
  needsRow?: boolean | null;
  helpButton?: boolean | null;
};

const SKIP = '[data-noscan]';

/**
 * Enabled buttons under root in visual rows, top to bottom. Rows are runs of buttons in document
 * order that share a top edge, so the sticky sentence strip stays first however far the page has
 * scrolled.
 */
function targetRows(root: HTMLElement): HTMLButtonElement[][] {
  const rows: HTMLButtonElement[][] = [];
  let last: number | undefined;
  for (const b of root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')) {
    if (b.closest(SKIP) || !b.offsetParent) continue;
    const top = Math.round(b.getBoundingClientRect().top);
    if (top !== last) rows.push([]);
    rows[rows.length - 1].push(b);
    last = top;
  }
  return rows;
}

/**
 * Switch scanning and dwell selection over every button under `root`. Both pick a button by
 * clicking it, so tiles, Speak and HELP need no changes. Anything inside [data-noscan] (the
 * caregiver's lock, settings) is left alone.
 */
export function useAccess(root: RefObject<HTMLElement | null>, { scanMs, dwellMs }: Access) {
  useEffect(() => {
    const el = root.current;
    if (!el || !scanMs) return;
    let state = START;
    let lit: HTMLElement[] = [];
    let timer = 0;

    const paint = () => {
      lit.forEach((b) => b.classList.remove('scan-on'));
      const row = targetRows(el)[state.row] ?? [];
      lit = state.item === null ? row : row.slice(state.item, state.item + 1);
      lit.forEach((b) => b.classList.add('scan-on'));
      lit[0]?.scrollIntoView({ block: 'nearest' });
    };
    const tick = () => {
      state = step(
        state,
        targetRows(el).map((r) => r.length),
      );
      paint();
      timer = window.setTimeout(tick, scanMs);
    };
    // A press restarts the clock, so the next highlight always stays up for a full step.
    const onSwitch = () => {
      const rows = targetRows(el);
      const res = press(
        state,
        rows.map((r) => r.length),
      );
      state = res.state;
      clearTimeout(timer);
      timer = window.setTimeout(tick, scanMs);
      if (!res.pick) return paint();
      rows[res.pick[0]][res.pick[1]].click();
      // The pick re-renders the board (Speak turns on), so light the new top row after that.
      requestAnimationFrame(paint);
    };
    const FIELDS = 'input, select, textarea';
    const skip = (t: EventTarget | null, also = '') =>
      t instanceof Element && !!t.closest(FIELDS + also);
    // The whole board is the switch. Our own .click() calls are untrusted and pass through, and so
    // does a real tap on a [data-direct] button (the caregiver's "Got it"), which scanning also reaches.
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted || skip(e.target, `, ${SKIP}, [data-direct]`)) return;
      e.preventDefault();
      e.stopPropagation();
      onSwitch();
    };
    // A switch is a key wherever focus was left (say, on the options a caregiver just closed);
    // only typing in a field is left alone.
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === 'Tab' || skip(e.target)) return;
      e.preventDefault();
      onSwitch();
    };

    el.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    paint();
    timer = window.setTimeout(tick, scanMs);
    return () => {
      clearTimeout(timer);
      lit.forEach((b) => b.classList.remove('scan-on'));
      el.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [root, scanMs]);

  useEffect(() => {
    const el = root.current;
    if (!el || !dwellMs) return;
    let on: HTMLElement | undefined;
    let timer = 0;
    const leave = () => {
      clearTimeout(timer);
      on?.classList.remove('dwell');
      on = undefined;
    };
    // Mouse, head-mouse and eye-gaze trackers move a pointer; touch taps work as usual.
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const b = (e.target as Element).closest<HTMLButtonElement>('button:not(:disabled)');
      if (b === on || (b && b.closest(SKIP))) return;
      leave();
      if (!b || !el.contains(b)) return;
      on = b;
      b.style.setProperty('--dwell', `${dwellMs}ms`);
      b.classList.add('dwell');
      // After it fires, the pointer must leave the card before it can fire again.
      timer = window.setTimeout(() => {
        b.classList.remove('dwell');
        b.click();
      }, dwellMs);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', leave);
    return () => {
      leave();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', leave);
    };
  }, [root, dwellMs]);
}
