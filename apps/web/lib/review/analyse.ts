// Evaluates every position of a game with the engine, reporting the evals as they arrive (spec 04).
import { Chess } from 'chess.js';
import type { Engine } from '@/lib/engine/engine';
import type { Eval } from '@/lib/types/analysis';

// Nodes per position for a live review: about 80k, so a whole game takes seconds, not minutes.
export const REVIEW_NODES = 80_000;

// Standard start. Games from set-up positions are not supported by the live review.
export const START_FEN = new Chess().fen();

export async function evaluateAll(
  fens: string[],
  engine: Pick<Engine, 'evaluate'>,
  { cancelled, onEval }: { cancelled: () => boolean; onEval: (evals: Eval[]) => void },
): Promise<Eval[]> {
  const evals: Eval[] = [];
  for (const fen of fens) {
    if (cancelled()) break;
    evals.push(await engine.evaluate(fen, { nodes: REVIEW_NODES }));
    onEval([...evals]);
  }
  return evals;
}
