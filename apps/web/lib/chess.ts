import { Chess, type Move } from 'chess.js';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type ParsedUci = { from: string; to: string; promotion?: PromotionPiece };

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function parseUci(uci: string): ParsedUci | null {
  const m = UCI.exec(uci);
  if (!m) return null;
  return { from: m[1], to: m[2], promotion: m[3] as PromotionPiece | undefined };
}

// Plays a UCI move on a FEN. Returns null for malformed or illegal moves (never throws).
function tryMove(fen: string, uci: string): { move: Move; fen: string } | null {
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

export function uciToSan(fen: string, uci: string): string | null {
  return tryMove(fen, uci)?.move.san ?? null;
}

export function applyUci(fen: string, uci: string): string | null {
  return tryMove(fen, uci)?.fen ?? null;
}

// All legal moves for the side to move, as UCI (castling is king e1g1 style; promotions carry the piece).
export function legalMoves(fen: string): string[] {
  return new Chess(fen)
    .moves({ verbose: true })
    .map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
}

// True when the side to move is checkmated.
export function isMateFen(fen: string): boolean {
  return new Chess(fen).isCheckmate();
}

// Plays a SAN move (lesson or opening line). Returns the UCI and the new FEN, or null for an illegal move.
export function applySan(fen: string, san: string): { uci: string; fen: string } | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move(san);
    return { uci: `${move.from}${move.to}${move.promotion ?? ''}`, fen: chess.fen() };
  } catch {
    return null;
  }
}

export function sideToMove(fen: string): 'white' | 'black' {
  return new Chess(fen).turn() === 'w' ? 'white' : 'black';
}
