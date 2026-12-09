import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isActive } from './NavBar';

const tab = (label: string) => {
  const item = NAV_ITEMS.find((i) => i.label === label);
  if (!item) throw new Error(`no tab ${label}`);
  return item;
};

const TABS = ['Today', 'Train', 'Games', 'Insights', 'Learn', 'Me'];

// The one tab that lights up for a route, or undefined when none does.
function activeTabFor(path: string): string | undefined {
  return TABS.find((label) => isActive(tab(label), path));
}

describe('NavBar tabs', () => {
  it('has the six tabs in order', () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(TABS);
  });

  it.each([
    '/train',
    '/puzzles',
    '/puzzles/rush',
    '/practice',
    '/scenarios',
    '/scenarios/run/abc',
    '/endgames',
    '/openings',
    '/drill',
    '/vision',
    '/play',
    '/play/review',
  ])('highlights Train on %s', (path) => {
    expect(activeTabFor(path)).toBe('Train');
  });

  it.each(['/games', '/review/abc'])('highlights Games on %s', (path) => {
    expect(activeTabFor(path)).toBe('Games');
  });

  it.each(['/insights', '/ladder'])('highlights Insights on %s', (path) => {
    expect(activeTabFor(path)).toBe('Insights');
  });

  it.each(['/learn', '/lessons', '/coach', '/analysis'])('highlights Learn on %s', (path) => {
    expect(activeTabFor(path)).toBe('Learn');
  });

  it('highlights Today on /today and Me on /me', () => {
    expect(activeTabFor('/today')).toBe('Today');
    expect(activeTabFor('/me')).toBe('Me');
  });

  it('does not match a sibling route that only shares a prefix', () => {
    expect(isActive(tab('Train'), '/playground')).toBe(false);
    expect(activeTabFor('/playground')).toBeUndefined();
  });
});
