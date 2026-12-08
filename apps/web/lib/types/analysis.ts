// Browser-engine analysis (api-contract.md: Sync and analysis; spec 09 "Analysis").

// Raw UCI score from the side to move's view. best_uci is "" for terminal positions.
export type Eval = { best_uci: string; cp: number | null; mate: number | null; pv_uci: string[] };

export type AnalysisQueueItem = {
  game_id: string;
  start_fen: string;
  moves_uci: string[];
  ply_count: number;
  kind: 'deep' | 'background';
  nodes: number;
};

// GET /analysis/queue?n=3
export type AnalysisQueue = {
  items: AnalysisQueueItem[];
  deep_remaining: number;
  background_remaining: number;
};

// POST /analysis/{game_id}: evals.length must be ply_count + 1.
export type AnalysisSubmitRequest = { evals: Eval[] };
export type AnalysisSubmitResponse = { status: 'done'; refreshed: boolean };
