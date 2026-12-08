import { describe, expect, it } from 'vitest';
import { blocks, shiftHours, weakestPhase } from './insights-deep';
import type { DeepInsights, HourBucket } from './types/deep';

const hour = (h: number, games: number, win: number): HourBucket => ({ hour: h, games, win, loss: games - win, draw: 0 });

describe('shiftHours', () => {
  it('moves UTC hours to local hours and keeps 24 entries', () => {
    const out = shiftHours([hour(23, 2, 1)], 120);
    expect(out).toHaveLength(24);
    expect(out[1]).toMatchObject({ hour: 1, games: 2, win: 1 });
    expect(out[23].games).toBe(0);
  });

  it('wraps negative offsets around midnight', () => {
    const out = shiftHours([hour(0, 3, 2)], -300);
    expect(out[19]).toMatchObject({ hour: 19, games: 3, win: 2 });
  });

  it('rounds half-hour zones to the nearest whole hour', () => {
    expect(shiftHours([hour(10, 1, 1)], 330)[16].games).toBe(1);
  });

  it('leaves the hours alone at UTC', () => {
    expect(shiftHours([hour(7, 4, 2)], 0)[7]).toMatchObject({ games: 4, win: 2 });
  });
});

describe('blocks', () => {
  it('groups hours into the four blocks', () => {
    const all = Array.from({ length: 24 }, (_, h) => hour(h, 1, 0));
    const out = blocks(all);
    expect(out.map((b) => [b.key, b.games])).toEqual([
      ['night', 6],
      ['morning', 6],
      ['afternoon', 6],
      ['evening', 6],
    ]);
  });

  it('gives a win rate only for blocks with at least 5 games', () => {
    const out = blocks([hour(9, 4, 4), hour(14, 10, 3)]);
    expect(out[1].winRate).toBeNull();
    expect(out[2].winRate).toBeCloseTo(0.3);
  });
});

const phase = (moves: number, accuracy: number | null) => ({ moves, accuracy, mistakes: null, blunders: null });

describe('weakestPhase', () => {
  it('picks the lowest accuracy among phases with moves', () => {
    const phases: DeepInsights['phases'] = {
      opening: phase(100, 71.4),
      middlegame: phase(200, 63),
      endgame: phase(50, 58.2),
    };
    expect(weakestPhase(phases)).toBe('endgame');
  });

  it('ignores phases with no moves', () => {
    const phases: DeepInsights['phases'] = {
      opening: phase(0, null),
      middlegame: phase(20, 60),
      endgame: phase(0, null),
    };
    expect(weakestPhase(phases)).toBe('middlegame');
  });

  it('returns null when no phase has moves', () => {
    const none = phase(0, null);
    expect(weakestPhase({ opening: none, middlegame: none, endgame: none })).toBeNull();
  });
});
