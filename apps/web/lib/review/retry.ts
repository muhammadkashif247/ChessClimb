// Retry-your-mistakes grading (spec 13 section 5). Pure apart from the injected engine.
import { applyUci } from '@/lib/chess';
import { winPercent } from '@/lib/engine/win';
import type { Eval } from '@/lib/types/analysis';
import type { Side } from './score';
import type { LiveMove } from './types';

// The part of the engine that grading uses. Injected so tests pass a fake.
export type RetryEngine = { evaluate(fen: string, opts: { nodes: number }): Promise<Eval> };

export const RETRY_NODES = 80_000;
export const RETRY_TOLERANCE = 5;

// The user's mistakes and blunders for one side, in ply order.
export function retryTargets(moves: LiveMove[], side: Side): LiveMove[] {
  return moves
    .filter((m) => m.side === side && (m.label === 'mistake' || m.label === 'blunder'))
    .sort((a, b) => a.ply - b.ply);
}

export type RetryAttempt = {
  move: LiveMove;
  // The position before the move (fens[move.ply]).
  fen: string;
  // The engine's best move in that position (analysis.evals[move.ply].best_uci).
  bestUci: string;
  // The user's answer in UCI.
  uci: string;
};

// Correct when the attempt is the engine's best move, or when, after it, the user's win chance is
// at most RETRY_TOLERANCE points below win_before (a better result always passes). The engine scores
// the side to move after the attempt, which is the opponent, so the user's win chance is 100 minus that score.
export async function gradeRetry(attempt: RetryAttempt, engine: RetryEngine): Promise<boolean> {
  if (attempt.uci === attempt.bestUci) return true;
  const after = applyUci(attempt.fen, attempt.uci);
  if (after === null) return false;
  const ev = await engine.evaluate(after, { nodes: RETRY_NODES });
  // mate 0: the opponent is checkmated, so the attempt mates.
  if (ev.mate === 0) return true;
  const userWinAfter = 100 - winPercent(ev);
  return userWinAfter >= attempt.move.win_before - RETRY_TOLERANCE;
}
