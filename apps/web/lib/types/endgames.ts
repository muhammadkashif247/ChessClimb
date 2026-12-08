// Endgames from your games (spec 14 §2): GET /v1/endgames returns {items: Endgame[]}.

export type EndgameGoal = 'win' | 'draw';

export type Endgame = {
  id: string;
  game_id: string;
  ply: number;
  fen: string;
  color: 'white' | 'black';
  goal: EndgameGoal;
  played_san: string;
  best_san: string;
  end_time: string;
  opp_username: string;
};

export type EndgamesResponse = {
  items: Endgame[];
};
