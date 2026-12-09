import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Puzzle } from './types';
import {
  BATCH_SIZE,
  batchKey,
  QUEUE_KEY,
  flushQueue,
  queueAttempt,
  readBatch,
  readQueue,
  readUserId,
  saveBatch,
  saveUserId,
  takeCached,
  type QueuedAttempt,
} from './offline';

const ME = 'user-me';
const OTHER = 'user-other';

function puzzle(i: number): Puzzle {
  return { id: `p${i}`, source: 'lichess', fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1', moves: ['a1a2'], has_setup: false, origin: null, rating: 1000, themes: [] };
}

function attempt(id: string): QueuedAttempt {
  return { puzzle_id: id, solved: true, ms: 1200, at: '2026-12-07T10:00:00Z' };
}

describe('offline puzzle cache', () => {
  beforeEach(() => localStorage.clear());

  it('keeps at most 50 puzzles and the rating', () => {
    saveBatch('own', { items: Array.from({ length: 60 }, (_, i) => puzzle(i)), puzzle_rating: 1234 });
    const batch = readBatch('own');
    expect(batch?.items).toHaveLength(BATCH_SIZE);
    expect(batch?.puzzle_rating).toBe(1234);
  });

  it('takeCached removes the puzzles it returns so they are not repeated', () => {
    saveBatch('own', { items: [puzzle(1), puzzle(2), puzzle(3)], puzzle_rating: 1000 });
    expect(takeCached('own', 2).map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(takeCached('own', 5).map((p) => p.id)).toEqual(['p3']);
    expect(takeCached('own', 5)).toEqual([]);
  });

  it('keeps own and library caches apart', () => {
    saveBatch('own', { items: [puzzle(1)], puzzle_rating: 1000 });
    saveBatch('library', { items: [puzzle(2)], puzzle_rating: 1500 });
    expect(takeCached('own', 5).map((p) => p.id)).toEqual(['p1']);
    expect(readBatch('library')?.puzzle_rating).toBe(1500);
    expect(readBatch('library')?.items.map((p) => p.id)).toEqual(['p2']);
  });

  it('stores under cc: keys so sign-out clears them', () => {
    saveBatch('own', { items: [puzzle(1)], puzzle_rating: 1000 });
    queueAttempt(ME, attempt('p1'));
    expect(batchKey('own').startsWith('cc:')).toBe(true);
    expect(QUEUE_KEY.startsWith('cc:')).toBe(true);
    expect(localStorage.getItem(batchKey('own'))).not.toBeNull();
  });

  it('ignores corrupt storage instead of throwing', () => {
    localStorage.setItem(batchKey('own'), '{not json');
    localStorage.setItem(QUEUE_KEY, '"oops"');
    expect(readBatch('own')).toBeNull();
    expect(takeCached('own', 1)).toEqual([]);
    expect(readQueue(ME)).toEqual([]);
  });

  it('remembers the last confirmed user id for offline use', () => {
    expect(readUserId()).toBeNull();
    saveUserId(ME);
    expect(readUserId()).toBe(ME);
  });
});

describe('offline attempt queue', () => {
  beforeEach(() => localStorage.clear());

  it('queues attempts in order for the user', () => {
    queueAttempt(ME, attempt('a'));
    queueAttempt(ME, attempt('b'));
    expect(readQueue(ME).map((i) => i.puzzle_id)).toEqual(['a', 'b']);
  });

  it('sends the whole queue and empties it on success', async () => {
    queueAttempt(ME, attempt('a'));
    queueAttempt(ME, attempt('b'));
    let sent: QueuedAttempt[] = [];
    const result = await flushQueue(ME, async (items) => {
      sent = items;
      return { puzzle_rating: 1500 };
    });
    expect(sent.map((i) => i.puzzle_id)).toEqual(['a', 'b']);
    expect(result).toEqual({ puzzle_rating: 1500 });
    expect(readQueue(ME)).toEqual([]);
  });

  it('keeps the queue when the send fails', async () => {
    queueAttempt(ME, attempt('a'));
    const result = await flushQueue(ME, async () => {
      throw new Error('offline');
    });
    expect(result).toBeNull();
    expect(readQueue(ME)).toHaveLength(1);
  });

  it('does nothing when the queue is empty', async () => {
    let called = false;
    const result = await flushQueue(ME, async () => {
      called = true;
      return 1;
    });
    expect(called).toBe(false);
    expect(result).toBeNull();
  });

  it('never sends the same queue twice when flushes overlap (mount and online)', async () => {
    queueAttempt(ME, attempt('a'));
    let calls = 0;
    let release!: () => void;
    const send = () => {
      calls += 1;
      return new Promise<number>((resolve) => {
        release = () => resolve(1);
      });
    };
    const first = flushQueue(ME, send);
    const second = flushQueue(ME, send);
    expect(await second).toBeNull();
    release();
    expect(await first).toBe(1);
    expect(calls).toBe(1);
    expect(readQueue(ME)).toEqual([]);
  });

  it('keeps attempts queued during a flush and retries after a failed send', async () => {
    queueAttempt(ME, attempt('a'));
    const pending = flushQueue(ME, async () => {
      queueAttempt(ME, attempt('b'));
      return 1;
    });
    await pending;
    expect(readQueue(ME).map((i) => i.puzzle_id)).toEqual(['b']);

    const failed = await flushQueue(ME, async () => {
      throw new Error('offline');
    });
    expect(failed).toBeNull();
    let sent: QueuedAttempt[] = [];
    await flushQueue(ME, async (items) => {
      sent = items;
      return 2;
    });
    expect(sent.map((i) => i.puzzle_id)).toEqual(['b']);
  });

  it('drops a queue that belongs to a different user and never sends it', async () => {
    queueAttempt(OTHER, attempt('theirs'));
    let called = false;
    const result = await flushQueue(ME, async () => {
      called = true;
      return 1;
    });
    expect(called).toBe(false);
    expect(result).toBeNull();
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull();
    expect(readQueue(OTHER)).toEqual([]);
  });
});

describe('legacy mixed puzzle batch', () => {
  beforeEach(() => localStorage.clear());

  it('removes the old mixed batch key when reading a batch', () => {
    localStorage.setItem('cc:puzzles:batch', JSON.stringify({ items: [puzzle(9)], puzzle_rating: 1000 }));
    readBatch('own');
    expect(localStorage.getItem('cc:puzzles:batch')).toBeNull();
  });

  it('removes the old mixed batch key when writing a batch', () => {
    localStorage.setItem('cc:puzzles:batch', JSON.stringify({ items: [puzzle(9)], puzzle_rating: 1000 }));
    saveBatch('library', { items: [puzzle(1)], puzzle_rating: 1000 });
    expect(localStorage.getItem('cc:puzzles:batch')).toBeNull();
  });

  it('does not throw when storage refuses the removal', () => {
    const spy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => readBatch('own')).not.toThrow();
    spy.mockRestore();
  });
});
