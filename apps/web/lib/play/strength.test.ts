import { describe, expect, it } from 'vitest';
import { nearestStrength, STRENGTHS } from './strength';

describe('nearestStrength', () => {
  it('defaults to 800 without a rating', () => {
    expect(nearestStrength(null).rating).toBe(800);
  });

  it('returns the table entry closest to the rating', () => {
    expect(nearestStrength(1250).rating).toBe(1200);
    expect(nearestStrength(1500).rating).toBe(1600);
    expect(nearestStrength(100).rating).toBe(400);
    expect(nearestStrength(3000).rating).toBe(2400);
  });

  it('breaks a tie towards the lower level', () => {
    expect(nearestStrength(1000).rating).toBe(800);
  });

  it('returns each table entry unchanged for its own rating', () => {
    for (const s of STRENGTHS) expect(nearestStrength(s.rating)).toEqual(s);
  });
});
