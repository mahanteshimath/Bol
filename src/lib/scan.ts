/**
 * Row–column switch scanning, for people who can press only one switch (a big button, one key,
 * a blink sensor, or a tap anywhere). The highlight steps down the rows; a press enters the row,
 * the highlight steps along it, and a second press picks. Two passes along a row with no press
 * go back to stepping rows. After a pick it starts again from the top (the sentence strip).
 */
export type ScanState = { row: number; item: number | null; loops: number };

export const START: ScanState = { row: 0, item: null, loops: 0 };

/** One tick. `rows` holds how many targets each visual row has, top to bottom. */
export function step(s: ScanState, rows: readonly number[]): ScanState {
  if (!rows.length || s.row >= rows.length) return START;
  if (s.item === null) return { row: (s.row + 1) % rows.length, item: null, loops: 0 };
  if (s.item + 1 < rows[s.row]) return { ...s, item: s.item + 1 };
  return s.loops >= 1 ? { row: s.row, item: null, loops: 0 } : { ...s, item: 0, loops: 1 };
}

/** The switch was pressed. A one-target row (Speak, HELP) is picked straight away. */
export function press(
  s: ScanState,
  rows: readonly number[],
): { state: ScanState; pick?: readonly [row: number, item: number] } {
  const size = rows[s.row] ?? 0;
  if (!size) return { state: START };
  if (s.item !== null) return { state: START, pick: [s.row, s.item] };
  if (size === 1) return { state: START, pick: [s.row, 0] };
  return { state: { row: s.row, item: 0, loops: 0 } };
}
