// Maps a weakness key to its trend metric (specs/11, "API") and says whether the player is improving.
import type { WeaknessKey } from '@/lib/types/insights';
import type { Progress } from '@/lib/types/progress';

export type Direction = 'improving' | 'holding' | 'worse';
export type Trend = { previous: number | null; recent: number; better: 'lower' | 'higher'; direction: Direction };

export const TREND_METRIC: Partial<Record<WeaknessKey, string>> = {
  tactics_vision: 'blunders_per_game',
  piece_safety: 'hung_pieces_per_game',
  opening: 'opening_errors_per_game',
  time_use: 'avg_seconds_per_move',
  conversion: 'conversion_rate',
  resigning: 'early_resign_rate',
};

// A change within 5% of the previous value (or no previous value) counts as holding.
const HOLD_SHARE = 0.05;

export function trendFor(key: WeaknessKey, progress: Progress): Trend | null {
  const metricKey = TREND_METRIC[key];
  if (!metricKey || !progress.trends) return null;
  const metric = progress.trends.metrics.find((m) => m.key === metricKey);
  if (!metric) return null;

  const { previous, recent, better } = metric;
  const delta = recent - (previous ?? recent);
  const holding = previous === null || Math.abs(delta) <= HOLD_SHARE * Math.abs(previous);
  let direction: Direction = 'holding';
  if (!holding) {
    const improved = better === 'lower' ? delta < 0 : delta > 0;
    direction = improved ? 'improving' : 'worse';
  }
  return { previous, recent, better, direction };
}
