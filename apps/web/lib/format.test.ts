import { describe, expect, it } from 'vitest';
import { formatEval } from './format';

describe('formatEval', () => {
  it('signs non-zero evaluations', () => {
    expect(formatEval(120, null)).toBe('+1.2');
    expect(formatEval(-250, null)).toBe('-2.5');
  });

  it('prints "0.0" without a sign when the rounded value is zero', () => {
    expect(formatEval(-3, null)).toBe('0.0');
    expect(formatEval(4, null)).toBe('0.0');
    expect(formatEval(0, null)).toBe('0.0');
  });

  it('prints mate with a sign for the side that mates', () => {
    expect(formatEval(null, 3)).toBe('#3');
    expect(formatEval(null, -2)).toBe('-#2');
  });

  it('returns a dash when there is no evaluation', () => {
    expect(formatEval(null, null)).toBe('—');
  });
});
