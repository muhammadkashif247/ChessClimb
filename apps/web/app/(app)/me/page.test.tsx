import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MePage from './page';

vi.mock('@/lib/api', () => ({
  api: vi.fn().mockResolvedValue({
    username: 'someone',
    game_rating: null,
    puzzle_rating: null,
    last_synced_at: null,
    sync_state: { status: 'idle' },
  }),
}));
vi.mock('@/components/DeviceCodeCard', () => ({ DeviceCodeCard: () => null }));
vi.mock('@/components/MeActions', () => ({ MeActions: () => null, DeleteAccount: () => null }));

describe('Me page', () => {
  it('has a Your data section and a footer link to how it works', async () => {
    render(await MePage());
    expect(screen.getByRole('heading', { name: 'Your data' })).toBeInTheDocument();
    expect(screen.getByText(/analysis of your newest 100 games/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '/how-it-works');
  });
});
