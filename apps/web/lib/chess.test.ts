import { describe, expect, it } from 'vitest';
import { applyUci, legalMoves, parseUci, uciToSan } from './chess';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CASTLE = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
const PROMO = '8/P6k/8/8/8/8/8/K7 w - - 0 1';

describe('uciToSan', () => {
  it('converts a normal pawn move', () => {
    expect(uciToSan(START, 'e2e4')).toBe('e4');
  });

  it('converts a knight move with disambiguation-free SAN', () => {
    expect(uciToSan(START, 'g1f3')).toBe('Nf3');
  });

  it('converts kingside and queenside castling (king e1g1 / e1c1)', () => {
    expect(uciToSan(CASTLE, 'e1g1')).toBe('O-O');
    expect(uciToSan(CASTLE, 'e1c1')).toBe('O-O-O');
  });

  it('converts a promotion with the chosen piece', () => {
    expect(uciToSan(PROMO, 'a7a8q')).toBe('a8=Q');
    expect(uciToSan(PROMO, 'a7a8n')).toBe('a8=N');
  });

  it('returns null for an illegal, malformed or non-UCI input', () => {
    expect(uciToSan(START, 'e2e5')).toBeNull();
    expect(uciToSan(START, 'e7e5')).toBeNull();
    expect(uciToSan(START, 'Nf3')).toBeNull();
    expect(uciToSan(START, '')).toBeNull();
  });
});

describe('applyUci', () => {
  it('returns the FEN after the move', () => {
    expect(applyUci(START, 'e2e4')).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
  });

  it('returns null for an illegal move', () => {
    expect(applyUci(START, 'e2e5')).toBeNull();
  });
});

describe('legalMoves', () => {
  it('lists the 20 opening moves as UCI', () => {
    const moves = legalMoves(START);
    expect(moves).toHaveLength(20);
    expect(moves).toContain('e2e4');
    expect(moves).toContain('g1f3');
  });

  it('lists castling as king two-square moves and promotions with a piece', () => {
    expect(legalMoves(CASTLE)).toContain('e1g1');
    expect(legalMoves(PROMO)).toContain('a7a8q');
  });
});

describe('parseUci', () => {
  it('parses a promotion and rejects garbage', () => {
    expect(parseUci('a7a8q')).toEqual({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(parseUci('a7a8k')).toBeNull();
    expect(parseUci('e2e4 ')).toBeNull();
  });
});
