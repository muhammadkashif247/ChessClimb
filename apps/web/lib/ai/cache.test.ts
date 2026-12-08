import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_INDEX_KEY, CACHE_MAX, CACHE_PREFIX, cacheGet, cacheKey, cachePut, canonicalJson } from './cache';

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

function index(): string[] {
  return JSON.parse(window.localStorage.getItem(CACHE_INDEX_KEY) ?? '[]') as string[];
}

/** Every index entry is stored, and every stored cache entry is indexed. */
function expectConsistent() {
  for (const k of index()) expect(window.localStorage.getItem(k)).not.toBeNull();
  for (const k of Object.keys(window.localStorage).filter((k) => k.startsWith(CACHE_PREFIX))) {
    expect(index()).toContain(k);
  }
}

/** Makes setItem throw a quota error for cache keys, for the first `times` calls (Infinity = always). */
function quotaFails(times: number) {
  const real = Storage.prototype.setItem;
  let left = times;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
    if (k.startsWith(CACHE_PREFIX) && left-- > 0) throw new DOMException('full', 'QuotaExceededError');
    real.call(this, k, v);
  });
}

describe('cache keys', () => {
  it('are sha256 of kind plus canonical facts, independent of key order', async () => {
    const a = await cacheKey('explain_move', { fen: 'f', ply: 1, nested: { b: 2, a: 1 } });
    const b = await cacheKey('explain_move', { nested: { a: 1, b: 2 }, ply: 1, fen: 'f' });
    expect(a).toBe(b);
    expect(a).toMatch(/^ccai:cache:[0-9a-f]{64}$/);
    expect(await cacheKey('scenario_debrief', { fen: 'f', ply: 1, nested: { a: 1, b: 2 } })).not.toBe(a);
  });

  it('canonicalJson sorts keys at every depth', () => {
    expect(canonicalJson({ z: [{ b: 1, a: 2 }], a: null })).toBe('{"a":null,"z":[{"a":2,"b":1}]}');
  });
});

describe('cache eviction', () => {
  it('keeps at most 200 entries and drops the oldest first', () => {
    for (let i = 0; i <= CACHE_MAX; i++) cachePut(`${CACHE_PREFIX}k${i}`, { i });
    expect(index()).toHaveLength(CACHE_MAX);
    expect(window.localStorage.getItem(`${CACHE_PREFIX}k0`)).toBeNull();
    expect(cacheGet(`${CACHE_PREFIX}k${CACHE_MAX}`)).toEqual({ i: CACHE_MAX });
    expectConsistent();
  });

  it('moves a re-written entry to the newest slot', () => {
    cachePut(`${CACHE_PREFIX}a`, 1);
    cachePut(`${CACHE_PREFIX}b`, 2);
    cachePut(`${CACHE_PREFIX}a`, 3);
    expect(index()).toEqual([`${CACHE_PREFIX}b`, `${CACHE_PREFIX}a`]);
    expect(cacheGet(`${CACHE_PREFIX}a`)).toBe(3);
  });
});

describe('cache index consistency', () => {
  it('drops index entries whose stored value is missing when reading', () => {
    window.localStorage.setItem(CACHE_INDEX_KEY, JSON.stringify([`${CACHE_PREFIX}ghost`, `${CACHE_PREFIX}real`]));
    window.localStorage.setItem(`${CACHE_PREFIX}real`, '1');
    cachePut(`${CACHE_PREFIX}new`, 2);
    expect(index()).toEqual([`${CACHE_PREFIX}real`, `${CACHE_PREFIX}new`]);
    expectConsistent();
  });

  it('on a quota error evicts more and retries once, so the value is still cached', () => {
    for (let i = 0; i < 4; i++) cachePut(`${CACHE_PREFIX}k${i}`, i);
    quotaFails(1);
    cachePut(`${CACHE_PREFIX}new`, 'v');
    expect(cacheGet(`${CACHE_PREFIX}new`)).toBe('v');
    expect(window.localStorage.getItem(`${CACHE_PREFIX}k0`)).toBeNull();
    expectConsistent();
  });

  it('skips caching when the retry also fails, and leaves the index consistent', () => {
    for (let i = 0; i < 4; i++) cachePut(`${CACHE_PREFIX}k${i}`, i);
    quotaFails(Infinity);
    expect(() => cachePut(`${CACHE_PREFIX}new`, 'v')).not.toThrow();
    expect(cacheGet(`${CACHE_PREFIX}new`)).toBeNull();
    expect(index()).not.toContain(`${CACHE_PREFIX}new`);
    expectConsistent();
  });
});
