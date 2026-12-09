// Deterministic hint steps for the move the user must play now (spec 12 §3, spec 16 §1.4). No AI and no engine:
// the idea comes from the solution move and the puzzle kind, never from the user's own mistake.
import { Chess, type Move, type Square } from 'chess.js';
import { parseUci } from './chess';
import { isUserTurn, type Solve } from './puzzle-solve';
import type { Puzzle } from './types';

export type HintSteps = {
  idea: string; // step 1: no piece or square named
  where: string; // the piece and the square it stands on (data for the AI hint, not shown in step 2)
  san: string; // step 3: the move itself
  piece: string;
  square: string;
  themes: string[];
};

const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const IDEA = {
  mate: 'There is a checkmate.',
  check: 'Look for a check.',
  capture: 'Something can be taken.',
  save: 'Find the safest move.',
  other: 'Look for the move that changes the position most.',
} as const;

// Plays one UCI move, or null when it is malformed or illegal.
function play(fen: string, uci: string): { move: Move; fen: string } | null {
  const target = parseUci(uci);
  if (!target) return null;
  try {
    const chess = new Chess(fen);
    const move = chess.move(target);
    return { move, fen: chess.fen() };
  } catch {
    return null;
  }
}

// True when some position along the line is checkmate.
function lineMates(fen: string, ucis: string[]): boolean {
  let current = fen;
  for (const uci of ucis) {
    const step = play(current, uci);
    if (!step) return false;
    if (new Chess(step.fen).isCheckmate()) return true;
    current = step.fen;
  }
  return false;
}

// Hint 1 (spec 16 §1.4): from the solution line from this position. `kind` is the own puzzle's kind, if any.
export function ideaFromSolution(fen: string, line: string[], kind?: 'win' | 'save'): string {
  if (lineMates(fen, line)) return IDEA.mate;
  const first = line[0] ? play(fen, line[0]) : null;
  if (first?.move.san.includes('+')) return IDEA.check;
  if (first?.move.captured) return IDEA.capture;
  if (kind === 'save') return IDEA.save;
  return IDEA.other;
}

// Null when it is not the user's turn to move (or the move cannot be read).
export function hintSteps(puzzle: Puzzle, solve: Solve): HintSteps | null {
  if (!isUserTurn(puzzle, solve)) return null;
  const uci = puzzle.moves[solve.next];
  const step = play(solve.fen, uci);
  if (!step) return null;
  const square = uci.slice(0, 2);
  const piece = new Chess(solve.fen).get(square as Square);
  if (!piece) return null;
  const name = PIECE_NAMES[piece.type];
  return {
    idea: ideaFromSolution(solve.fen, puzzle.moves.slice(solve.next), puzzle.origin?.kind),
    where: `Move your ${name} on ${square}.`,
    san: step.move.san,
    piece: name,
    square,
    themes: puzzle.themes,
  };
}
