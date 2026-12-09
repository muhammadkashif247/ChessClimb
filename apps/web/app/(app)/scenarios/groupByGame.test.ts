import { describe, expect, it } from 'vitest';
import type { ScenarioItem } from '@/lib/types/scenarios';
import { groupByGame, resultWord } from './groupByGame';

const item = (over: Partial<ScenarioItem>): ScenarioItem => ({
  id: 'x',
  game_id: 'g1',
  opp_username: 'rival',
  end_time: '2026-11-02T10:00:00Z',
  result: 'loss',
  move_number: 20,
  objective: 'convert',
  start_cp: 150,
  best_status: 'none',
  ...over,
});

describe('groupByGame', () => {
  it('groups by game, newest game first, moves in order', () => {
    const groups = groupByGame([
      item({ id: 'a', game_id: 'old', end_time: '2026-10-01T10:00:00Z', move_number: 9 }),
      item({ id: 'b', game_id: 'new', end_time: '2026-11-02T10:00:00Z', move_number: 30 }),
      item({ id: 'c', game_id: 'new', end_time: '2026-11-02T10:00:00Z', move_number: 12 }),
      item({ id: 'd', game_id: 'old', end_time: '2026-10-01T10:00:00Z', move_number: 4 }),
    ]);
    expect(groups.map((g) => g.gameId)).toEqual(['new', 'old']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['c', 'b']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['d', 'a']);
  });

  it('keeps the opponent, date and result of each game', () => {
    const [group] = groupByGame([item({ opp_username: 'rival', result: 'win' })]);
    expect(group).toMatchObject({ opp: 'rival', endTime: '2026-11-02T10:00:00Z', result: 'win' });
  });

  it('returns no groups for no items', () => {
    expect(groupByGame([])).toEqual([]);
  });
});

describe('resultWord', () => {
  it('names the result and passes unknown values through', () => {
    expect(resultWord('win')).toBe('Won');
    expect(resultWord('loss')).toBe('Lost');
    expect(resultWord('draw')).toBe('Draw');
    expect(resultWord('abandoned')).toBe('abandoned');
  });
});
