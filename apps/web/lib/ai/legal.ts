// Legality checks for lesson content, mirroring the server (apps/api/src/lessons/validate.rs, shakmaty):
// the FEN must pass chess.js validation and load, and the side NOT to move must not be in check.
import { Chess, validateFen } from 'chess.js';
import { uciToSan } from '@/lib/chess';

/** A strict FEN: valid fields, loads, and the side not to move is not in check (shakmaty's OppositeCheck). */
export function fenIsLegal(fen: string): boolean {
  if (!validateFen(fen).ok) return false;
  try {
    new Chess(fen);
    const [board, turn, castling] = fen.trim().split(/\s+/);
    // Flip the side to move, clear en passant (it belongs to the old side) and ask whether that side is in check.
    const other = turn === 'w' ? 'b' : 'w';
    const flipped = new Chess(`${board} ${other} ${castling} - 0 1`);
    return !flipped.isCheck();
  } catch {
    return false;
  }
}

export function uciIsLegal(fen: string, uci: string): boolean {
  return uciToSan(fen, uci) !== null;
}
