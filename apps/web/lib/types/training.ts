// Ladder, goals, daily plan, puzzles, drill and openings (spec 05).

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
  href?: string;
  url?: string;
  lesson_id?: string;
  scenario_id?: string;
  game_id?: string;
};

export type PlanResponse = { items: PlanItem[] };

// ---- Puzzles and drill ----
export type Puzzle = {
  id: string;
  source: 'lichess' | 'own';
  fen: string;
  moves: string[];
  has_setup: boolean;
  rating: number;
  themes: string[];
  game_url?: string;
};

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

// ---- Openings ----
export type RepertoireResponse = {
  band: string;
  white: string[][];
  black_vs_e4: string[][];
  black_vs_d4: string[][];
  black_vs_other: string[][];
};

export type OpeningDrillResponse = {
  line_id: string;
  side: 'white' | 'black';
  moves_san: string[];
};

export type OpeningDrillResultRequest = { passed: boolean };
// null means the line is learned and will not come back.
export type OpeningDrillResultResponse = { next_due_at: string | null };

export type DeviationsResponse = {
  items: {
    game_id: string;
    end_time: string;
    color: 'white' | 'black';
    ply: number;
    played_san: string;
    expected_san: string[];
  }[];
};
