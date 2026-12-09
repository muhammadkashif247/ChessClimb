import { describe, expect, it } from 'vitest';
import { applyUci } from '@/lib/chess';
import type { Eval } from '@/lib/types/analysis';
import { buildMoves, whiteWinSeries } from './plies';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function fensFor(start: string, uci: string[]): string[] {
  const fens = [start];
  for (const m of uci) fens.push(applyUci(fens[fens.length - 1], m) as string);
  return fens;
}

const ev = (best: string, cp: number, pv: string[] = [best]): Eval => ({ best_uci: best, cp, mate: null, pv_uci: pv });

describe('buildMoves', () => {
  // Same position as the moves.rs test "only the users moves get rows": the eval of each move's after-position.
  it('labels every move, white and black, with scores from the mover view', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3'];
    const fens = fensFor(START, moves);
    const evals = [ev('e2e4', 0), ev('e7e5', -60), ev('g1f3', -10), ev('b8c6', -20)];
    const rows = buildMoves(moves, fens, evals);
    expect(rows.map((r) => r.side)).toEqual(['white', 'black', 'white']);
    expect(rows.map((r) => r.played_san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(rows[0].label).toBe('best');
    // Black's -60 (black's view) is +60 for the mover after 1. e4.
    expect(rows[0].cp_after).toBe(60);
    expect(rows[0].best_san).toBe('e4');
  });

  it('gives the moves so far when only some evals exist', () => {
    const moves = ['e2e4', 'e7e5', 'g1f3'];
    const fens = fensFor(START, moves);
    expect(buildMoves(moves, fens, [ev('e2e4', 0), ev('e7e5', -60)])).toHaveLength(1);
    expect(buildMoves(moves, fens, [ev('e2e4', 0)])).toHaveLength(0);
  });

  it('labels a hanging queen as a blunder with SAN for the move and the best reply', () => {
    // Same position as the moves.rs test "a hanging move is labelled a blunder": Qxd8+ instead of Kf1.
    const start = '3r2k1/8/8/8/8/8/8/3QK3 w - - 0 1';
    const moves = ['d1d8'];
    const fens = fensFor(start, moves);
    const evals: Eval[] = [
      { best_uci: 'e1f1', cp: 30, mate: null, pv_uci: ['e1f1'] },
      { best_uci: 'g8h8', cp: 900, mate: null, pv_uci: [] },
    ];
    const [row] = buildMoves(moves, fens, evals);
    expect(row.played_san).toBe('Qxd8+');
    expect(row.best_san).toBe('Kf1');
    expect(row.pv_san).toEqual(['Kf1']);
    expect(row.label).toBe('blunder');
  });

  it('marks a sacrifice as brilliant only when it was the engine top move', () => {
    // 1.e4 e5 2.Bc4 Nc6 3.Nf3 Nf6 4.Bxf7+ gives up the bishop and loses no win chance.
    const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'g1f3', 'g8f6', 'c4f7'];
    const fens = fensFor(START, moves);
    const sacrificeEval = (best: string): Eval => ({ best_uci: best, cp: 50, mate: null, pv_uci: ['c4f7', 'e8f7'] });
    const before = [...Array(6)].map(() => ev('e2e4', 0));
    const after = ev('e8f7', -50);
    const top = buildMoves(moves, fens, [...before, sacrificeEval('c4f7'), after]);
    expect(top[6].brilliant).toBe(true);
    const notTop = buildMoves(moves, fens, [...before, sacrificeEval('d2d3'), after]);
    expect(notTop[6].brilliant).toBe(false);
  });
});

describe('whiteWinSeries', () => {
  it('flips the score for positions where black is to move', () => {
    const fens = fensFor(START, ['e2e4']);
    const series = whiteWinSeries(fens, [ev('e2e4', 0), ev('e7e5', 100)]);
    expect(series[0]).toBeCloseTo(50, 9);
    // +100 for black is about 41% for white.
    expect(series[1]).toBeCloseTo(40.9, 0);
  });
});
