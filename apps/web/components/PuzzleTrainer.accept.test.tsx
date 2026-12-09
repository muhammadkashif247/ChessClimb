import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientApi } from '@/lib/client-api';
import { isAlsoGoodMove } from '@/lib/puzzle-accept';
import type { Puzzle } from '@/lib/types';
import { JUDGE_TIMEOUT_MS } from './alsoGoodJudge';
import { PuzzleTrainer } from './PuzzleTrainer';

// A fake board with one button that plays a1b1, a legal move that is not the stored a1a2.
vi.mock('./Board', () => ({
  Board: ({ onMove }: { onMove: (uci: string) => boolean }) => (
    <button type="button" onClick={() => onMove('a1b1')}>
      Play a1b1
    </button>
  ),
}));
vi.mock('./ThemePicker', () => ({ ThemePicker: () => null }));
vi.mock('./PositionChat', () => ({ PositionChat: () => null }));
vi.mock('./PuzzleWhy', () => ({ PuzzleWhy: () => null }));
vi.mock('./useAttemptSync', () => ({ useAttemptSync: () => null }));
vi.mock('@/lib/client-api', () => ({ clientApi: vi.fn() }));
vi.mock('@/lib/puzzle-accept', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/puzzle-accept')>()),
  isAlsoGoodMove: vi.fn(),
}));

const puzzle: Puzzle = {
  id: 'lib-1',
  source: 'lichess',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false,
  rating: 1200,
  themes: [],
  origin: null,
};

describe('PuzzleTrainer also-good moves', () => {
  beforeEach(() => {
    vi.mocked(clientApi).mockReset();
    vi.mocked(isAlsoGoodMove).mockReset();
    vi.mocked(clientApi).mockImplementation(async (path: string) => {
      if (path.startsWith('/puzzles/next')) return { items: [puzzle], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/batch')) return { items: [], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/') && path.endsWith('/attempt')) return { puzzle_rating: 1210, delta: 10 };
      throw new Error(`unexpected ${path}`);
    });
  });

  it('accepts a move the engine judges as good and names the stored answer', async () => {
    vi.mocked(isAlsoGoodMove).mockResolvedValue(true);
    render(<PuzzleTrainer source="library" />);
    await screen.findByText('Play a1b1');
    await act(async () => screen.getByText('Play a1b1').click());
    await waitFor(() => expect(screen.getByText('Solved!')).toBeInTheDocument());
    expect(screen.getByText('Also good — the stored answer was Ka2.')).toBeInTheDocument();
    expect(isAlsoGoodMove).toHaveBeenCalledWith(puzzle.fen, 'a1a2', 'a1b1', expect.any(Function));
  });

  it('says it is checking while the engine judges, then fails the move when it is not good', async () => {
    let finish: (ok: boolean) => void = () => undefined;
    vi.mocked(isAlsoGoodMove).mockReturnValue(new Promise<boolean>((resolve) => (finish = resolve)));
    render(<PuzzleTrainer source="library" />);
    await screen.findByText('Play a1b1');
    await act(async () => screen.getByText('Play a1b1').click());
    expect(screen.getByText('Checking your move…')).toBeInTheDocument();
    await act(async () => finish(false));
    await waitFor(() => expect(screen.getByText('Missed it')).toBeInTheDocument());
    expect(screen.queryByText('Checking your move…')).not.toBeInTheDocument();
  });

  it('keeps the old rule when the engine fails', async () => {
    vi.mocked(isAlsoGoodMove).mockRejectedValue(new Error('engine failed to load'));
    render(<PuzzleTrainer source="library" />);
    await screen.findByText('Play a1b1');
    await act(async () => screen.getByText('Play a1b1').click());
    await waitFor(() => expect(screen.getByText('Missed it')).toBeInTheDocument());
  });
});

describe('PuzzleTrainer engine check limits', () => {
  // Fake timers drive the 8 s judge timeout. Flush the puzzle load between steps.
  async function flush() {
    for (let i = 0; i < 5; i++) await act(() => vi.advanceTimersByTimeAsync(0));
  }

  beforeEach(() => {
    vi.mocked(clientApi).mockReset();
    vi.mocked(isAlsoGoodMove).mockReset();
    vi.mocked(clientApi).mockImplementation(async (path: string) => {
      if (path.startsWith('/puzzles/next')) return { items: [puzzle], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/batch')) return { items: [], puzzle_rating: 1200 };
      if (path.startsWith('/puzzles/') && path.endsWith('/attempt')) return { puzzle_rating: 1210, delta: 10 };
      throw new Error(`unexpected ${path}`);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the old rule when the engine has not answered after 8 seconds', async () => {
    vi.useFakeTimers();
    vi.mocked(isAlsoGoodMove).mockReturnValue(new Promise<boolean>(() => undefined));
    render(<PuzzleTrainer source="library" />);
    await flush();
    fireEvent.click(screen.getByText('Play a1b1'));
    expect(screen.getByText('Checking your move…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(JUDGE_TIMEOUT_MS - 1));
    expect(screen.getByText('Checking your move…')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.queryByText('Checking your move…')).not.toBeInTheDocument();
    expect(screen.getByText('Missed it')).toBeInTheDocument();
  });

  it('disables the hint while the engine checks a move', async () => {
    vi.mocked(isAlsoGoodMove).mockReturnValue(new Promise<boolean>(() => undefined));
    render(<PuzzleTrainer source="library" />);
    await screen.findByText('Play a1b1');
    await act(async () => screen.getByText('Play a1b1').click());
    expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled();
  });

  it('records a hinted solve as a miss even when the engine accepts the move', async () => {
    vi.mocked(isAlsoGoodMove).mockResolvedValue(true);
    render(<PuzzleTrainer source="library" />);
    await screen.findByText('Play a1b1');
    await act(async () => screen.getByRole('button', { name: 'Hint' }).click());
    await act(async () => screen.getByText('Play a1b1').click());
    await waitFor(() => expect(screen.getByText('Also good — the stored answer was Ka2.')).toBeInTheDocument());
    expect(clientApi).toHaveBeenCalledWith(
      '/puzzles/lib-1/attempt',
      expect.objectContaining({ body: { solved: false, ms: expect.any(Number) } }),
    );
  });
});
