import { describe, expect, it } from 'vitest';
import { endgameVerdict } from './endgame-verdict';

describe('endgameVerdict', () => {
  it('passes a win only on a win', () => {
    expect(endgameVerdict('win', 'win')).toBe('pass');
    expect(endgameVerdict('win', 'draw')).toBe('fail');
    expect(endgameVerdict('win', 'loss')).toBe('fail');
    expect(endgameVerdict('win', null)).toBeNull();
  });

  it('passes a draw on a draw or a win, and fails only a loss', () => {
    expect(endgameVerdict('draw', 'draw')).toBe('pass');
    expect(endgameVerdict('draw', 'win')).toBe('pass');
    expect(endgameVerdict('draw', 'loss')).toBe('fail');
    expect(endgameVerdict('draw', null)).toBeNull();
  });
});
