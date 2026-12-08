import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { runSync } from '@/lib/runner/sync';
import type { SyncState, User } from '@/lib/types';
import { OnboardingProgress } from './OnboardingProgress';

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));
vi.mock('@/lib/runner/analysis', () => ({ useAnalysisProgress: vi.fn() }));
// The sync module keeps its real store; only the loop is stubbed so these tests do not drive steps.
vi.mock('@/lib/runner/sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/runner/sync')>()),
  runSync: vi.fn(async () => undefined),
}));

const api = vi.mocked(clientApi);
const analysis = vi.mocked(useAnalysisProgress);

function user(sync_state: SyncState): User {
  return {
    id: 'u1',
    username: 'kashif',
    avatar_url: null,
    game_rating: null,
    primary_time_class: null,
    puzzle_rating: null,
    last_synced_at: null,
    sync_state,
  };
}

const idle: SyncState = { status: 'idle', months_done: 0, months_total: 0, games_total: 0 };
const busy: SyncState = { status: 'syncing', months_done: 2, months_total: 5, games_total: 40 };
const finished: SyncState = { status: 'done', months_done: 5, months_total: 5, games_total: 40 };

describe('OnboardingProgress', () => {
  beforeEach(() => {
    api.mockReset();
    vi.mocked(runSync).mockClear();
    analysis.mockReturnValue({ deepDone: 0, deepTotal: null, deepRemaining: 0, running: false });
  });

  it('starts the first download when the account is idle', async () => {
    api.mockResolvedValue(user(idle));
    render(<OnboardingProgress />);
    await waitFor(() => expect(runSync).toHaveBeenCalledWith({ start: true }));
    expect(api).toHaveBeenCalledWith('/me');
  });

  it('shows the download month and game count, and keeps Continue disabled', async () => {
    api.mockResolvedValue(user(busy));
    render(<OnboardingProgress />);
    expect(await screen.findByText('Downloading: month 2 of 5, 40 games')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('shows the analysis count from the runner and enables Continue once the download is done', async () => {
    api.mockResolvedValue(user(finished));
    analysis.mockReturnValue({ deepDone: 37, deepTotal: 100, deepRemaining: 63, running: true });
    render(<OnboardingProgress />);
    expect(await screen.findByText('Downloaded 40 games')).toBeInTheDocument();
    expect(screen.getByText('Analysed 37/100')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/today');
  });

  it('enables Continue when there is nothing to analyse', async () => {
    api.mockResolvedValue(user(busy));
    analysis.mockReturnValue({ deepDone: 0, deepTotal: 0, deepRemaining: 0, running: false });
    render(<OnboardingProgress />);
    expect(await screen.findByRole('link', { name: 'Continue' })).toBeInTheDocument();
  });
});
