import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import type { ScenariosResponse } from '@/lib/types';
import Page from './page';

vi.mock('@/lib/api', () => ({ api: vi.fn() }));

const base = {
  game_id: 'g1',
  opp_username: 'rival',
  end_time: '2026-11-02T10:00:00Z',
  result: 'loss',
  start_cp: 120,
  best_status: 'none' as const,
};

describe('Scenarios page', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
  });

  it('shows one section per game with its opponent, date and result, and a row per move', async () => {
    const data: ScenariosResponse = {
      groups: [
        {
          theme: 'a',
          title: 'A',
          items: [{ ...base, id: 's1', move_number: 18, objective: 'convert', best_status: 'passed' }],
        },
        {
          theme: 'b',
          title: 'B',
          items: [{ ...base, id: 's2', move_number: 9, objective: 'hold' }],
        },
      ],
    };
    vi.mocked(api).mockResolvedValue(data);
    render(await Page());

    const section = screen.getByRole('region', { name: 'vs rival · 2 Nov 2026 · Lost' });
    const rows = within(section).getAllByRole('link');
    expect(rows[0]).toHaveAttribute('href', '/scenarios/run/s2');
    expect(within(rows[0]).getByText('Move 9: Hold the position')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Move 18: Convert your advantage')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Passed')).toBeInTheDocument();
  });

  it('shows the empty state with no scenarios', async () => {
    vi.mocked(api).mockResolvedValue({ groups: [] });
    render(await Page());
    expect(screen.getByText('No scenarios yet. Sync and analyse more games to find them.')).toBeInTheDocument();
  });
});
