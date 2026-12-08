import { describe, expect, it } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { gameAccuracy, keyMoments, labelMove, moveAccuracy, sideSummary, winPercent } from './score';

const cp = (v: number): Eval => ({ best_uci: '', cp: v, mate: null, pv_uci: [] });

// Same fixed numbers as the Rust tests in apps/api/src/analysis/win.rs and moves.rs.
describe('labelMove (moves.rs thresholds)', () => {
  it('labels a hanging queen as a blunder', () => {
    // Before: +30 for the mover. After: the opponent is at +900, so the mover keeps about 3.5%.
    const drop = labelMove(winPercent(cp(30)), 100 - winPercent(cp(900)), false);
    expect(drop).toBe('blunder');
  });

  it('labels the engine move with a small loss as best', () => {
    // 1. e4 from an even position. Black's reply is -60 for black, so the mover is at 55.5%, a gain.
    expect(labelMove(winPercent(cp(0)), 100 - winPercent(cp(-60)), true)).toBe('best');
  });

  it('uses the drop thresholds 15, 10 and 5', () => {
    expect(labelMove(60, 45, false)).toBe('blunder');
    expect(labelMove(60, 50, false)).toBe('mistake');
    expect(labelMove(60, 55, false)).toBe('inaccuracy');
    expect(labelMove(60, 55.1, true)).toBe('best');
    expect(labelMove(60, 55.1, false)).toBe('good');
  });
});

describe('moveAccuracy', () => {
  it('is 100 when no win chance is lost', () => {
    expect(moveAccuracy(50, 50)).toBeCloseTo(100, 3);
  });

  it('is about 63.6 for a 10 point drop', () => {
    expect(moveAccuracy(60, 50)).toBeCloseTo(63.6, 1);
  });

  it('is clamped to 0..100', () => {
    expect(moveAccuracy(50, 80)).toBe(100);
    expect(moveAccuracy(100, 0)).toBe(0);
  });
});

describe('gameAccuracy and sideSummary', () => {
  it('is null with no moves and the mean otherwise', () => {
    expect(gameAccuracy([])).toBeNull();
    expect(gameAccuracy([90, 80])).toBe(85);
  });

  it('counts labels and averages accuracy for one side only', () => {
    const moves = [
      { side: 'white' as const, label: 'best' as const, accuracy: 100 },
      { side: 'white' as const, label: 'blunder' as const, accuracy: 40 },
      { side: 'black' as const, label: 'good' as const, accuracy: 90 },
    ];
    const white = sideSummary(moves, 'white');
    expect(white.accuracy).toBe(70);
    expect(white.counts).toEqual({ best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 });
    expect(sideSummary(moves, 'black').counts.good).toBe(1);
  });
});

describe('keyMoments', () => {
  it('returns the biggest jumps first, as plies (position after the move)', () => {
    // Jumps: ply 1 = 0, ply 2 = 40, ply 3 = 2, ply 4 = 68.
    expect(keyMoments([50, 50, 90, 88, 20])).toEqual([
      { ply: 4, swing: 68 },
      { ply: 2, swing: 40 },
      { ply: 3, swing: 2 },
    ]);
  });

  it('is empty for a series with no jump to measure', () => {
    expect(keyMoments([50])).toEqual([]);
  });
});
