// Finished reviews kept in this tab's sessionStorage, one key per game, so a reload shows the review at once.
// Nothing is sent to or kept by the server. clearLocalData (lib/local-data.ts) clears this on sign-out.
import type { Eval } from '@/lib/types/analysis';
import type { LiveGame } from './types';

const PREFIX = 'cc:review:';

export type CachedReview = { game: LiveGame; evals: Eval[] };

// A finished review has one eval per position: the start and after each move.
function isCachedReview(value: unknown): value is CachedReview {
  if (typeof value !== 'object' || value === null) return false;
  const { game, evals } = value as Partial<CachedReview>;
  return (
    typeof game === 'object' &&
    game !== null &&
    Array.isArray(game.moves_uci) &&
    Array.isArray(evals) &&
    evals.length === game.moves_uci.length + 1
  );
}

// The cached review, or null. An unreadable or mis-shaped entry is removed, so the caller fetches afresh.
export function readReview(gameId: string): CachedReview | null {
  try {
    const raw = window.sessionStorage.getItem(PREFIX + gameId);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (isCachedReview(value)) return value;
  } catch {
    // Unparseable JSON or blocked storage: dropped below.
  }
  dropReview(gameId);
  return null;
}

export function dropReview(gameId: string): void {
  try {
    window.sessionStorage.removeItem(PREFIX + gameId);
  } catch {
    // Storage blocked: nothing to remove.
  }
}

export function writeReview(gameId: string, value: CachedReview): void {
  try {
    window.sessionStorage.setItem(PREFIX + gameId, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the review simply runs again on the next visit.
  }
}
