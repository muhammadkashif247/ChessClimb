// Browser-engine checks for the interactive features (spec 09, "Interactive uses"). All go through the
// shared engine, so calls queue behind each other.
import { Chess } from 'chess.js';
import { applyUci, uciToSan } from '@/lib/chess';
import { evalText } from '@/lib/ai/format';
import type { EngineFacts } from '@/lib/ai/coach';
import { getEngine } from '@/lib/engine/engine';
import { userView } from '@/lib/engine/user-view';
import { winDrop } from '@/lib/engine/win';
import type { Eval } from '@/lib/types/analysis';

const CHECK_NODES = 200_000;
const OPPONENT_MOVETIME_MS = 300;
const DRILL_MAX_DROP = 10;
const QUIZ_MAX_DROP = 5;

/** Drill step 2: true when the move loses less than 10 win% against the best move. */
export async function drillMoveOk(fen: string, uci: string): Promise<boolean> {
  const after = applyUci(fen, uci);
  if (after === null) throw new Error('illegal move');
  const engine = getEngine();
  const before = await engine.evaluate(fen, { nodes: CHECK_NODES });
  const next = await engine.evaluate(after, { nodes: CHECK_NODES });
  return winDrop(before, next) < DRILL_MAX_DROP;
}

/** Lesson quiz: true when `uci` is within 5 win% of the engine's best move in `fen`. */
export async function quizMoveSound(fen: string, uci: string): Promise<boolean> {
  const after = applyUci(fen, uci);
  if (after === null) return false;
  const engine = getEngine();
  const best = await engine.evaluate(fen, { nodes: CHECK_NODES });
  const next = await engine.evaluate(after, { nodes: CHECK_NODES });
  return winDrop(best, next) <= QUIZ_MAX_DROP;
}

/** Converts a UCI line from `fen` to SAN. Stops at the first move that is not legal. */
export function pvToSan(fen: string, ucis: string[]): string[] {
  const out: string[] = [];
  let cur = fen;
  for (const uci of ucis) {
    const san = uciToSan(cur, uci);
    const next = applyUci(cur, uci);
    if (san === null || next === null) break;
    out.push(san);
    cur = next;
  }
  return out;
}

/** Coach facts from an eval already taken for `fen`: best move, eval for the side to move, and the line in SAN. */
export function coachFactsFrom(fen: string, ev: Eval): EngineFacts {
  return {
    best_san: uciToSan(fen, ev.best_uci) ?? '',
    eval: evalText(ev.cp, ev.mate),
    pv_san: pvToSan(fen, ev.pv_uci),
  };
}

/** Coach facts for a FEN (one engine call). */
export async function coachFacts(fen: string): Promise<EngineFacts> {
  return coachFactsFrom(fen, await getEngine().evaluate(fen, { nodes: CHECK_NODES }));
}

/** Final scenario eval in the user's view (200k nodes). A checkmated side to move gives mate -1 or +1. */
export async function scenarioFinal(
  fen: string,
  userColor: 'white' | 'black',
): Promise<{ final_cp: number | null; final_mate: number | null }> {
  const ev = await getEngine().evaluate(fen, { nodes: CHECK_NODES });
  const side = new Chess(fen).turn();
  if (ev.mate === 0) {
    // Mate 0 is "side to move is mated"; from the user's view that is a loss or a win.
    const userSide = userColor === 'white' ? 'w' : 'b';
    return { final_cp: null, final_mate: side === userSide ? -1 : 1 };
  }
  const view = userView(ev, side, userColor);
  return { final_cp: view.cp, final_mate: view.mate };
}

/** True when the game is over (mate, stalemate, draw) in `fen`. */
export function isOver(fen: string): boolean {
  return new Chess(fen).isGameOver();
}

/** The opponent's reply from the engine (Skill Level `skill`, 300 ms). */
export async function opponentReply(fen: string, skill: number): Promise<string> {
  const { uci } = await getEngine().play(fen, { skill, movetime: OPPONENT_MOVETIME_MS });
  return uci;
}
