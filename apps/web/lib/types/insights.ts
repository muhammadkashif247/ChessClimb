// All-games stats and weakness profile (spec 02) and the games list/review types.

// ---- Insights (AllGames and Weakness from spec 02) ----
export type ResultCounts = { win: number; loss: number; draw: number };

export type RatingPoint = { t: string; r: number };

export type AllGames = {
  games_total: number;
  by_time_class: Record<string, ResultCounts & { games: number; current: number; best: number }>;
  rating_history: Record<string, RatingPoint[]>;
  openings: ({ name: string; color: 'white' | 'black'; games: number } & ResultCounts)[];
  by_color: { white: ResultCounts; black: ResultCounts };
  loss_methods: Record<string, number>;
  resign_move_median: number | null;
  loss_clock_left_median_s: number | null;
  after_loss_10min: { games: number; win_rate: number | null };
  games_per_day: { avg: number; max: number };
};

export type WeaknessKey =
  | 'piece_safety'
  | 'time_use'
  | 'resigning'
  | 'conversion'
  | 'opening'
  | 'tactics_vision'
  | 'transfer';

export type WeaknessMetrics = {
  blunders_per_game: number;
  mistakes_per_game: number;
  hung_pieces_per_game: number;
  early_loss_pct: number;
  opening_errors_per_game: number;
  fast_blunder_share: number;
  early_resign_count: number;
  conversion_rate: number;
  unused_clock_loss_pct: number;
  avg_seconds_per_move: number;
  puzzle_gap: number;
};

export type Weakness = {
  games: number;
  band: string;
  rating: number;
  puzzle_rating: number;
  metrics: WeaknessMetrics;
  top: { key: WeaknessKey; score: number; evidence: string }[];
  themes: string[];
};

export type InsightsResponse = { all_games: AllGames; weakness: Weakness | null; computed_at: string };

// ---- Games and review ----
// List envelope for every paged endpoint (api-contract.md, Conventions).
export type Paged<T> = { items: T[]; page: number; per_page: number; total: number };

export type GameFilter = 'all' | 'losses' | 'analysed';

export type GameSummary = {
  id: string;
  url: string;
  end_time: string;
  time_class: string;
  color: 'white' | 'black';
  result: string;
  my_result_code: string;
  my_rating: number;
  opp_username: string;
  opp_rating: number;
  opening: string | null;
  ply_count: number;
  analysis_status: 'none' | 'queued' | 'running' | 'done' | 'failed';
  tags: string[];
};

export type MoveAnalysis = {
  ply: number;
  played_san: string;
  best_san: string;
  pv_san: string[];
  cp_before: number | null;
  mate_before: number | null;
  cp_after: number | null;
  mate_after: number | null;
  win_before: number;
  win_after: number;
  label: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
  time_spent: number | null;
};

export type GameDetail = GameSummary & {
  moves_uci: string[];
  moves_san: string[];
  start_fen: string;
  my_clocks: number[];
  analysis: MoveAnalysis[];
};

// Shape of the AI explanation text (spec 03). Not an API response: the browser keeps it.
export type Explanation = {
  summary: string;
  what_went_wrong: string;
  better_idea: string;
  habit_tip: string;
};

// GET /games/{id}/facts/{ply}: Stockfish facts only. The browser builds the explanation (spec 03/09).
export type ExplainFacts = {
  fen: string;
  board_ascii: string;
  side: 'white' | 'black';
  move_number: number;
  played_san: string;
  best_san: string;
  pv_san: string[];
  eval_before: string;
  eval_after: string;
  label: MoveAnalysis['label'];
  tags: string[];
  player_band: string;
};
