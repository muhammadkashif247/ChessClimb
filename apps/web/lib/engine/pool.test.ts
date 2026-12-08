import { describe, expect, it, vi } from 'vitest';
import type { Engine } from './engine';
import { IDLE_MS, createPool, type Timers } from './pool';

// Fake engines and timers, so the test can see what the pool creates and terminates.
function fixtures() {
  const made: { terminated: boolean }[] = [];
  const makeEngine = () => {
    const rec = { terminated: false };
    made.push(rec);
    return { terminate: () => (rec.terminated = true) } as unknown as Engine;
  };
  let pending: { fn: () => void; ms: number; handle: number } | null = null;
  let next = 1;
  const timers: Timers = {
    set: (fn, ms) => {
      pending = { fn, ms, handle: next++ };
      return pending.handle;
    },
    clear: (handle) => {
      if (pending?.handle === handle) pending = null;
    },
  };
  return { made, makeEngine, timers, fire: () => pending?.fn(), armed: () => pending?.ms ?? null };
}

describe('createPool', () => {
  it('creates engines lazily, one per index, and reuses them', () => {
    const f = fixtures();
    const make = vi.fn(f.makeEngine);
    const pool = createPool(3, make, f.timers);
    expect(make).not.toHaveBeenCalled();
    const first = pool.get(0);
    expect(pool.get(0)).toBe(first);
    pool.get(2);
    expect(make).toHaveBeenCalledTimes(2);
    expect(pool.size).toBe(3);
  });

  it('rejects indexes outside the pool', () => {
    const f = fixtures();
    const pool = createPool(2, f.makeEngine, f.timers);
    expect(() => pool.get(2)).toThrow(RangeError);
    expect(() => pool.get(-1)).toThrow(RangeError);
    expect(() => pool.get(0.5)).toThrow(RangeError);
  });

  it('resize terminates the engines beyond the new size and keeps the rest', () => {
    const f = fixtures();
    const pool = createPool(4, f.makeEngine, f.timers);
    for (let i = 0; i < 4; i++) pool.get(i);
    pool.resize(2);
    expect(pool.size).toBe(2);
    expect(f.made.map((m) => m.terminated)).toEqual([false, false, true, true]);
    expect(() => pool.get(3)).toThrow(RangeError);
    pool.resize(3);
    expect(f.made.length).toBe(4);
    expect(pool.get(2)).toBeDefined();
    expect(f.made.length).toBe(5);
  });

  it('treats a bad size as zero', () => {
    const f = fixtures();
    expect(createPool(Number.NaN, f.makeEngine, f.timers).size).toBe(0);
    expect(createPool(-3, f.makeEngine, f.timers).size).toBe(0);
  });

  it('terminateAll stops every engine, and get starts fresh ones afterwards', () => {
    const f = fixtures();
    const pool = createPool(2, f.makeEngine, f.timers);
    pool.get(0);
    pool.get(1);
    pool.terminateAll();
    expect(f.made.map((m) => m.terminated)).toEqual([true, true]);
    pool.get(0);
    expect(f.made.length).toBe(3);
    expect(f.made[2].terminated).toBe(false);
  });

  it('terminates all engines after IDLE_MS without a get, and each get restarts the wait', () => {
    const f = fixtures();
    const pool = createPool(2, f.makeEngine, f.timers);
    pool.get(0);
    expect(f.armed()).toBe(IDLE_MS);
    pool.get(1);
    f.fire();
    expect(f.made.map((m) => m.terminated)).toEqual([true, true]);
    pool.get(0);
    expect(f.made.length).toBe(3);
  });
});
