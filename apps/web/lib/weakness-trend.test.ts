import { describe, expect, it } from 'vitest';
import type { Progress, TrendMetric } from '@/lib/types/progress';
import { trendFor } from './weakness-trend';

function progressWith(metrics: TrendMetric[]): Progress {
  return {
    analysed_games: 12,
    trends: { window: 10, metrics },
    streak: { weeks: 0, days_this_week: 0, target_days: 3, active_today: false },
    xp: { total: 0, level: 1, level_xp: 0, next_level_xp: 200 },
    since_start: { puzzles_solved: 0, lessons_done: 0, scenarios_passed: 0, games_analysed: 12 },
    mistakes_due: 0,
    last_active_at: null,
  };
}

describe('trendFor', () => {
  it('reads a lower-is-better metric as improving when it falls', () => {
    const p = progressWith([{ key: 'blunders_per_game', recent: 1, previous: 2, better: 'lower' }]);
    expect(trendFor('tactics_vision', p)).toEqual({ previous: 2, recent: 1, better: 'lower', direction: 'improving' });
  });

  it('reads a higher-is-better metric as worse when it falls', () => {
    const p = progressWith([{ key: 'conversion_rate', recent: 0.4, previous: 0.6, better: 'higher' }]);
    expect(trendFor('conversion', p)?.direction).toBe('worse');
  });

  it('holds when the change is within 5% of the previous value', () => {
    const p = progressWith([{ key: 'avg_seconds_per_move', recent: 10.4, previous: 10, better: 'higher' }]);
    expect(trendFor('time_use', p)?.direction).toBe('holding');
  });

  it('holds when there is no previous value', () => {
    const p = progressWith([{ key: 'hung_pieces_per_game', recent: 2, previous: null, better: 'lower' }]);
    expect(trendFor('piece_safety', p)).toEqual({ previous: null, recent: 2, better: 'lower', direction: 'holding' });
  });

  it('returns null when the metric is missing, the trends are null, or the key has no metric', () => {
    const p = progressWith([{ key: 'blunders_per_game', recent: 1, previous: 2, better: 'lower' }]);
    expect(trendFor('piece_safety', p)).toBeNull();
    expect(trendFor('transfer', p)).toBeNull();
    expect(trendFor('tactics_vision', { ...p, trends: null })).toBeNull();
  });
});
