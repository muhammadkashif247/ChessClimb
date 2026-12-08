import { describe, expect, it } from 'vitest';
import { allMovesAllowed, tokens } from './validate';

describe('allMovesAllowed (spec 03 rule zero)', () => {
  it('accepts moves the engine supplied, ignoring check and mate marks', () => {
    expect(allMovesAllowed(['You played Bxf6, then Qxf6# came.'], ['Bxf6', 'Qxf6', 'Nd5'])).toBe(true);
    expect(allMovesAllowed(['Push e8=Q+ later.'], ['e8=Q'])).toBe(true);
  });

  it('rejects an invented move', () => {
    expect(allMovesAllowed(['Try Rxh7 instead.'], ['Bxf6', 'Qxf6'])).toBe(false);
    expect(allMovesAllowed(['Bxf6 and then Qh5 wins.'], ['Bxf6', 'Qxf6'])).toBe(false);
  });

  it('handles castling written with O or 0', () => {
    expect(allMovesAllowed(['Castle with O-O now.'], ['O-O'])).toBe(true);
    expect(allMovesAllowed(['Castle with 0-0 now.'], ['O-O'])).toBe(true);
    expect(allMovesAllowed(['Long castle 0-0-0 is fine.'], ['O-O-O'])).toBe(true);
    expect(allMovesAllowed(['Try 0-0 here.'], ['O-O-O'])).toBe(false);
  });

  it('reads lowercase piece letters as the uppercase move', () => {
    expect(allMovesAllowed(['Try nf3 or qxf7.'], ['Nf3', 'Qxf7+'])).toBe(true);
    expect(allMovesAllowed(['Try nf3.'], ['Nd2'])).toBe(false);
    expect(allMovesAllowed(['Try qxf7.'], ['Qxf6'])).toBe(false);
  });

  it('keeps pawn moves as pawn moves, including lowercase files', () => {
    expect(tokens('Play exd5 and bxc3.')).toEqual(['exd5', 'bxc3']);
    expect(allMovesAllowed(['Play exd5.'], ['exd5'])).toBe(true);
    expect(allMovesAllowed(['Play bxf6 now.'], ['bxf6'])).toBe(true);
    expect(allMovesAllowed(['Play exd5.'], ['Ed5'])).toBe(false);
  });

  it('checks promotion pieces exactly', () => {
    expect(allMovesAllowed(['Promote to e8=R.'], ['e8=Q'])).toBe(false);
    expect(allMovesAllowed(['Promote to e8=Q.'], ['e8=Q'])).toBe(true);
  });

  it('finds no tokens in plain words', () => {
    expect(tokens('a bad bishop on the b file')).toEqual([]);
  });
});
