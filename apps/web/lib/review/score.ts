// Accuracy, label counts and key moments for a live review. Win chance and labels come from
// lib/engine/win.ts (a port of apps/api/src/analysis/win.rs and moves.rs); this file adds the rest.
import { classify, winPercent, type Label } from '@/lib/engine/win';

export { winPercent, type Label };

export type Side = 'white' | 'black';

// Label for a move from the win chance before it and the win chance the mover kept after it (both 0..100).
export function labelMove(winBefore: number, winAfter: number, playedBest: boolean): Label {
  return classify(winBefore - winAfter, playedBest);
}

// Lichess-style accuracy for one move, from the win chance it lost. Gaining win chance caps at 100.
// ponytail: plain mean per side in gameAccuracy; Lichess weights by volatility, add if the numbers feel off.
export function moveAccuracy(winBefore: number, winAfter: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * (winBefore - winAfter)) - 3.1669;
  return Math.min(100, Math.max(0, raw));
}

// Mean of a side's move accuracies. null until the side has a move.
export function gameAccuracy(accuracies: number[]): number | null {
  if (accuracies.length === 0) return null;
  return accuracies.reduce((sum, a) => sum + a, 0) / accuracies.length;
}

export type ScoredMove = { side: Side; label: Label; accuracy: number };

export type SideSummary = { accuracy: number | null; counts: Record<Label, number> };

export function sideSummary(moves: ScoredMove[], side: Side): SideSummary {
  const mine = moves.filter((m) => m.side === side);
  const counts: Record<Label, number> = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  for (const m of mine) counts[m.label] += 1;
  return { accuracy: gameAccuracy(mine.map((m) => m.accuracy)), counts };
}

export type KeyMoment = { ply: number; swing: number };

// The `count` biggest jumps in white's win chance. `series[p]` is white's win% after p plies, so the jump
// into series[p] is the move that led to ply p (the position after it). Biggest first.
export function keyMoments(series: number[], count = 3): KeyMoment[] {
  const jumps: KeyMoment[] = [];
  for (let p = 1; p < series.length; p++) {
    jumps.push({ ply: p, swing: Math.abs(series[p] - series[p - 1]) });
  }
  return jumps.sort((a, b) => b.swing - a.swing || a.ply - b.ply).slice(0, count);
}
