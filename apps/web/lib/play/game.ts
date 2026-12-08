// Pure rules for a game against the engine: the result from the moves, the score for the user, takebacks.
// Results come from chess.js and the whole move list, so threefold repetition sees the real history.
import { Chess } from 'chess.js';
import { applyUci, parseUci, sideToMove, uciToSan } from '@/lib/chess';

export type Color = 'white' | 'black';
export type Result = '1-0' | '0-1' | '1/2-1/2';
export type Reason = 'checkmate' | 'stalemate' | 'insufficient' | 'threefold' | 'fifty-move' | 'resign' | 'move-limit';
export type Outcome = { result: Result; reason: Reason };
export type Score = 'win' | 'loss' | 'draw';
// A move limit ends the game as a draw for the user's moves (endgame practice).
export type MoveLimit = { userColor: Color; max: number };

const REASON_TEXT: Record<Reason, string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  insufficient: 'by insufficient material',
  threefold: 'by threefold repetition',
  'fifty-move': 'by the 50-move rule',
  resign: 'by resignation',
  'move-limit': 'by the move limit',
};

const flip = (c: Color): Color => (c === 'white' ? 'black' : 'white');

// Plays the UCI moves from a start FEN. Null when a move does not play or the FEN is malformed.
export function replay(startFen: string, moves_uci: string[]): Chess | null {
  try {
    const chess = new Chess(startFen);
    for (const uci of moves_uci) {
      const target = parseUci(uci);
      if (!target) return null;
      chess.move(target);
    }
    return chess;
  } catch {
    return null;
  }
}

// Who makes ply `ply` (0-based), given who moves first from the start position.
function moverOf(first: Color, ply: number): Color {
  return ply % 2 === 0 ? first : flip(first);
}

// Number of plies the user made in the moves.
export function userMoveCount(startFen: string, moves_uci: string[], userColor: Color): number {
  const first = sideToMove(startFen);
  let count = 0;
  for (let i = 0; i < moves_uci.length; i++) {
    if (moverOf(first, i) === userColor) count++;
  }
  return count;
}

// The game result, or null while the game goes on.
export function outcomeOf(startFen: string, moves_uci: string[], limit?: MoveLimit): Outcome | null {
  const chess = replay(startFen, moves_uci);
  if (!chess) return null;
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' };
  const draw = (reason: Reason): Outcome => ({ result: '1/2-1/2', reason });
  if (chess.isStalemate()) return draw('stalemate');
  if (chess.isInsufficientMaterial()) return draw('insufficient');
  if (chess.isThreefoldRepetition()) return draw('threefold');
  if (chess.isDrawByFiftyMoves()) return draw('fifty-move');
  if (limit && userMoveCount(startFen, moves_uci, limit.userColor) >= limit.max) return draw('move-limit');
  return null;
}

// The user's score for a result.
export function scoreOfResult(result: Result, userColor: Color): Score {
  if (result === '1/2-1/2') return 'draw';
  const whiteWon = result === '1-0';
  return whiteWon === (userColor === 'white') ? 'win' : 'loss';
}

// The user's score for a finished game.
export function scoreFor(outcome: Outcome, userColor: Color): Score {
  return scoreOfResult(outcome.result, userColor);
}

// SAN for each UCI move, from the start position (illegal moves fall back to the UCI text).
export function sanList(startFen: string, moves_uci: string[]): string[] {
  const sans: string[] = [];
  let fen = startFen;
  for (const uci of moves_uci) {
    sans.push(uciToSan(fen, uci) ?? uci);
    fen = applyUci(fen, uci) ?? fen;
  }
  return sans;
}

// e.g. "You won by checkmate", "Draw by stalemate".
export function describeOutcome(outcome: Outcome, userColor: Color): string {
  const score = scoreFor(outcome, userColor);
  const head = score === 'draw' ? 'Draw' : score === 'win' ? 'You won' : 'You lost';
  return `${head} ${REASON_TEXT[outcome.reason]}`;
}

// The moves left after a takeback: everything before the user's last move (that move and the reply go).
// Returns the same list when the user has not moved yet.
export function takebackMoves(startFen: string, moves_uci: string[], userColor: Color): string[] {
  const first = sideToMove(startFen);
  for (let i = moves_uci.length - 1; i >= 0; i--) {
    if (moverOf(first, i) === userColor) return moves_uci.slice(0, i);
  }
  return moves_uci;
}
