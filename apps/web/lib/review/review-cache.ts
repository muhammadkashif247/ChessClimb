// Finished reviews kept in this browser's localStorage, one key per game, so a reload shows the review at once.
// The last KEEP games are kept (oldest evicted). Nothing is sent to or kept by the server.
// clearLocalData (lib/local-data.ts) clears these keys on sign-out.
import type { Eval } from '@/lib/types/analysis';
import type { LiveGame } from './types';

const PREFIX = 'cc:review:';
// Kept apart from PREFIX so a game id can never collide with it.
const INDEX_KEY = 'cc:review-index';
export const KEEP = 30;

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

// Game ids, oldest first. Unreadable storage counts as empty.
function readIndex(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(ids: string[]): void {
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(ids));
  } catch {
    // Storage full or blocked: the index is rebuilt on the next write.
  }
}

// The cached review, or null. An unreadable or mis-shaped entry is removed, so the caller fetches afresh.
export function readReview(gameId: string): CachedReview | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + gameId);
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
    window.localStorage.removeItem(PREFIX + gameId);
  } catch {
    // Storage blocked: nothing to remove.
  }
  writeIndex(readIndex().filter((id) => id !== gameId));
}

// Stores one review. False when storage refuses it (full or blocked).
function trySave(gameId: string, value: CachedReview): boolean {
  try {
    window.localStorage.setItem(PREFIX + gameId, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Removes every cached review whose key is not in the index (left behind when an index write failed).
function evictOrphans(ids: string[]): void {
  try {
    const known = new Set(ids.map((id) => PREFIX + id));
    const orphans: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key !== null && key.startsWith(PREFIX) && !known.has(key)) orphans.push(key);
    }
    for (const key of orphans) window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing to sweep.
  }
}

// Saves a review as the newest entry. On a full store it evicts the oldest other review and retries once.
// Then it evicts the oldest beyond KEEP and any orphaned review keys.
export function writeReview(gameId: string, value: CachedReview): void {
  if (!trySave(gameId, value)) {
    const oldest = readIndex().find((id) => id !== gameId);
    if (oldest === undefined) return;
    dropReview(oldest);
    if (!trySave(gameId, value)) return;
  }
  const ids = readIndex().filter((id) => id !== gameId);
  ids.push(gameId);
  while (ids.length > KEEP) {
    const oldest = ids.shift();
    if (oldest !== undefined) dropReview(oldest);
  }
  writeIndex(ids);
  evictOrphans(ids);
}
