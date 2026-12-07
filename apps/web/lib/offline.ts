import type { Puzzle, PuzzleBatchResponse, PuzzleBulkRequest } from './types';

// Client-only (spec 04, offline puzzles). Keys start with `cc:` so sign-out (MeActions) clears them.
export const BATCH_KEY = 'cc:puzzles:batch';
export const QUEUE_KEY = 'cc:puzzles:queue';
export const BATCH_SIZE = 50;

export type QueuedAttempt = PuzzleBulkRequest['items'][number];

// Storage is best effort: a full or blocked localStorage just means no offline cache.
function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage blocked: the app still works online.
  }
}

// Keeps the next puzzles from /api/puzzles/batch, capped at BATCH_SIZE.
export function saveBatch(batch: PuzzleBatchResponse): void {
  write(BATCH_KEY, { items: batch.items.slice(0, BATCH_SIZE), puzzle_rating: batch.puzzle_rating });
}

export function readBatch(): PuzzleBatchResponse | null {
  const batch = read<PuzzleBatchResponse | null>(BATCH_KEY, null);
  return batch && Array.isArray(batch.items) ? batch : null;
}

// Takes up to n cached puzzles off the front, so an offline session never repeats one.
export function takeCached(n: number): Puzzle[] {
  const batch = readBatch();
  if (!batch) return [];
  write(BATCH_KEY, { ...batch, items: batch.items.slice(n) });
  return batch.items.slice(0, n);
}

export function readQueue(): QueuedAttempt[] {
  const queue = read<QueuedAttempt[]>(QUEUE_KEY, []);
  return Array.isArray(queue) ? queue : [];
}

export function queueAttempt(item: QueuedAttempt): void {
  write(QUEUE_KEY, [...readQueue(), item]);
}

// Sends every queued attempt in one call. Items leave the queue only after the send succeeds.
// Returns the send result, or null when there was nothing to send or the send failed.
export async function flushQueue<T>(send: (items: QueuedAttempt[]) => Promise<T>): Promise<T | null> {
  const items = readQueue();
  if (items.length === 0) return null;
  let result: T;
  try {
    result = await send(items);
  } catch {
    return null;
  }
  // New attempts can only be appended while the send was in flight, so the first n are the ones sent.
  write(QUEUE_KEY, readQueue().slice(items.length));
  return result;
}
