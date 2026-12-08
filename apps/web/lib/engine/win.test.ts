import { describe, expect, it } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { classify, winDrop, winPercent } from './win';

const cp = (v: number): Eval => ({ best_uci: '', cp: v, mate: null, pv_uci: [] });
const mate = (v: number): Eval => ({ best_uci: '', cp: null, mate: v, pv_uci: [] });

describe('winPercent', () => {
  it('is fifty percent when even', () => {
    expect(winPercent(cp(0))).toBeCloseTo(50, 9);
  });

  it('follows the lichess curve', () => {
    // +100 cp is about 59%, -100 cp about 41%; the curve is symmetric around 50.
    expect(Math.abs(winPercent(cp(100)) - 59.1)).toBeLessThan(0.2);
    expect(winPercent(cp(-100)) + winPercent(cp(100))).toBeCloseTo(100, 9);
  });

  it('decides mate scores', () => {
    expect(winPercent(mate(3))).toBe(100);
    expect(winPercent(mate(-1))).toBe(0);
    expect(winPercent(mate(0))).toBe(0);
  });
});

describe('winDrop', () => {
  it('is zero when the mover keeps the same evaluation', () => {
    expect(winDrop(cp(0), cp(0))).toBeCloseTo(0, 9);
  });

  it('is large when a won position is thrown away', () => {
    // Mover at +300 before; opponent at +300 after means the mover is now at -300.
    expect(winDrop(cp(300), cp(300))).toBeGreaterThan(40);
  });
});

describe('classify', () => {
  it('uses the drop thresholds', () => {
    expect(classify(15, false)).toBe('blunder');
    expect(classify(10, false)).toBe('mistake');
    expect(classify(5, false)).toBe('inaccuracy');
    expect(classify(4.9, true)).toBe('best');
    expect(classify(4.9, false)).toBe('good');
  });
});
