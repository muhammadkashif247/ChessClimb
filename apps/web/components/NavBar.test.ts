import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isActive } from './NavBar';

const tab = (label: string) => {
  const item = NAV_ITEMS.find((i) => i.label === label);
  if (!item) throw new Error(`no tab ${label}`);
  return item;
};

describe('NavBar isActive', () => {
  it.each(['/train', '/practice', '/endgames', '/puzzles/rush', '/vision', '/play', '/play/review', '/analysis'])(
    'highlights Train on %s',
    (path) => {
      expect(isActive(tab('Train'), path)).toBe(true);
      expect(isActive(tab('Puzzles'), path)).toBe(false);
    },
  );

  it('keeps /puzzles on the Puzzles tab', () => {
    expect(isActive(tab('Puzzles'), '/puzzles')).toBe(true);
    expect(isActive(tab('Train'), '/puzzles')).toBe(false);
  });

  it('does not match a sibling route that only shares a prefix', () => {
    expect(isActive(tab('Train'), '/playground')).toBe(false);
  });
});
