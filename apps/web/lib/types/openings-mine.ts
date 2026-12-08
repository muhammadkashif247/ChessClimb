// `GET /v1/openings/mine` (spec 14 §3). Mirrors the API contract exactly.

export type OpeningRecord = {
  name: string;
  color: 'white' | 'black';
  games: number;
  win: number;
  loss: number;
  draw: number;
};

export type OpeningMistake = {
  id: string; // "{game_id}-{ply}"
  game_id: string;
  ply: number;
  fen: string; // position before the move, with move counters
  color: 'white' | 'black';
  opening: string | null;
  played_san: string;
  best_san: string;
  best_uci: string;
  label: 'mistake' | 'blunder';
  count: number; // games that repeated this move in this position
};

export type OpeningsMineResponse = {
  openings: OpeningRecord[];
  mistakes: OpeningMistake[];
};
