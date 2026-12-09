// Plain words for an evaluation: buckets, never numbers, so prose and the analysis board read in everyday English.

export type EvalBucket = 'clearly better' | 'better' | 'about equal' | 'worse' | 'clearly worse';

// Pawns of advantage: 3 or more is clearly better, 1 to 3 better, inside one pawn about equal.
const CLEARLY = 3;
const SLIGHTLY = 1;

/** cp and mate are from the point of view of the side being described (positive means that side is better). */
export function evalBucket(cp: number | null, mate: number | null): EvalBucket {
  if (mate !== null) return mate >= 0 ? 'clearly better' : 'clearly worse';
  const pawns = (cp ?? 0) / 100;
  if (pawns >= CLEARLY) return 'clearly better';
  if (pawns >= SLIGHTLY) return 'better';
  if (pawns > -SLIGHTLY) return 'about equal';
  if (pawns > -CLEARLY) return 'worse';
  return 'clearly worse';
}

/** Bucket for an eval string such as "+0.4", "-3.1", "#3" or "-#2" (see lib/ai/format). Null when unreadable. */
export function bucketFromText(text: string): EvalBucket | null {
  const mate = /^(-?)#(\d+)$/.exec(text.trim());
  if (mate) return evalBucket(null, mate[1] ? -1 : 1);
  if (text.trim() === '') return null;
  const pawns = Number(text);
  return Number.isFinite(pawns) ? evalBucket(Math.round(pawns * 100), null) : null;
}

/** "White is better", "Black is better" or "About equal", from the side to move's cp and mate. */
export function whiteVerdict(cp: number | null, mate: number | null, sideToMove: 'w' | 'b'): string {
  const sign = sideToMove === 'w' ? 1 : -1;
  const bucket = evalBucket(cp === null ? null : sign * cp, mate === null ? null : sign * mate);
  if (bucket === 'clearly better' || bucket === 'better') return 'White is better';
  if (bucket === 'worse' || bucket === 'clearly worse') return 'Black is better';
  return 'About equal';
}
