// GET /v1/progress (specs/11-progress-coaching.md). Shapes match the spec JSON exactly.

export type TrendMetric = {
  key: string;
  recent: number;
  previous: number | null;
  better: 'lower' | 'higher';
};

export type Progress = {
  analysed_games: number;
  trends: null | { window: number; metrics: TrendMetric[] };
  streak: { weeks: number; days_this_week: number; target_days: number; active_today: boolean };
  xp: { total: number; level: number; level_xp: number; next_level_xp: number };
  since_start: { puzzles_solved: number; lessons_done: number; scenarios_passed: number; games_analysed: number };
  mistakes_due: number;
  last_active_at: string | null;
};
