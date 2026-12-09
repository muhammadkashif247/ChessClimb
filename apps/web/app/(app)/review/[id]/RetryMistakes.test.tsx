import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import { RetryMistakes } from './RetryMistakes';
import { analysisWith } from './review-fixture';

const seen = vi.hoisted(() => ({ onMove: null as null | ((uci: string) => boolean) }));

vi.mock('@/components/Board', () => ({
  Board: (props: { onMove: (uci: string) => boolean }) => {
    seen.onMove = props.onMove;
    return null;
  },
}));

// A large plus for the side to move after the attempt: the user's win chance drops, so the attempt is wrong.
vi.mock('@/lib/engine/engine', () => ({
  getEngine: () => ({ evaluate: vi.fn(async () => ({ best_uci: '', cp: 300, mate: null, pv_uci: [] })) }),
}));
vi.mock('@/lib/client-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/client-api')>()),
  clientApi: vi.fn(async () => ({ puzzle_rating: 1200, delta: -4 })),
}));

beforeEach(() => vi.clearAllMocks());

describe('RetryMistakes practice', () => {
  it('posts a failed attempt to the own puzzle when a retry is wrong', async () => {
    render(<RetryMistakes analysis={analysisWith()} onExit={() => undefined} />);
    // The first target is the user's mistake at index 2 (white plays 3.Nf3 in the fixture); a bad move is 'a2a3'.
    seen.onMove?.('a2a3');
    await waitFor(() => expect(screen.getByText('Not quite. Try again')).toBeInTheDocument());
    expect(clientApi).toHaveBeenCalledWith('/puzzles/own-g1-2/attempt', {
      method: 'POST',
      body: { solved: false, ms: expect.any(Number) },
    });
  });

  it('does not post when the retry is correct', async () => {
    const analysis = analysisWith();
    analysis.evals[2] = { ...analysis.evals[2], best_uci: 'd2d4' };
    render(<RetryMistakes analysis={analysis} onExit={() => undefined} />);
    seen.onMove?.('d2d4');
    await waitFor(() => expect(screen.getByText(/Correct/)).toBeInTheDocument());
    expect(clientApi).not.toHaveBeenCalled();
  });

  it('moves on to the next mistake with Next', () => {
    render(<RetryMistakes analysis={analysisWith()} onExit={() => undefined} />);
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
  });
});
