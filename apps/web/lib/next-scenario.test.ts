import { describe, expect, it } from 'vitest';
import type { ScenarioItem, ScenariosResponse } from './types';
import { nextUnpassed } from './next-scenario';

function item(id: string, best_status: ScenarioItem['best_status']): ScenarioItem {
  return { id, game_id: 'g', opp_username: 'opp', end_time: '2026-12-01T12:00:00Z', result: 'loss', move_number: 10, objective: 'win', start_cp: 0, best_status };
}

const data: ScenariosResponse = {
  groups: [
    { theme: 'a', title: 'A', items: [item('s1', 'passed'), item('s2', 'none')] },
    { theme: 'b', title: 'B', items: [item('s3', 'failed')] },
  ],
};

describe('nextUnpassed', () => {
  it('returns the first unpassed scenario after the current one', () => {
    expect(nextUnpassed(data, 'x')?.id).toBe('s2');
  });

  it('skips the scenario just played and passed ones', () => {
    expect(nextUnpassed(data, 's2')?.id).toBe('s3');
  });

  it('returns null when everything else is passed', () => {
    const done: ScenariosResponse = {
      groups: [{ theme: 'a', title: 'A', items: [item('s1', 'passed'), item('s2', 'none')] }],
    };
    expect(nextUnpassed(done, 's2')).toBeNull();
  });
});
