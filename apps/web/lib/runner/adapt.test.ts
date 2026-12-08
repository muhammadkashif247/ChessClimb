import { describe, expect, it, vi } from 'vitest';
import { adapt, QUIET_MS, startAdapt, watchLongTasks } from './adapt';

describe('adapt', () => {
  it('drops one engine on more than 3 long tasks in 10 s, never below 1', () => {
    const s = startAdapt(3, 0);
    const after3 = adapt(s, 3, [1000, 2000, 3000], 3500);
    expect(after3.active).toBe(3);
    const after4 = adapt(s, 3, [1000, 2000, 3000, 4000], 4500);
    expect(after4.active).toBe(2);

    const one = adapt(startAdapt(1, 0), 3, [1000, 2000, 3000, 4000], 4500);
    expect(one.active).toBe(1);
  });

  it('ignores long tasks that fall outside the 10 s window', () => {
    const r = adapt(startAdapt(3, 0), 3, [1000, 2000, 3000], 20_000);
    expect(r.active).toBe(3);
  });

  it('adds one engine back after 60 s with no long task, never above maxWorkers', () => {
    // The last long task is at 4000, so the quiet period runs from there.
    const dropped = adapt(startAdapt(3, 0), 3, [1000, 2000, 3000, 4000], 4500);
    expect(dropped.active).toBe(2);
    const early = adapt(dropped, 3, [], 4000 + QUIET_MS - 1);
    expect(early.active).toBe(2);
    const later = adapt(dropped, 3, [], 4000 + QUIET_MS);
    expect(later.active).toBe(3);
    const capped = adapt(later, 3, [], 4000 + 3 * QUIET_MS);
    expect(capped.active).toBe(3);
  });

  it('a long task restarts the quiet timer', () => {
    const dropped = adapt(startAdapt(3, 0), 3, [50_000, 50_100, 50_200, 50_300], 50_400);
    expect(dropped.active).toBe(2);
    const busy = adapt(dropped, 3, [100_000], 100_000);
    expect(adapt(busy, 3, [], 100_000 + QUIET_MS - 1).active).toBe(2);
    expect(adapt(busy, 3, [], 100_000 + QUIET_MS).active).toBe(3);
  });
});

describe('watchLongTasks', () => {
  it('does nothing without PerformanceObserver support', () => {
    vi.stubGlobal('PerformanceObserver', undefined);
    const onTasks = vi.fn();
    const stop = watchLongTasks(onTasks);
    expect(typeof stop).toBe('function');
    expect(() => stop()).not.toThrow();
    expect(onTasks).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
