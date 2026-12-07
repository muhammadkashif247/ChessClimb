import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '@/lib/types';
import { startSolve } from '@/lib/puzzle-solve';
import { PuzzleStatus } from './PuzzleStatus';

const puzzle: Puzzle = {
  id: 'p1',
  source: 'lichess',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false,
  rating: 1200,
  themes: [],
};

function renderStatus(rating: number | null, delta: number | null) {
  render(
    <PuzzleStatus
      puzzle={puzzle}
      solve={startSolve(puzzle)}
      result={delta === null ? null : { solved: true, state: 'saved', delta }}
      rating={rating}
      streak={0}
      solution={[]}
      offline={false}
      loading={false}
      onNext={() => undefined}
    />,
  );
}

describe('PuzzleStatus rating display', () => {
  it('rounds the rating and the rating change to whole numbers', () => {
    renderStatus(1523.6, 7.4);
    expect(screen.getByText(/Puzzle rating: 1524/)).toBeInTheDocument();
    expect(screen.getByText('Puzzle rating change: +7')).toBeInTheDocument();
  });

  it('rounds a negative change and keeps the minus sign', () => {
    renderStatus(1500, -12.6);
    expect(screen.getByText('Puzzle rating change: -13')).toBeInTheDocument();
  });

  it('shows a dash when there is no rating yet', () => {
    renderStatus(null, null);
    expect(screen.getByText(/Puzzle rating: —/)).toBeInTheDocument();
  });
});
