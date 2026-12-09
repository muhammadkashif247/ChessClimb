// Scenarios (api-contract.md: Scenarios). The browser plays the opponent with its engine.

export type ScenarioItem = {
  id: string;
  game_id: string;
  opp_username: string;
  end_time: string;
  result: string;
  move_number: number;
  objective: string;
  start_cp: number | null;
  best_status: 'none' | 'passed' | 'failed';
};

export type ScenariosResponse = {
  groups: { theme: string; title: string; items: ScenarioItem[] }[];
};

export type ScenarioRunResponse = {
  run_id: string;
  fen: string;
  orientation: 'white' | 'black';
  objective: string;
  moves_left: number;
  engine_skill: number;
  start_cp: number | null;
};

// POST /scenario-runs/{id}/finish. moves_uci holds both sides' moves from the run's FEN, user first,
// at most 12 user moves. The final eval is from the user's view.
export type ScenarioFinishRequest = {
  moves_uci: string[];
  final_cp: number | null;
  final_mate: number | null;
};

export type DebriefFacts = {
  theme: string;
  objective: string;
  start_cp: number | null;
  final_cp: number | null;
  final_mate: number | null;
  user_moves_san: string[];
  engine_moves_san: string[];
  result: 'passed' | 'failed';
};

export type ScenarioFinishResponse = {
  status: 'passed' | 'failed';
  final_cp: number | null;
  debrief_facts: DebriefFacts;
};
