// "Also good" moves (spec 16 §1.3). A move that is not the stored one passes when it loses at most 30 cp
// against the stored move, judged by the browser engine. Pure rule: the evaluator is injected.
import { applyUci } from './chess';

export const ALSO_GOOD_CP = 30;
export const ACCEPT_NODES = 200_000;
// Mate for the mover outranks any centipawn score.
const MATE_CP = 100_000;

// An engine eval of the position after a move. The side to move there is the opponent. The UCI convention
// applies: mate 0 means the side to move is mated, so the mover has just mated.
export type AcceptEval = { cp: number | null; mate: number | null };

// The mover's score: higher is better for the mover. Null when the eval has neither cp nor mate.
export function moverScore(e: AcceptEval): number | null {
  if (e.mate !== null) {
    if (e.mate === 0) return MATE_CP;
    return e.mate < 0 ? MATE_CP - Math.abs(e.mate) : -MATE_CP + e.mate;
  }
  return e.cp === null ? null : -e.cp;
}

// Accept when both lines mate for the mover, or when the user's move is within 30 cp of the stored one.
export function isAlsoGood(userAfter: AcceptEval, storedAfter: AcceptEval): boolean {
  const user = moverScore(userAfter);
  const stored = moverScore(storedAfter);
  if (user === null || stored === null) return false;
  const matesUser = user >= MATE_CP / 2;
  const matesStored = stored >= MATE_CP / 2;
  if (matesUser && matesStored) return true;
  return user >= stored - ALSO_GOOD_CP;
}

export type Evaluate = (fen: string) => Promise<AcceptEval>;

// Judges a user move against the stored one, both from the position before them. Illegal or identical moves are
// false. Evaluator errors propagate: the caller keeps the old rule.
export async function isAlsoGoodMove(fenBefore: string, storedUci: string, userUci: string, evaluate: Evaluate): Promise<boolean> {
  if (userUci === storedUci) return false;
  const userFen = applyUci(fenBefore, userUci);
  const storedFen = applyUci(fenBefore, storedUci);
  if (userFen === null || storedFen === null) return false;
  const userAfter = await evaluate(userFen);
  const storedAfter = await evaluate(storedFen);
  return isAlsoGood(userAfter, storedAfter);
}
