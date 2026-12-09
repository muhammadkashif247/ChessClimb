import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Eval } from '@/lib/types/analysis';
import { KEEP, dropReview, readReview, writeReview } from './review-cache';
import type { LiveGame } from './types';

const ev = { best_uci: 'e2e4', cp: 10, mate: null, pv_uci: [] } as Eval;

function review(id: string) {
  const game = {
    id,
    url: '',
    color: 'white',
    result: 'win',
    end_time: '2026-01-01T00:00:00Z',
    white: { username: 'me', rating: null },
    black: { username: 'them', rating: null },
    moves_uci: ['e2e4'],
    clocks: [],
  } as LiveGame;
  return { game, evals: [ev, ev] };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('review cache', () => {
  it('stores a review in localStorage and reads it back', () => {
    writeReview('g1', review('g1'));
    expect(window.localStorage.getItem('cc:review:g1')).not.toBeNull();
    expect(readReview('g1')?.game.id).toBe('g1');
  });

  it('keeps the last 30 games and evicts the oldest', () => {
    for (let i = 0; i < KEEP + 2; i++) writeReview(`g${i}`, review(`g${i}`));
    expect(readReview('g0')).toBeNull();
    expect(readReview('g1')).toBeNull();
    expect(readReview('g2')?.game.id).toBe('g2');
    expect(readReview(`g${KEEP + 1}`)?.game.id).toBe(`g${KEEP + 1}`);
    const kept = Object.keys(window.localStorage).filter((k) => k.startsWith('cc:review:'));
    expect(kept).toHaveLength(KEEP);
  });

  it('moves a re-written game to the newest slot instead of evicting it', () => {
    for (let i = 0; i < KEEP; i++) writeReview(`g${i}`, review(`g${i}`));
    writeReview('g0', review('g0'));
    writeReview('extra', review('extra'));
    expect(readReview('g0')?.game.id).toBe('g0');
    expect(readReview('g1')).toBeNull();
  });

  it('drops a mis-shaped entry and returns null', () => {
    window.localStorage.setItem('cc:review:bad', JSON.stringify({ game: {}, evals: [] }));
    expect(readReview('bad')).toBeNull();
    expect(window.localStorage.getItem('cc:review:bad')).toBeNull();
  });

  it('removes a dropped review from the index too', () => {
    writeReview('g1', review('g1'));
    dropReview('g1');
    expect(readReview('g1')).toBeNull();
    expect(window.localStorage.getItem('cc:review-index')).toBe('[]');
  });

  it('evicts the oldest review and retries once when storage is full', () => {
    writeReview('old', review('old'));
    writeReview('new', review('new'));
    const real = Storage.prototype.setItem;
    let failures = 1;
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'cc:review:fresh' && failures-- > 0) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, key, value);
    });
    writeReview('fresh', review('fresh'));
    spy.mockRestore();
    expect(readReview('old')).toBeNull();
    expect(readReview('fresh')?.game.id).toBe('fresh');
    expect(readReview('new')?.game.id).toBe('new');
  });

  it('gives up quietly when storage stays full after evicting', () => {
    writeReview('only', review('only'));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(() => writeReview('next', review('next'))).not.toThrow();
    expect(readReview('only')).toBeNull();
    vi.restoreAllMocks();
  });

  it('sweeps cached review keys that are missing from the index when it trims', () => {
    window.localStorage.setItem('cc:review:orphan', JSON.stringify(review('orphan')));
    writeReview('g1', review('g1'));
    expect(window.localStorage.getItem('cc:review:orphan')).toBeNull();
    expect(readReview('g1')?.game.id).toBe('g1');
  });
});
