// "Played in N s" flags for the user's mistakes and blunders played fast (spec 16 §3.3).
import type { Side } from './score';
import type { LiveGame, LiveMove } from './types';

export const FAST_SECONDS = 5;

// Seconds the mover spent on move `index`, from its own clock before and after. null without clocks, and for
// the first move of each side: the base time is not in the game, so there is nothing to subtract from.
// ponytail: the drop ignores the increment, so a fast move reads a little slow; add the increment if it matters.
export function secondsSpent(clocks: number[], index: number): number | null {
  if (index < 2 || index >= clocks.length) return null;
  return clocks[index - 2] - clocks[index];
}

// Move index -> whole seconds, for the user's mistakes and blunders under FAST_SECONDS. Empty without clocks.
export function fastFlags(
  game: Pick<LiveGame, 'color' | 'clocks'>,
  moves: LiveMove[],
  side: Side = game.color,
): Map<number, number> {
  const flags = new Map<number, number>();
  for (const move of moves) {
    if (move.side !== side || (move.label !== 'mistake' && move.label !== 'blunder')) continue;
    const spent = secondsSpent(game.clocks, move.ply);
    if (spent !== null && spent < FAST_SECONDS) flags.set(move.ply, Math.max(0, Math.floor(spent)));
  }
  return flags;
}
