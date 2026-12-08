import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Page from './page';

vi.mock('@/lib/api', () => ({ api: vi.fn(async () => ({ mistakes_due: 0 })) }));
vi.mock('@/lib/load', () => ({ loadOrNull: async (p: Promise<unknown>) => p }));

describe('Train page', () => {
  it('splits the links into your games and extra practice', async () => {
    render(await Page());
    const own = screen.getByRole('region', { name: 'From your games' });
    const extra = screen.getByRole('region', { name: 'Extra practice (not from your games)' });
    expect(within(own).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/puzzles',
      '/scenarios',
      '/endgames',
      '/openings',
      '/drill',
    ]);
    expect(within(extra).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/practice',
      '/puzzles/rush',
      '/vision',
      '/play',
    ]);
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/train/mistakes');
  });
});
