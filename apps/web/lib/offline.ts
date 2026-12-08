import type { Puzzle, PuzzleBatchResponse, PuzzleBulkRequest } from './types';

// Client-only (spec 04, offline puzzles). Keys start with `cc:` so sign-out (lib/local-data) clears them.
export const QUEUE_KEY = 'cc:puzzles:queue';
export const USER_KEY = 'cc:user:id';
export const BATCH_SIZE = 50;

// Own and library puzzles are cached apart, so offline "Your puzzles" never shows a library puzzle.
export type PuzzleSource = 'own' | 'library';
export const batchKey = (source: PuzzleSource): string => `cc:puzzles:batch:${source}`;

export type QueuedAttempt = PuzzleBulkRequest['items'][number];

// The queue belongs to one user. A queue stored for anyone else is dropped, never sent.
type StoredQueue = { user_id: string; items: QueuedAttempt[] };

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

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was written, so nothing to remove.
  }
}

// Before the own/library split, one mixed batch lived under this key. Removing it is a no-op once gone.
const LEGACY_BATCH_KEY = 'cc:puzzles:batch';

// Keeps the next puzzles from /api/puzzles/batch for one source, capped at BATCH_SIZE.
export function saveBatch(source: PuzzleSource, batch: PuzzleBatchResponse): void {
  remove(LEGACY_BATCH_KEY);
  write(batchKey(source), { items: batch.items.slice(0, BATCH_SIZE), puzzle_rating: batch.puzzle_rating });
}

export function readBatch(source: PuzzleSource): PuzzleBatchResponse | null {
  remove(LEGACY_BATCH_KEY);
  const batch = read<PuzzleBatchResponse | null>(batchKey(source), null);
  return batch && Array.isArray(batch.items) ? batch : null;
}

// Takes up to n cached puzzles off the front, so an offline session never repeats one.
export function takeCached(source: PuzzleSource, n: number): Puzzle[] {
  const batch = readBatch(source);
  if (!batch) return [];
  write(batchKey(source), { ...batch, items: batch.items.slice(n) });
  return batch.items.slice(0, n);
}

// Last user id the server confirmed on this device, used when offline.
export function saveUserId(userId: string): void {
  write(USER_KEY, userId);
}

export function readUserId(): string | null {
  const id = read<unknown>(USER_KEY, null);
  return typeof id === 'string' ? id : null;
}

// The queued attempts for this user. A queue that belongs to another user (or has no owner) is removed.
export function readQueue(userId: string): QueuedAttempt[] {
  const stored = read<StoredQueue | null>(QUEUE_KEY, null);
  if (stored === null) return [];
  if (typeof stored !== 'object' || stored.user_id !== userId || !Array.isArray(stored.items)) {
    remove(QUEUE_KEY);
    return [];
  }
  return stored.items;
}

function writeQueue(userId: string, items: QueuedAttempt[]): void {
  if (items.length === 0) remove(QUEUE_KEY);
  else write(QUEUE_KEY, { user_id: userId, items } satisfies StoredQueue);
}

export function queueAttempt(userId: string, item: QueuedAttempt): void {
  writeQueue(userId, [...readQueue(userId), item]);
}

// Only one flush at a time. Mount and the `online` event can both ask, and the same attempts must not go twice.
let flushing = false;

// Sends every queued attempt for this user in one call. Items leave the queue only after the send succeeds.
// Returns the send result, or null when nothing was sent (empty queue, a flush already running, or a failed send).
export async function flushQueue<T>(
  userId: string,
  send: (items: QueuedAttempt[]) => Promise<T>,
): Promise<T | null> {
  if (flushing) return null;
  const items = readQueue(userId);
  if (items.length === 0) return null;
  flushing = true;
  try {
    const result = await send(items);
    // The server accepted exactly the sent items. Attempts queued while the send was in flight stay.
    writeQueue(userId, readQueue(userId).slice(items.length));
    return result;
  } catch {
    return null;
  } finally {
    flushing = false;
  }
}
