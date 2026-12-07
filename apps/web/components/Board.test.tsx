import { act, render } from '@testing-library/react';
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
});
