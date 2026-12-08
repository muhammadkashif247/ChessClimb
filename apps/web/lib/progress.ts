// Percent and count helpers for bars and checklists. Inputs are clamped so a bar never overflows.
import type { PlanItem } from './types/training';

const DAY_MS = 24 * 60 * 60 * 1000;
const WELCOME_BACK_DAYS = 7;
export const WELCOME_BACK_ITEMS = 3;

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

// Floor of the 100-point rung a rating sits on: 583 -> 500.
export function rungFloor(rating: number): number {
  return Math.floor(rating / 100) * 100;
}

// Percent from the rung floor up to the target (spec 11). Replaces the start-rating bar on Today.
export function rungFloorPct(rating: number, target: number): number {
  return rungPct(rating, rungFloor(rating), target);
}

export type Trend = 'better' | 'worse' | 'same';

// Direction against the previous window. A change within 5% of the previous value counts as "same".
export function trendState(recent: number, previous: number, better: 'lower' | 'higher'): Trend {
  const diff = recent - previous;
  if (Math.abs(diff) <= 0.05 * Math.abs(previous)) return 'same';
  const improved = better === 'lower' ? diff < 0 : diff > 0;
  return improved ? 'better' : 'worse';
}

// Welcome-back mode: never active, or no training activity in the last 7 days.
export function isWelcomeBack(lastActiveAt: string | null, now: number = Date.now()): boolean {
  if (lastActiveAt === null) return true;
  return now - Date.parse(lastActiveAt) > WELCOME_BACK_DAYS * DAY_MS;
}

// Welcome-back mode shows only the first few plan items.
export function visiblePlan(items: PlanItem[], welcomeBack: boolean): PlanItem[] {
  return welcomeBack ? items.slice(0, WELCOME_BACK_ITEMS) : items;
}

export function isItemDone(item: PlanItem): boolean {
  return item.done >= item.target;
}

// Where a plan item leads. Shared by the plan rows and the Start button.
export function itemHref(item: PlanItem): string | undefined {
  return item.href ?? item.url;
}
