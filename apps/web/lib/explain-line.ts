// Plain-English steps for a short line (spec 16 §2.1). Every sentence comes from move facts; no LLM, no engine.
import { Chess, type Move } from 'chess.js';
import { parseUci } from '@/lib/chess';
import type { Side } from '@/lib/review/score';

export type ExplainStep = {
  // The position before this move, so the board shows the piece about to move.
  fen: string;
  uci: string;
  from: string;
  to: string;
  sentence: string;
};

export const MAX_STEPS = 4;

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

// "You" takes the base verb; "Your opponent" takes the verb with -s.
function sentence(move: Move, mover: Side, userColor: Side, after: Chess): string {
  const you = mover === userColor;
  const subject = you ? 'You' : 'Your opponent';
  const verb = (base: string) => (you ? base : `${base}s`);
  const victim = you ? 'the opponent’s' : 'your';
  let body: string;
  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    body = `${subject} ${verb('castle')}`;
  } else if (move.isEnPassant()) {
    // The captured pawn stands beside the target square, not on it.
    body = `${subject} ${verb('take')} ${victim} pawn en passant`;
  } else if (move.promotion) {
    const promoted = PIECE_NAMES[move.promotion];
    body = move.captured
      ? `${subject} ${verb('take')} ${victim} ${PIECE_NAMES[move.captured]} on ${move.to} and ${verb('promote')} to a ${promoted}`
      : `${subject} ${verb('promote')} a pawn to a ${promoted} on ${move.to}`;
  } else if (move.captured) {
    body = `${subject} ${verb('take')} ${victim} ${PIECE_NAMES[move.captured]} on ${move.to}`;
  } else {
    body = `${subject} ${verb('move')} the ${PIECE_NAMES[move.piece]} to ${move.to}`;
  }
  if (after.isCheckmate()) return `${body}, checkmate.`;
  if (after.inCheck()) return `${body}, with check.`;
  return `${body}.`;
}

// The first MAX_STEPS moves of a line from startFen. Stops at the first move that does not parse or is illegal.
export function explainLine(startFen: string, uciMoves: string[], userColor: Side): ExplainStep[] {
  let board: Chess;
  try {
    board = new Chess(startFen);
  } catch {
    return [];
  }
  const steps: ExplainStep[] = [];
  for (const uci of uciMoves.slice(0, MAX_STEPS)) {
    const target = parseUci(uci);
    if (!target) break;
    const fen = board.fen();
    let move: Move;
    try {
      move = board.move(target);
    } catch {
      break;
    }
    const mover: Side = move.color === 'w' ? 'white' : 'black';
    steps.push({ fen, uci, from: target.from, to: target.to, sentence: sentence(move, mover, userColor, board) });
  }
  return steps;
}
