// Win chance and move labels, ported from apps/api/src/analysis/win.rs (spec 02).
import type { Eval } from '@/lib/types/analysis';

export type Label = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

// Win chance (0..=100) for the side to move. A mate score of 0 or less means the side to move is mated.
export function winPercent(e: Pick<Eval, 'cp' | 'mate'>): number {
  if (e.mate !== null) return e.mate > 0 ? 100 : 0;
  if (e.cp !== null) return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * e.cp)) - 1);
  return 50;
}

// Win chance the mover lost. `before` is the eval for the mover; `after` is the eval for the opponent,
// who is to move after the move. Move ok in drills means winDrop < 10 (spec 09).
export function winDrop(before: Eval, after: Eval): number {
  return winPercent(before) - (100 - winPercent(after));
}

// Labels a move by how much win chance it lost. `playedBest` is true when it is the engine's move.
export function classify(drop: number, playedBest: boolean): Label {
  if (drop >= 15) return 'blunder';
  if (drop >= 10) return 'mistake';
  if (drop >= 5) return 'inaccuracy';
  return playedBest ? 'best' : 'good';
}
