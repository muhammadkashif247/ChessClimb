import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import type { Puzzle } from '@/lib/types';
import { MistakesSession } from './MistakesSession';

// The board is replaced by two buttons that play the solution move or a wrong move.
vi.mock('@/components/Board', () => ({
  Board: ({ onMove }: { onMove: (uci: string) => boolean }) => (
    <div>
      <button type="button" onClick={() => onMove('a1a2')}>
        Play right move
      </button>
      <button type="button" onClick={() => onMove('a1b1')}>
        Play wrong move
      </button>
    </div>
  ),
}));

vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

const puzzle = (id: string): Puzzle => ({
  id,
  source: 'own',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false, origin: null,
  rating: 1200,
  themes: ['fork'],
});

describe('MistakesSession', () => {
  beforeEach(() => {
    vi.mocked(clientApi).mockReset();
    vi.mocked(clientApi).mockImplementation(async (path: string, opts?: { body?: unknown }) => {
      if (path.startsWith('/puzzles/next')) return { items: [puzzle('a'), puzzle('b')], puzzle_rating: 1200 };
      if (path === '/me') return { id: 'u1' };
      if (path.startsWith('/puzzles/batch')) return { items: [], puzzle_rating: 1200 };
      if (path.endsWith('/attempt')) {
        const solved = (opts?.body as { solved?: boolean } | undefined)?.solved ?? false;
        return { puzzle_rating: 1210, delta: solved ? 10 : -8 };
      }
      if (path === '/puzzles/attempts/bulk') return { puzzle_rating: 1210 };
      throw new Error(`unexpected ${path}`);
    });
  });

  it('runs two own puzzles through the feedback, then shows the end screen with XP', async () => {
    render(<MistakesSession />);

    await screen.findByRole('button', { name: 'Play right move' });
    expect(clientApi).toHaveBeenCalledWith('/puzzles/next?n=5&source=own');
    expect(screen.getByText('0 / 5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play right move' }));
    expect(await screen.findByText('Solved!')).toBeInTheDocument();
    expect(screen.getByText('Habit check')).toBeInTheDocument();
    expect(screen.getByText('Which of their pieces can attack two of yours?')).toBeInTheDocument();
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next puzzle' }));
    await screen.findByRole('button', { name: 'Play wrong move' });
    fireEvent.click(screen.getByRole('button', { name: 'Play wrong move' }));
    expect(await screen.findByText('Missed it')).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'See results' }));
    expect(await screen.findByText('Session complete')).toBeInTheDocument();
    expect(screen.getByText('You solved 1 of 2.')).toBeInTheDocument();
    expect(screen.getByText('+13 XP earned')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/today');
  });

  it('shows the empty state when there are no own mistakes', async () => {
    vi.mocked(clientApi).mockImplementation(async () => ({ items: [], puzzle_rating: 1200 }));
    render(<MistakesSession />);
    await waitFor(() =>
      expect(screen.getByText('No mistakes to fix yet — analyse more games.')).toBeInTheDocument(),
    );
  });
});
