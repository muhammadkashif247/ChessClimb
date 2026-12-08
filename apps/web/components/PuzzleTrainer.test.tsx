import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import type { Puzzle } from '@/lib/types';
import { PuzzleTrainer } from './PuzzleTrainer';

vi.mock('./Board', () => ({ Board: () => <div data-testid="board" /> }));
vi.mock('./ThemePicker', () => ({ ThemePicker: () => null }));
vi.mock('./PositionChat', () => ({ PositionChat: () => null }));
vi.mock('./PuzzleHint', () => ({ PuzzleHint: () => null }));
vi.mock('./PuzzleWhy', () => ({ PuzzleWhy: () => null }));
vi.mock('./useAttemptSync', () => ({ useAttemptSync: () => null }));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

const puzzle: Puzzle = {
  id: 'lib-1',
  source: 'lichess',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false,
  rating: 1200,
  themes: [],
};

describe('PuzzleTrainer source', () => {
  beforeEach(() => {
    vi.mocked(clientApi).mockReset();
    vi.mocked(clientApi).mockImplementation(async (path: string) => {
      if (path.startsWith('/puzzles/next')) return { items: [puzzle], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/batch')) return { items: [], puzzle_rating: 1200 };
      throw new Error(`unexpected ${path}`);
    });
  });

  it('asks the library source for puzzles and its offline batch', async () => {
    render(<PuzzleTrainer source="library" />);
    await waitFor(() => expect(screen.getByTestId('board')).toBeInTheDocument());
    expect(clientApi).toHaveBeenCalledWith('/puzzles/next?n=10&source=library');
    expect(clientApi).toHaveBeenCalledWith('/puzzles/batch?n=50&source=library');
  });

  it('asks the own source for its puzzles', async () => {
    render(<PuzzleTrainer source="own" />);
    await waitFor(() => expect(screen.getByTestId('board')).toBeInTheDocument());
    expect(clientApi).toHaveBeenCalledWith('/puzzles/next?n=10&source=own');
  });
});
