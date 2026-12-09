import { describe, expect, it } from 'vitest';
import { createRate, estimateEta, gameLabel, POSITIONS_PER_GAME, RATE_WINDOW_MS } from './progress-math';

describe('gameLabel', () => {
  const now = new Date('2026-12-09T12:00:00Z');

  it('formats the opponent and the UTC day and month', () => {
    expect(gameLabel('hikaru', '2026-12-03T12:00:00Z', now)).toBe('vs hikaru, 3 Dec');
    expect(gameLabel('hikaru', '2026-01-09T23:59:00Z', now)).toBe('vs hikaru, 9 Jan');
  });

  it('shows the year when the game is not from the current year', () => {
    expect(gameLabel('hikaru', '2025-12-18T12:00:00Z', now)).toBe('vs hikaru, 18 Dec 2025');
  });
});

describe('createRate', () => {
  it('is null with no samples in the window', () => {
    const rate = createRate();
    expect(rate.perSecond(0)).toBeNull();
    rate.add(0, 5);
    expect(rate.perSecond(RATE_WINDOW_MS + 1)).toBeNull();
  });

  it('averages the positions over the window', () => {
    const rate = createRate(30_000);
    rate.add(0, 10);
    rate.add(10_000, 20);
    rate.add(20_000, 30);
    // 60 positions over the 20 s since the first sample.
    expect(rate.perSecond(20_000)).toBeCloseTo(3);
  });

  it('drops samples older than the window', () => {
    const rate = createRate(30_000);
    rate.add(0, 1000);
    rate.add(40_000, 30);
    expect(rate.perSecond(40_000)).toBe(30);
  });
});

describe('estimateEta', () => {
  it('is about 80 positions per queued game, less the progress on games in progress', () => {
    // 10 games left: 800 positions, minus 50 done on two games in progress = 750, at 10 per second.
    expect(estimateEta(10, [20, 30], 10)).toBe(75);
    expect(POSITIONS_PER_GAME).toBe(80);
  });

  it('is null without a speed, and never negative', () => {
    expect(estimateEta(10, [], null)).toBeNull();
    expect(estimateEta(10, [], 0)).toBeNull();
    expect(estimateEta(0, [5], 10)).toBe(0);
  });
});
