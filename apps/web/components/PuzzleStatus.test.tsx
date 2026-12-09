import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Puzzle } from '@/lib/types';
import { startSolve, type Solve } from '@/lib/puzzle-solve';
import { PuzzleStatus } from './PuzzleStatus';

const puzzle: Puzzle = {
  id: 'p1',
  source: 'lichess',
  fen: 'k7/8/8/8/8/8/8/K7 w - - 0 1',
  moves: ['a1a2'],
  has_setup: false,
  rating: 1200,
  themes: [],
  origin: null,
};

function renderStatus(delta: number | null, extra: { solve?: Solve; checking?: boolean; alsoGood?: string | null } = {}) {
  render(
    <PuzzleStatus
      puzzle={puzzle}
      solve={extra.solve ?? startSolve(puzzle)}
      result={delta === null ? null : { solved: true, state: 'saved', delta }}
      streak={0}
      solution={[]}
      offline={false}
      loading={false}
      checking={extra.checking}
      alsoGood={extra.alsoGood}
      onNext={() => undefined}
    />,
  );
}

describe('PuzzleStatus puzzle and score display', () => {
  it('shows the puzzle rating, not the user rating', () => {
    renderStatus(null);
    expect(screen.getByText(/This puzzle: 1200/)).toBeInTheDocument();
    expect(screen.queryByText(/Puzzle rating/)).not.toBeInTheDocument();
  });

  it('rounds the score change to whole numbers', () => {
    renderStatus(7.4);
    expect(screen.getByText('Your puzzle score changed by +7')).toBeInTheDocument();
  });

  it('rounds a negative change and keeps the minus sign', () => {
    renderStatus(-12.6);
    expect(screen.getByText('Your puzzle score changed by -13')).toBeInTheDocument();
  });
});

describe('PuzzleStatus engine check', () => {
  it('says the move is being checked', () => {
    renderStatus(null, { checking: true });
    expect(screen.getByText('Checking your move…')).toBeInTheDocument();
  });

  it('names the stored answer when the move was also good', () => {
    const solved: Solve = { fen: puzzle.fen, next: 1, status: 'solved' };
    renderStatus(null, { solve: solved, alsoGood: 'Ka2' });
    expect(screen.getByText('Also good — the stored answer was Ka2.')).toBeInTheDocument();
    expect(screen.getByText('Solved!')).toBeInTheDocument();
  });
});
