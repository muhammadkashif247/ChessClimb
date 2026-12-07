import { describe, expect, it } from 'vitest';
import { clampCount, clampPct, rungPct } from './progress';

describe('clampPct', () => {
  it('keeps the percent between 0 and 100', () => {
    expect(clampPct(150, 100)).toBe(100);
    expect(clampPct(-5, 10)).toBe(0);
    expect(clampPct(5, 10)).toBe(50);
  });

  it('returns 0 for a zero or non-finite max or value', () => {
    expect(clampPct(3, 0)).toBe(0);
    expect(clampPct(Number.NaN, 5)).toBe(0);
  });
});

describe('clampCount', () => {
  it('never exceeds the target or drops below zero', () => {
    expect(clampCount(9, 5)).toBe(5);
    expect(clampCount(-1, 5)).toBe(0);
    expect(clampCount(3, 5)).toBe(3);
  });
});

describe('rungPct', () => {
  it('measures progress from the rung start to the target', () => {
    expect(rungPct(550, 500, 600)).toBe(50);
  });

  it('clamps below the start and above the target', () => {
    expect(rungPct(480, 500, 600)).toBe(0);
    expect(rungPct(650, 500, 600)).toBe(100);
  });

  it('handles a rung with no span', () => {
    expect(rungPct(600, 600, 600)).toBe(100);
    expect(rungPct(550, 600, 600)).toBe(0);
  });
});
