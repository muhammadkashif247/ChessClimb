import { Chess } from 'chess.js';
import { applyUci, isMateFen, uciToSan } from './chess';
import type { Puzzle } from './types';

// Pure solving rules for one puzzle (specs/05). The trainer keeps a Solve and feeds it moves.
// `next` is the index into puzzle.moves of the move to play now, by the user or automatically.
export type Solve = { fen: string; next: number; status: 'playing' | 'solved' | 'failed' };

// Lichess puzzles open with the opponent's setup move (moves[0]); the user plays from index 1.
export function firstUserIndex(p: Pick<Puzzle, 'has_setup'>): number {
  return p.has_setup ? 1 : 0;
}

export function startSolve(p: Puzzle): Solve {
  return { fen: p.fen, next: 0, status: p.moves.length === 0 ? 'failed' : 'playing' };
}

// The colour the user plays. A lichess puzzle's FEN is before the setup move, so the user is the other side.
export function userColor(p: Puzzle): 'white' | 'black' {
  const toMove = new Chess(p.fen).turn() === 'w' ? 'white' : 'black';
  if (!p.has_setup) return toMove;
  return toMove === 'white' ? 'black' : 'white';
}

export function isUserTurn(p: Puzzle, s: Solve): boolean {
  return s.status === 'playing' && (s.next - firstUserIndex(p)) % 2 === 0;
}

// A user move passes if it is the expected move, or, on the final step, any checkmate.
export function isAcceptedMove(fen: string, expected: string, isFinal: boolean, uci: string): boolean {
  if (uci === expected) return true;
  if (!isFinal) return false;
  const after = applyUci(fen, uci);
  return after !== null && isMateFen(after);
}

function advance(p: Puzzle, fen: string, next: number): Solve {
  return { fen, next, status: next >= p.moves.length ? 'solved' : 'playing' };
}

// Plays the user's move. A wrong move keeps the position and marks the puzzle failed.
export function playUserMove(p: Puzzle, s: Solve, uci: string): Solve {
  if (!isUserTurn(p, s)) return s;
  const fen = applyUci(s.fen, uci);
  const isFinal = s.next === p.moves.length - 1;
  if (fen === null || !isAcceptedMove(s.fen, p.moves[s.next], isFinal, uci)) {
    return { ...s, status: 'failed' };
  }
  return advance(p, fen, s.next + 1);
}

// Plays the next automatic move: the lichess setup move, or the opponent's reply.
export function playAutoMove(p: Puzzle, s: Solve): Solve {
  if (s.status !== 'playing' || isUserTurn(p, s)) return s;
  const fen = applyUci(s.fen, p.moves[s.next]);
  if (fen === null) return { ...s, status: 'failed' };
  return advance(p, fen, s.next + 1);
}

// The full line in SAN, from the position the user first sees (the setup move already played).
export function solutionSan(p: Puzzle): string[] {
  const out: string[] = [];
  let fen = startSolve(p).fen;
  if (p.has_setup) fen = applyUci(fen, p.moves[0]) ?? fen;
  for (let i = firstUserIndex(p); i < p.moves.length; i++) {
    const san = uciToSan(fen, p.moves[i]);
    const next = applyUci(fen, p.moves[i]);
    if (san === null || next === null) break;
    out.push(san);
    fen = next;
  }
  return out;
}

// A user move that is not the stored one but was judged also good (spec 16 §1.3): the puzzle counts as solved.
export function acceptAlternative(s: Solve, uci: string): Solve {
  const fen = applyUci(s.fen, uci);
  return fen === null ? s : { fen, next: s.next + 1, status: 'solved' };
}
