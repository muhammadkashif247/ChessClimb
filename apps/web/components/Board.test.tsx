import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { PieceDropHandlerArgs } from 'react-chessboard';
import { Board } from './Board';

// Capture the options react-chessboard receives so the test can drive its handlers directly.
const captured = vi.hoisted(() => ({ options: null as null | Record<string, (...a: never[]) => unknown> }));

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: Record<string, (...a: never[]) => unknown> }) => {
    captured.options = options;
    return null;
  },
}));

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function drop(sourceSquare: string, targetSquare: string | null): boolean {
  const args = {
    piece: { isSparePiece: false, position: sourceSquare, pieceType: 'wP' },
    sourceSquare,
    targetSquare,
  } as PieceDropHandlerArgs;
  return (captured.options!.onPieceDrop as (a: PieceDropHandlerArgs) => boolean)(args);
}

describe('Board', () => {
  beforeEach(() => {
    captured.options = null;
  });

  it('rejects an illegal drop without calling onMove', () => {
    const onMove = vi.fn(() => true);
    render(<Board fen={START} onMove={onMove} />);
    expect(drop('e2', 'e5')).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('passes a legal drop to onMove and returns its answer', () => {
    const onMove = vi.fn(() => true);
    render(<Board fen={START} onMove={onMove} />);
    expect(drop('e2', 'e4')).toBe(true);
    expect(onMove).toHaveBeenCalledWith('e2e4');
  });

  it('rejects a drop off the board', () => {
    const onMove = vi.fn(() => true);
    render(<Board fen={START} onMove={onMove} />);
    expect(drop('e2', null)).toBe(false);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('tap-to-move: selects a piece, then plays the tapped target', () => {
    const onMove = vi.fn(() => true);
    render(<Board fen={START} onMove={onMove} />);
    // Re-read the handler after each tap: react-chessboard always gets the latest render's options.
    const tap = (square: string) =>
      act(() => (captured.options!.onSquareClick as (a: { square: string; piece: null }) => void)({ square, piece: null }));
    tap('g1');
    tap('f3');
    expect(onMove).toHaveBeenCalledWith('g1f3');
  });

  it('sends every square click to onSquareClick instead of tap-to-move', () => {
    const onMove = vi.fn(() => true);
    const onSquareClick = vi.fn();
    render(<Board fen={START} onMove={onMove} onSquareClick={onSquareClick} />);
    act(() => (captured.options!.onSquareClick as (a: { square: string; piece: null }) => void)({ square: 'e4', piece: null }));
    expect(onSquareClick).toHaveBeenCalledWith('e4');
    expect(onMove).not.toHaveBeenCalled();
  });

  it('renders a position chess.js rejects (no kings) with no moves', () => {
    const onSquareClick = vi.fn();
    render(<Board fen="8/8/8/8/8/8/8/8 w - - 0 1" onMove={vi.fn(() => true)} onSquareClick={onSquareClick} />);
    act(() => (captured.options!.onSquareClick as (a: { square: string; piece: null }) => void)({ square: 'd4', piece: null }));
    expect(onSquareClick).toHaveBeenCalledWith('d4');
  });

  it('shows coordinates by default and hides them when showCoordinates is false', () => {
    render(<Board fen={START} onMove={vi.fn(() => true)} />);
    expect(captured.options!.showNotation).toBe(true);
    render(<Board fen={START} onMove={vi.fn(() => true)} showCoordinates={false} />);
    expect(captured.options!.showNotation).toBe(false);
  });

  describe('promotion', () => {
    const PROMO = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1';

    it('does not move at once: it asks for a piece and passes the full UCI on pick', () => {
      const onMove = vi.fn(() => true);
      render(<Board fen={PROMO} onMove={onMove} />);
      let accepted = true;
      act(() => {
        accepted = drop('e7', 'e8');
      });
      expect(accepted).toBe(false);
      expect(onMove).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Promote to Knight' }));
      expect(onMove).toHaveBeenCalledWith('e7e8n');
    });

    it('cancelling the picker sends nothing', () => {
      const onMove = vi.fn(() => true);
      render(<Board fen={PROMO} onMove={onMove} />);
      act(() => {
        drop('e7', 'e8');
      });
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onMove).not.toHaveBeenCalled();
      expect(screen.queryByRole('group')).toBeNull();
    });
  });

  it('shows a You play Black note for a black orientation only', () => {
    const { unmount } = render(<Board fen={START} orientation="black" onMove={vi.fn()} />);
    expect(screen.getByText('You play Black')).toBeInTheDocument();
    unmount();
    render(<Board fen={START} orientation="white" onMove={vi.fn()} />);
    expect(screen.queryByText('You play Black')).not.toBeInTheDocument();
  });

  it('lets the caller hide the note', () => {
    render(<Board fen={START} orientation="black" sideNote={false} onMove={vi.fn()} />);
    expect(screen.queryByText('You play Black')).not.toBeInTheDocument();
  });

  it('draws small coordinates in the square corners, so they do not sit beside a piece', () => {
    render(<Board fen={START} onMove={vi.fn()} />);
    expect(captured.options!.alphaNotationStyle).toMatchObject({ position: 'absolute', fontSize: '0.6875rem', right: 3 });
    expect(captured.options!.numericNotationStyle).toMatchObject({ position: 'absolute', fontSize: '0.6875rem', left: 3 });
    expect(captured.options!.lightSquareNotationStyle).toMatchObject({ color: 'var(--color-board-notation-light)' });
  });
});
