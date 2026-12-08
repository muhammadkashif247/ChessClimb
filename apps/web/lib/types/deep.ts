// Deeper insights (spec 13 §7): GET /v1/insights/deep.

export type PhaseStats = {
  moves: number;
  accuracy: number | null;
  mistakes: number | null;
  blunders: number | null;
};

export type HourBucket = {
  hour: number;
  games: number;
  win: number;
  loss: number;
  draw: number;
};

export type DeepInsights = {
  phases: { opening: PhaseStats; middlegame: PhaseStats; endgame: PhaseStats };
  hours: HourBucket[];
};
