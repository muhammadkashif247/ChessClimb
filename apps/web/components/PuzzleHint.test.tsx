import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { startSolve } from '@/lib/puzzle-solve';
import type { Puzzle } from '@/lib/types';
import { PuzzleHint } from './PuzzleHint';

const mate: Puzzle = {
  id: 'm1',
  source: 'lichess',
  fen: '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1',
  moves: ['a1a8'],
  has_setup: false,
  rating: 1200,
  themes: ['backRankMate'],
  origin: null,
};

describe('PuzzleHint reveals', () => {
  it('gives the idea, then the square without naming the piece, then the move', () => {
    const onHinted = vi.fn();
    const onSquare = vi.fn();
    render(<PuzzleHint puzzle={mate} solve={startSolve(mate)} onHinted={onHinted} onSquare={onSquare} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(onHinted).toHaveBeenCalledTimes(1);
    expect(screen.getByText('There is a checkmate.')).toBeInTheDocument();
    expect(onSquare).not.toHaveBeenCalledWith('a1');

    fireEvent.click(screen.getByRole('button', { name: 'Show me where' }));
    expect(onSquare).toHaveBeenLastCalledWith('a1');
    expect(screen.getByText('The highlighted square holds the piece to move.')).toBeInTheDocument();
    expect(screen.queryByText(/rook/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show the move' }));
    expect(screen.getByText('The move is Ra8#.')).toBeInTheDocument();
  });

  it('clears the square when it unmounts', () => {
    const onSquare = vi.fn();
    const { unmount } = render(<PuzzleHint puzzle={mate} solve={startSolve(mate)} onHinted={() => undefined} onSquare={onSquare} />);
    unmount();
    expect(onSquare).toHaveBeenLastCalledWith(null);
  });

  it('disables the reveal buttons while disabled', () => {
    render(<PuzzleHint puzzle={mate} solve={startSolve(mate)} onHinted={() => undefined} onSquare={() => undefined} disabled />);
    expect(screen.getByRole('button', { name: 'Hint' })).toBeDisabled();
  });
});
