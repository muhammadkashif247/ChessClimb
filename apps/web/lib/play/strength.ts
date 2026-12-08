// Engine strength levels for /play and endgame practice (spec 13 section 1).
// ponytail: approximate strengths; calibrate from real results
export type Strength = { rating: number; skill: number; movetime: number };

export const STRENGTHS: readonly Strength[] = [
  { rating: 400, skill: 0, movetime: 50 },
  { rating: 800, skill: 3, movetime: 100 },
  { rating: 1200, skill: 6, movetime: 200 },
  { rating: 1600, skill: 10, movetime: 300 },
  { rating: 2000, skill: 15, movetime: 500 },
  { rating: 2400, skill: 20, movetime: 800 },
];

const DEFAULT_RATING = 800;

// The table entry nearest to the rating. Ties go to the lower level; null (no rating yet) gives 800.
export function nearestStrength(rating: number | null): Strength {
  const target = rating ?? DEFAULT_RATING;
  let best = STRENGTHS[0];
  for (const s of STRENGTHS) {
    if (Math.abs(s.rating - target) < Math.abs(best.rating - target)) best = s;
  }
  return best;
}
