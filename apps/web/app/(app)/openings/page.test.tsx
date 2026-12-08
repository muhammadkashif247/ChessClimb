import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import type { OpeningsMineResponse } from '@/lib/types/openings-mine';
import Page from './page';

vi.mock('@/components/openings/MistakeDrill', () => ({ MistakeDrill: () => <div>drill</div> }));
vi.mock('@/lib/api', () => {
  class ApiError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return { api: vi.fn(), ApiError };
});

const data: OpeningsMineResponse = {
  openings: [{ name: 'Scandinavian Defense', color: 'black', games: 12, win: 4, loss: 7, draw: 1 }],
  mistakes: [
    {
      id: 'g1-14',
      game_id: 'g1',
      ply: 14,
      fen: 'x',
      color: 'black',
      opening: 'Scandinavian Defense',
      played_san: 'Qd8',
      best_san: 'Qa5',
      best_uci: 'd5a5',
      label: 'mistake',
      count: 3,
    },
  ],
};

describe('Openings page', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
  });

  it('shows the openings table, the repeated mistakes and the drill', async () => {
    vi.mocked(api).mockResolvedValue(data);
    render(await Page());

    expect(screen.getByRole('heading', { name: 'Your openings' })).toBeInTheDocument();
    expect(screen.getByText('Built from your last 100 games.')).toBeInTheDocument();
    const table = within(screen.getByRole('region', { name: 'What you play' }));
    expect(table.getByRole('cell', { name: '4 / 7 / 1' })).toBeInTheDocument();
    expect(table.getByRole('cell', { name: 'Black' })).toBeInTheDocument();
    expect(screen.getByText('Scandinavian Defense: you played Qd8 (3× in your games)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practise' })).toHaveAttribute('href', '#drill');
    expect(screen.getByRole('region', { name: 'Drill these positions' })).toBeInTheDocument();
  });

  it('shows the empty states when there are no openings or mistakes', async () => {
    vi.mocked(api).mockResolvedValue({ openings: [], mistakes: [] });
    render(await Page());

    expect(screen.getAllByText('Sync games to see your openings.')).toHaveLength(1);
    expect(screen.getByText('No opening mistakes found in your last 100 games.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Drill these positions' })).not.toBeInTheDocument();
  });

  it('asks for a sync when there is no data yet (404)', async () => {
    const { ApiError } = await import('@/lib/api');
    vi.mocked(api).mockRejectedValue(new ApiError(404, 'not_found', 'nf'));
    render(await Page());

    expect(screen.getByText('Sync games to see your openings.')).toBeInTheDocument();
  });

  it('shows an error card when the load fails', async () => {
    const { ApiError } = await import('@/lib/api');
    vi.mocked(api).mockRejectedValue(new ApiError(500, 'internal', 'boom'));
    render(await Page());

    expect(screen.getByRole('alert')).toHaveTextContent('Your openings could not load. Try again later.');
  });
});
