import { describe, expect, it } from 'vitest';
import type { Eval } from '@/lib/types';
import { createFenCache, fenKey } from './fen-cache';

const ev = (cp: number): Eval => ({ best_uci: 'e2e4', cp, mate: null, pv_uci: [] });

describe('fenKey', () => {
  it('strips the halfmove and fullmove counters', () => {
    expect(fenKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe(
      'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3',
    );
  });

  it('gives the same key for the same position at another move number', () => {
    expect(fenKey('8/8/8/8/8/8/8/K6k w - - 5 40')).toBe(fenKey('8/8/8/8/8/8/8/K6k w - - 0 1'));
  });
});

describe('createFenCache', () => {
  it('hits on the same position with different counters', () => {
    const cache = createFenCache();
    cache.set('8/8/8/8/8/8/8/K6k w - - 0 1', ev(10));
    expect(cache.get('8/8/8/8/8/8/8/K6k w - - 9 30')).toEqual(ev(10));
    expect(cache.get('8/8/8/8/8/8/8/K6k b - - 0 1')).toBeUndefined();
  });

  it('evicts the oldest entry past the cap', () => {
    const cache = createFenCache(2);
    cache.set('8/8/8/8/8/8/8/K6k w - - 0 1', ev(1));
    cache.set('8/8/8/8/8/8/8/K6k b - - 0 1', ev(2));
    cache.set('8/8/8/8/8/8/8/K6k w KQ - 0 1', ev(3));
    expect(cache.size).toBe(2);
    expect(cache.get('8/8/8/8/8/8/8/K6k w - - 0 1')).toBeUndefined();
    expect(cache.get('8/8/8/8/8/8/8/K6k b - - 0 1')).toEqual(ev(2));
  });

  it('clear empties the cache', () => {
    const cache = createFenCache();
    cache.set('8/8/8/8/8/8/8/K6k w - - 0 1', ev(1));
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get('8/8/8/8/8/8/8/K6k w - - 0 1')).toBeUndefined();
  });
});
