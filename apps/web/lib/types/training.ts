// Ladder, goals, daily plan, puzzles and drill (spec 05).

// ---- Ladder, goals, plan ----
export type LadderResponse = {
  time_class: string;
  // null until the API has enough games to estimate a rating.
  rating: number | null;
  target: number;
  start_rating: number;
  started_at: string;
  rungs: { rating: number; state: 'passed' | 'current' | 'next' }[];
};

export type Goal = {
  id: string;
  kind: string;
  title: string;
  progress: number;
  target: number;
  status: 'active' | 'done' | 'expired';
};

export type GoalsResponse = { week_start: string; goals: Goal[] };

export type PlanItem = {
  kind: 'puzzles' | 'lesson' | 'scenario' | 'review' | 'play' | 'tutorial';
  title: string;
  done: number;
  target: number;
  reason?: string;
  href?: string;
  url?: string;
  lesson_id?: string;
  scenario_id?: string;
  game_id?: string;
};

export type PlanResponse = { items: PlanItem[] };

// ---- Puzzles and drill ----
// Where an own puzzle came from (spec 16 §1.2). Library puzzles have origin null.
export type PuzzleOrigin = {
  game_id: string;
  opp_username: string;
  end_time: string;
  color: 'white' | 'black';
  move_no: number;
  played_san: string;
  best_san: string;
  cp_before: number | null;
  cp_after: number | null;
  mate_before: number | null;
  mate_after: number | null;
  kind: 'win' | 'save';
  tags: string[];
};

export type Puzzle = {
  id: string;
  source: 'lichess' | 'own';
  fen: string;
  moves: string[];
  has_setup: boolean;
  rating: number;
  themes: string[];
  game_url?: string;
  origin: PuzzleOrigin | null;
};

// GET /puzzles/themes?source=own: the user's own puzzle themes, most common first (spec 16 §1.1).
export type PuzzleThemesResponse = { items: { theme: string; count: number }[] };

export type PuzzleBatchResponse = { items: Puzzle[]; puzzle_rating: number };

export type PuzzleAttemptRequest = { solved: boolean; ms: number };
export type PuzzleAttemptResponse = { puzzle_rating: number; delta: number };

export type PuzzleBulkRequest = {
  items: { puzzle_id: string; solved: boolean; ms: number; at: string }[];
};
export type PuzzleBulkResponse = { puzzle_rating: number };

export type DrillNextResponse = {
  id: string;
  fen: string;
  orientation: 'white' | 'black';
  // null when the drill position has no previous move (e.g. the start of the game).
  last_move_uci: string | null;
  question: string;
  options: { id: string; text: string }[];
  origin: { game_id: string; opp_username: string; end_time: string; move_no: number } | null;
};

// move_ok is computed by the browser engine (200k nodes, win% drop < 10); the server checks move_uci is legal.
export type DrillAnswerRequest = { option_id: string; move_uci: string; move_ok: boolean };
export type DrillAnswerResponse = {
  threat_correct: boolean;
  move_ok: boolean;
  correct_option_id: string;
  best_san: string;
  passed: boolean;
};

// ---- Habits (GET /habits, spec 16 §2.4) ----
export type HabitTag =
  | 'hung_piece'
  | 'opening_error'
  | 'fast_blunder'
  | 'missed_tactic'
  | 'missed_mate'
  | 'failed_conversion'
  | 'unused_clock_loss'
  | 'early_resign';

export type Habit = {
  tag: HabitTag;
  games: number;
  recent: number;
  prior: number;
  practice: string;
};

export type HabitsResponse = { items: Habit[] };
