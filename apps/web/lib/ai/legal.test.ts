import { describe, expect, it } from 'vitest';
import { fenIsLegal } from './legal';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('fenIsLegal', () => {
  it('accepts the start position and a position where the side to move is in check', () => {
    expect(fenIsLegal(START)).toBe(true);
    expect(fenIsLegal('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1')).toBe(true);
  });

  it('rejects a position where the side not to move is in check', () => {
    expect(fenIsLegal('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toBe(false);
  });

  it('rejects unparseable FENs and a FEN with a bad en passant square', () => {
    expect(fenIsLegal('not a fen')).toBe(false);
    expect(fenIsLegal('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1')).toBe(false);
  });

  it('keeps a legal en passant square after the side flip', () => {
    expect(fenIsLegal('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3')).toBe(true);
  });
});
