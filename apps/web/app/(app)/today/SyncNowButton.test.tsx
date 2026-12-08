import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import type { SyncStepResponse } from '@/lib/types';
import { SyncNowButton } from './SyncNowButton';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

const api = vi.mocked(clientApi);
const step = (over: Partial<SyncStepResponse>): SyncStepResponse => ({
  sync_state: { status: 'done', months_done: 3, months_total: 3, games_total: 12 },
  done: true,
  busy: false,
  ...over,
});

describe('SyncNowButton', () => {
  it('starts a round through the step endpoint and reports the result', async () => {
    api.mockResolvedValueOnce(step({}));
    render(<SyncNowButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(api).toHaveBeenCalledWith('/sync/step', { method: 'POST', body: { start: true } });
    expect(await screen.findByText('Synced 12 games.')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });

  it('shows progress and disables the button while the round runs', async () => {
    let finish: (v: SyncStepResponse) => void = () => undefined;
    api.mockReturnValueOnce(new Promise<SyncStepResponse>((resolve) => (finish = resolve)));
    render(<SyncNowButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }));
    // The store keeps the last state, so the message may show an earlier month count.
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Syncing/));
    expect(screen.getByRole('button', { name: 'Syncing…' })).toBeDisabled();
    finish(step({ sync_state: { status: 'syncing', months_done: 1, months_total: 3, games_total: 4 }, done: true }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled());
  });
});
