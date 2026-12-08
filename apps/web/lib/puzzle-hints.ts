// Deterministic hint steps for the move the user must play now (spec 12 §3). No AI and no engine here:
// the idea comes from the puzzle's themes, the piece and square from the solution move.
import { Chess, type Square } from 'chess.js';
import { uciToSan } from './chess';
import { isUserTurn, type Solve } from './puzzle-solve';
import { PUZZLE_THEMES } from './training-labels';
import type { Puzzle } from './types';

export type HintSteps = {
  idea: string; // step 1
  where: string; // step 2: the piece and the square it stands on
  san: string; // step 3: the move itself
  piece: string;
  square: string;
  themes: string[];
};

const PIECE_NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const IDEA_FALLBACK = 'Idea: find the forcing move.';

export function ideaText(themes: string[]): string {
  const label = PUZZLE_THEMES.find((t) => t.value === themes[0])?.label;
  return label ? `Idea: ${label.toLowerCase()}.` : IDEA_FALLBACK;
}

// Null when it is not the user's turn to move (or the move cannot be read).
export function hintSteps(puzzle: Puzzle, solve: Solve): HintSteps | null {
  if (!isUserTurn(puzzle, solve)) return null;
  const uci = puzzle.moves[solve.next];
  const san = uciToSan(solve.fen, uci);
  if (!san) return null;
  const square = uci.slice(0, 2);
  const piece = new Chess(solve.fen).get(square as Square);
  if (!piece) return null;
  const name = PIECE_NAMES[piece.type];
  return {
    idea: ideaText(puzzle.themes),
    where: `Move your ${name} on ${square}.`,
    san,
    piece: name,
    square,
    themes: puzzle.themes,
  };
}
