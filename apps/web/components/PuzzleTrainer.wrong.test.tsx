import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyUci } from '@/lib/chess';
import { clientApi } from '@/lib/client-api';
import type { Puzzle } from '@/lib/types';
import { PuzzleTrainer } from './PuzzleTrainer';

// Capture the board's move handler and the status props, so the test can play a wrong move.
const captured = vi.hoisted(() => ({
  onMove: null as null | ((uci: string) => boolean),
  statusProps: null as null | Record<string, unknown>,
}));

vi.mock('./Board', () => ({
  Board: (props: { onMove: (uci: string) => boolean }) => {
    captured.onMove = props.onMove;
    return <div data-testid="board" />;
  },
}));
vi.mock('./PuzzleStatus', () => ({
  PuzzleStatus: (props: Record<string, unknown>) => {
    captured.statusProps = props;
    return null;
  },
}));
vi.mock('./ThemePicker', () => ({ ThemePicker: () => null }));
vi.mock('./PositionChat', () => ({ PositionChat: () => null }));
vi.mock('./PuzzleHint', () => ({ PuzzleHint: () => null }));
vi.mock('./PuzzleWhy', () => ({ PuzzleWhy: () => null }));
vi.mock('./useAttemptSync', () => ({ useAttemptSync: () => null }));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));

// White king a1 moves to b1; the solution is a1a2.
const puzzle: Puzzle = {
  id: 'lib-1',
  source: 'lichess',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false,
  origin: null,
  rating: 1200,
  themes: [],
};

describe('PuzzleTrainer after a wrong move', () => {
  beforeEach(() => {
    captured.onMove = null;
    captured.statusProps = null;
    vi.mocked(clientApi).mockReset();
    vi.mocked(clientApi).mockImplementation(async (path: string) => {
      if (path.startsWith('/puzzles/next')) return { items: [puzzle], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/batch')) return { items: [], puzzle_rating: 1200 };
      throw new Error(`unexpected ${path}`);
    });
  });

  it('gives the status the position after the wrong move, and none before one', async () => {
    render(<PuzzleTrainer source="library" />);
    await waitFor(() => expect(screen.getByTestId('board')).toBeInTheDocument());
    expect(captured.statusProps?.afterWrongFen).toBeNull();

    act(() => {
      captured.onMove?.('a1b1');
    });
    await waitFor(() => expect(captured.statusProps?.afterWrongFen).toBe(applyUci(puzzle.fen, 'a1b1')));
  });
});
