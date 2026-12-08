import { describe, expect, it } from 'vitest';
import type { PlanItem } from './types/training';
import {
  clampCount,
  clampPct,
  isItemDone,
  isWelcomeBack,
  itemHref,
  rungFloor,
  rungFloorPct,
  rungPct,
  trendState,
  visiblePlan,
} from './progress';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-08T12:00:00Z');

describe('clampPct', () => {
  it('keeps the percent between 0 and 100', () => {
    expect(clampPct(150, 100)).toBe(100);
    expect(clampPct(-5, 10)).toBe(0);
    expect(clampPct(5, 10)).toBe(50);
  });

  it('returns 0 for a zero or non-finite max or value', () => {
    expect(clampPct(3, 0)).toBe(0);
    expect(clampPct(Number.NaN, 5)).toBe(0);
  });
});

describe('clampCount', () => {
  it('never exceeds the target or drops below zero', () => {
    expect(clampCount(9, 5)).toBe(5);
    expect(clampCount(-1, 5)).toBe(0);
    expect(clampCount(3, 5)).toBe(3);
  });
});

describe('rungPct', () => {
  it('measures progress from the rung start to the target', () => {
    expect(rungPct(550, 500, 600)).toBe(50);
  });

  it('clamps below the start and above the target', () => {
    expect(rungPct(480, 500, 600)).toBe(0);
    expect(rungPct(650, 500, 600)).toBe(100);
  });

  it('handles a rung with no span', () => {
    expect(rungPct(600, 600, 600)).toBe(100);
    expect(rungPct(550, 600, 600)).toBe(0);
  });
});

describe('rungFloor and rungFloorPct', () => {
  it('floors the rating to its 100-point rung', () => {
    expect(rungFloor(583)).toBe(500);
    expect(rungFloor(600)).toBe(600);
  });

  it('measures from the rung floor, not the start rating', () => {
    expect(rungFloorPct(583, 600)).toBe(83);
    expect(rungFloorPct(600, 700)).toBe(0);
    expect(rungFloorPct(700, 700)).toBe(100);
  });
});

describe('trendState', () => {
  it('judges direction by the better rule', () => {
    expect(trendState(1, 2, 'lower')).toBe('better');
    expect(trendState(3, 2, 'lower')).toBe('worse');
    expect(trendState(30, 20, 'higher')).toBe('better');
    expect(trendState(10, 20, 'higher')).toBe('worse');
  });

  it('calls a change within 5% the same', () => {
    expect(trendState(20.5, 20, 'lower')).toBe('same');
    expect(trendState(19.1, 20, 'higher')).toBe('same');
    expect(trendState(18, 20, 'higher')).toBe('worse');
    expect(trendState(0, 0, 'lower')).toBe('same');
  });
});

describe('isWelcomeBack', () => {
  it('is true when never active or idle for more than 7 days', () => {
    expect(isWelcomeBack(null, NOW)).toBe(true);
    expect(isWelcomeBack(new Date(NOW - 8 * DAY).toISOString(), NOW)).toBe(true);
  });

  it('is false for recent activity', () => {
    expect(isWelcomeBack(new Date(NOW - 2 * DAY).toISOString(), NOW)).toBe(false);
  });
});

const item = (done: number, target: number, extra: Partial<PlanItem> = {}): PlanItem => ({
  kind: 'puzzles',
  title: 'Puzzles',
  done,
  target,
  ...extra,
});

describe('plan helpers', () => {
  it('shows only the first items in welcome-back mode', () => {
    const items = [item(0, 1), item(0, 1), item(0, 1), item(0, 1)];
    expect(visiblePlan(items, true)).toHaveLength(3);
    expect(visiblePlan(items, false)).toHaveLength(4);
  });

  it('treats done as reaching the target', () => {
    expect(isItemDone(item(5, 5))).toBe(true);
    expect(isItemDone(item(4, 5))).toBe(false);
  });

  it('prefers href and falls back to url', () => {
    expect(itemHref(item(0, 1, { href: '/a', url: 'https://x' }))).toBe('/a');
    expect(itemHref(item(0, 1, { url: 'https://x' }))).toBe('https://x');
    expect(itemHref(item(0, 1))).toBeUndefined();
  });
});
