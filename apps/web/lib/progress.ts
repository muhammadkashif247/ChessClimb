// Percent and count helpers for bars and checklists. Inputs are clamped so a bar never overflows.

// Percent (0-100) of value out of max. A non-finite or non-positive max gives 0.
export function clampPct(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

// Count shown as "done of target": never negative, never above the target.
export function clampCount(done: number, target: number): number {
  return Math.min(Math.max(0, done), Math.max(0, target));
}

// Progress from the rung's start rating up to its target. A rung already reached shows 100.
export function rungPct(rating: number, startRating: number, target: number): number {
  const span = target - startRating;
  if (span <= 0) return rating >= target ? 100 : 0;
  return clampPct(rating - startRating, span);
}
