import { describe, expect, it } from 'vitest';
import { fastFlags, secondsSpent } from './time-flag';
import type { LiveGame, LiveMove } from './types';

// White moves at indexes 0, 2, 4; black at 1, 3, 5. clocks[i] is the seconds left after move i.
const clocks = [600, 600, 598, 560, 596.6, 540];

function move(ply: number, label: LiveMove['label']): LiveMove {
  return {
    ply,
    side: ply % 2 === 0 ? 'white' : 'black',
    played_san: 'x',
    best_san: 'y',
    pv_san: [],
    cp_before: 0,
    mate_before: null,
    cp_after: 0,
    mate_after: null,
    win_before: 50,
    win_after: 40,
    label,
    accuracy: 80,
  };
}

const game: Pick<LiveGame, 'color' | 'clocks'> = { color: 'white', clocks };

describe('secondsSpent', () => {
  it('uses the mover’s own previous clock', () => {
    expect(secondsSpent(clocks, 2)).toBe(2);
    expect(secondsSpent(clocks, 3)).toBe(40);
  });

  it('is null for the first move of each side and without clocks', () => {
    expect(secondsSpent(clocks, 0)).toBeNull();
    expect(secondsSpent(clocks, 1)).toBeNull();
    expect(secondsSpent([], 4)).toBeNull();
  });
});

describe('fastFlags', () => {
  it('flags the user’s mistakes and blunders played in under 5 seconds', () => {
    const moves = [move(2, 'blunder'), move(4, 'mistake'), move(3, 'blunder')];
    expect(fastFlags(game, moves)).toEqual(new Map([[2, 2], [4, 1]]));
  });

  it('ignores good moves, the opponent and slow mistakes', () => {
    const moves = [move(2, 'good'), move(3, 'blunder'), move(4, 'mistake')];
    expect(fastFlags({ color: 'white', clocks: [600, 600, 598, 560, 540] }, moves).size).toBe(0);
  });

  it('is empty when the game has no clocks', () => {
    expect(fastFlags({ color: 'white', clocks: [] }, [move(2, 'blunder')]).size).toBe(0);
  });
});
