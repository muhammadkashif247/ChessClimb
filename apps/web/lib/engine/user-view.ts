import type { Eval } from '@/lib/types/analysis';

// Converts a side-to-move eval into the user's view (spec 09): negated when the opponent is to move.
export function userView(
  ev: Eval,
  sideToMove: 'w' | 'b',
  userColor: 'white' | 'black',
): { cp: number | null; mate: number | null } {
  const userSide = userColor === 'white' ? 'w' : 'b';
  if (sideToMove === userSide) return { cp: ev.cp, mate: ev.mate };
  // 0 - x rather than -x so a zero score stays +0.
  return { cp: ev.cp === null ? null : 0 - ev.cp, mate: ev.mate === null ? null : 0 - ev.mate };
}
