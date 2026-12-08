import { describe, expect, it } from 'vitest';
import { plyAtRatio } from './EvalGraph';

describe('plyAtRatio', () => {
  it('maps the left and right edges to the first and last position', () => {
    expect(plyAtRatio(0, 10)).toBe(0);
    expect(plyAtRatio(1, 10)).toBe(9);
  });

  it('maps the middle of the graph to the middle ply and clamps outside clicks', () => {
    expect(plyAtRatio(0.5, 11)).toBe(5);
    expect(plyAtRatio(-1, 10)).toBe(0);
    expect(plyAtRatio(2, 10)).toBe(9);
  });

  it('is zero for a game with one position', () => {
    expect(plyAtRatio(0.7, 1)).toBe(0);
  });
});
