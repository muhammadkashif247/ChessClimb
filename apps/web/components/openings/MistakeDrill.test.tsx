import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getEngine } from '@/lib/engine/engine';
import { gradeRetry } from '@/lib/review/retry';
import type { OpeningMistake } from '@/lib/types/openings-mine';
import { MistakeDrill } from './MistakeDrill';

// The board is replaced by two buttons: one plays the best move, one plays a wrong move.
vi.mock('@/components/Board', () => ({
  Board: ({ onMove }: { onMove: (uci: string) => boolean }) => (
    <div>
      <button type="button" onClick={() => onMove('e2e4')}>
        Play best
      </button>
      <button type="button" onClick={() => onMove('a2a3')}>
        Play other
      </button>
    </div>
  ),
}));

vi.mock('@/lib/engine/engine', () => ({ getEngine: vi.fn() }));
vi.mock('@/lib/review/retry', () => ({ gradeRetry: vi.fn() }));

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const mistake = (over: Partial<OpeningMistake> = {}): OpeningMistake => ({
  id: 'g1-0',
  game_id: 'g1',
  ply: 0,
  fen: FEN,
  color: 'white',
  opening: "King's Pawn",
  played_san: 'h3',
  best_san: 'e4',
  best_uci: 'e2e4',
  label: 'mistake',
  count: 3,
  ...over,
});

describe('MistakeDrill', () => {
  let evaluate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    evaluate = vi.fn(async () => ({ best_uci: 'e2e4', cp: 30, mate: null, pv_uci: [] }));
    vi.mocked(getEngine).mockReturnValue({ evaluate } as unknown as ReturnType<typeof getEngine>);
    vi.mocked(gradeRetry).mockReset();
  });

  it('evaluates the position once, grades with its win chance and best move, and reports a found move', async () => {
    vi.mocked(gradeRetry).mockResolvedValue(true);
    render(<MistakeDrill mistakes={[mistake()]} />);

    expect(screen.getByText('Find a better move than h3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play best' }));

    expect(screen.getByText('Checking…')).toBeInTheDocument();
    expect(await screen.findByText('Found it')).toBeInTheDocument();
    expect(evaluate).toHaveBeenCalledWith(FEN, { nodes: 80_000 });
    const [attempt, engine] = vi.mocked(gradeRetry).mock.calls[0];
    expect(attempt).toMatchObject({ fen: FEN, bestUci: 'e2e4', uci: 'e2e4' });
    expect(attempt.move.win_before).toBeCloseTo(50 + 50 * (2 / (1 + Math.exp(-0.00368208 * 30)) - 1));
    expect(engine).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('1 of 1 found')).toBeInTheDocument();
  });

  it('says "Not quite" for a wrong move and shows the answer on request', async () => {
    vi.mocked(gradeRetry).mockResolvedValue(false);
    render(<MistakeDrill mistakes={[mistake()]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Play other' }));
    expect(await screen.findByText('Not quite. Try again')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show the answer' }));
    expect(screen.getByText('e4')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('0 of 1 found')).toBeInTheDocument();
  });

  it('counts only the found positions across the list', async () => {
    vi.mocked(gradeRetry).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    render(<MistakeDrill mistakes={[mistake({ id: 'a' }), mistake({ id: 'b', played_san: 'a3' })]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Play best' }));
    await screen.findByText('Found it');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('Find a better move than a3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play other' }));
    await screen.findByText('Not quite. Try again');
    fireEvent.click(screen.getByRole('button', { name: 'Show the answer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(screen.getByText('1 of 2 found')).toBeInTheDocument());
  });
});
