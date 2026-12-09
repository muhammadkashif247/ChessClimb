// Brilliant (spec 20 §5): a best or near-best move that gives up material. After the engine's first two PV plies
// the mover has at least 2 points less than before, and the position was not already completely won.
import { Chess } from 'chess.js';
import { parseUci } from '@/lib/chess';

// Piece values for the sacrifice test (P1 N3 B3 R5 Q9). Kings are not counted.
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
export const BRILLIANT_MIN_SACRIFICE = 2;
export const BRILLIANT_MAX_WIN = 90;
// Win chance lost below this counts as "within the best threshold" (the same band classify() calls best or good).
export const BEST_DROP = 5;

export function materialOf(board: Chess, color: 'w' | 'b'): number {
  let total = 0;
  for (const row of board.board()) {
    for (const square of row) {
      if (square && square.color === color) total += VALUE[square.type] ?? 0;
    }
  }
  return total;
}

// `fen` is the position before the move, `pv` the engine's best line from it (UCI), `winBefore` the mover's win%,
// `drop` the win chance the played move lost.
export function isBrilliant({
  fen,
  pv,
  winBefore,
  drop,
}: {
  fen: string;
  pv: string[];
  winBefore: number;
  drop: number;
}): boolean {
  if (winBefore >= BRILLIANT_MAX_WIN || drop >= BEST_DROP) return false;
  let board: Chess;
  try {
    board = new Chess(fen);
  } catch {
    return false;
  }
  const mover = board.turn();
  const before = materialOf(board, mover);
  for (const uci of pv.slice(0, 2)) {
    const move = parseUci(uci);
    if (!move) return false;
    try {
      board.move(move);
    } catch {
      return false;
    }
  }
  return before - materialOf(board, mover) >= BRILLIANT_MIN_SACRIFICE;
}
