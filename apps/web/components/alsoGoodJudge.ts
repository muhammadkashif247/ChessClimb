import { getEngine } from '@/lib/engine/engine';
import { ACCEPT_NODES, isAlsoGoodMove } from '@/lib/puzzle-accept';

// The engine gets this long to judge a move. Past it, the move is rejected, as it was before the engine.
export const JUDGE_TIMEOUT_MS = 8000;

// Whether a legal move that is not the stored one is also good. Resolves false on timeout or any engine error.
export function judgeAlsoGood(fen: string, stored: string, uci: string): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), JUDGE_TIMEOUT_MS);
  });
  const verdict = isAlsoGoodMove(fen, stored, uci, (f) => getEngine().evaluate(f, { nodes: ACCEPT_NODES })).catch(
    () => false,
  );
  return Promise.race([verdict, timeout]).finally(() => clearTimeout(timer));
}
