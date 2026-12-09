import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { isBrilliant, materialOf } from './brilliant';

const START = new Chess().fen();

// 1.e4 e5 2.Bc4 Nc6 3.Nf3 Nf6: White to move. Bxf7+ Kxf7 gives up the bishop; no white piece defends f7.
const SACRIFICE = (() => {
  const game = new Chess();
  for (const san of ['e4', 'e5', 'Bc4', 'Nc6', 'Nf3', 'Nf6']) game.move(san);
  return game.fen();
})();

describe('isBrilliant', () => {
  it('is true for a best move whose first two PV plies give up a bishop', () => {
    expect(
      isBrilliant({
        fen: SACRIFICE,
        pv: ['c4f7', 'e8f7'],
        winBefore: 60,
        drop: 0,
      }),
    ).toBe(true);
  });

  it('is false for a best move that gives up no material', () => {
    expect(isBrilliant({ fen: START, pv: ['e2e4', 'e7e5'], winBefore: 50, drop: 0 })).toBe(false);
  });

  it('is false when the position was already completely winning', () => {
    expect(
      isBrilliant({
        fen: SACRIFICE,
        pv: ['c4f7', 'e8f7'],
        winBefore: 95,
        drop: 0,
      }),
    ).toBe(false);
  });

  it('is false when the played move lost 5 or more win chance', () => {
    expect(
      isBrilliant({
        fen: SACRIFICE,
        pv: ['c4f7', 'e8f7'],
        winBefore: 60,
        drop: 6,
      }),
    ).toBe(false);
  });

  it('counts only the first two PV plies', () => {
    // The bishop is lost on ply 4 of the line, after the two plies that count.
    expect(
      isBrilliant({
        fen: SACRIFICE,
        pv: ['d2d4', 'd7d5', 'c4f7', 'e8f7'],
        winBefore: 60,
        drop: 0,
      }),
    ).toBe(false);
  });
});

describe('materialOf', () => {
  it('uses P1 N3 B3 R5 Q9 and ignores the king', () => {
    expect(materialOf(new Chess(START), 'w')).toBe(8 + 2 * 3 + 2 * 3 + 2 * 5 + 9);
  });
});
