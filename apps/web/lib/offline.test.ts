import { beforeEach, describe, expect, it } from 'vitest';
import type { Puzzle } from './types';
import {
  BATCH_KEY,
  BATCH_SIZE,
  QUEUE_KEY,
  flushQueue,
  queueAttempt,
  readQueue,
  saveBatch,
  takeCached,
  readBatch,
  type QueuedAttempt,
} from './offline';

function puzzle(i: number): Puzzle {
  return { id: `p${i}`, source: 'lichess', fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1', moves: ['a1a2'], has_setup: false, rating: 1000, themes: [] };
}

function attempt(id: string): QueuedAttempt {
  return { puzzle_id: id, solved: true, ms: 1200, at: '2026-12-07T10:00:00Z' };
}

describe('offline puzzle cache', () => {
  beforeEach(() => localStorage.clear());

  it('keeps at most 50 puzzles and the rating', () => {
    saveBatch({ items: Array.from({ length: 60 }, (_, i) => puzzle(i)), puzzle_rating: 1234 });
    const batch = readBatch();
    expect(batch?.items).toHaveLength(BATCH_SIZE);
    expect(batch?.puzzle_rating).toBe(1234);
  });

  it('takeCached removes the puzzles it returns so they are not repeated', () => {
    saveBatch({ items: [puzzle(1), puzzle(2), puzzle(3)], puzzle_rating: 1000 });
    expect(takeCached(2).map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(takeCached(5).map((p) => p.id)).toEqual(['p3']);
    expect(takeCached(5)).toEqual([]);
  });

  it('stores under cc: keys so sign-out clears them', () => {
    saveBatch({ items: [puzzle(1)], puzzle_rating: 1000 });
    queueAttempt(attempt('p1'));
    expect(BATCH_KEY.startsWith('cc:')).toBe(true);
    expect(QUEUE_KEY.startsWith('cc:')).toBe(true);
    expect(localStorage.getItem(BATCH_KEY)).not.toBeNull();
  });

  it('ignores corrupt storage instead of throwing', () => {
    localStorage.setItem(BATCH_KEY, '{not json');
    localStorage.setItem(QUEUE_KEY, '"oops"');
    expect(readBatch()).toBeNull();
    expect(takeCached(1)).toEqual([]);
    expect(readQueue()).toEqual([]);
  });
});

describe('offline attempt queue', () => {
  beforeEach(() => localStorage.clear());

  it('queues attempts in order', () => {
    queueAttempt(attempt('a'));
    queueAttempt(attempt('b'));
    expect(readQueue().map((i) => i.puzzle_id)).toEqual(['a', 'b']);
  });

  it('sends the whole queue and empties it on success', async () => {
    queueAttempt(attempt('a'));
    queueAttempt(attempt('b'));
    let sent: QueuedAttempt[] = [];
    const result = await flushQueue(async (items) => {
      sent = items;
      return { puzzle_rating: 1500 };
    });
    expect(sent.map((i) => i.puzzle_id)).toEqual(['a', 'b']);
    expect(result).toEqual({ puzzle_rating: 1500 });
    expect(readQueue()).toEqual([]);
  });

  it('keeps the queue when the send fails', async () => {
    queueAttempt(attempt('a'));
    const result = await flushQueue(async () => {
      throw new Error('offline');
    });
    expect(result).toBeNull();
    expect(readQueue()).toHaveLength(1);
  });

  it('does nothing when the queue is empty', async () => {
    let called = false;
    const result = await flushQueue(async () => {
      called = true;
      return 1;
    });
    expect(called).toBe(false);
    expect(result).toBeNull();
  });
});
