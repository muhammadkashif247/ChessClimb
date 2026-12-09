import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PuzzleOrigin as Origin } from '@/lib/types';
import { PuzzleOrigin } from './PuzzleOrigin';

const origin: Origin = {
  game_id: 'g9',
  opp_username: 'alice',
  end_time: '2026-12-09T12:00:00Z',
  color: 'black',
  move_no: 12,
  played_san: 'Ra2',
  best_san: 'Rd1',
  cp_before: 150,
  cp_after: -210,
  mate_before: null,
  mate_after: null,
  kind: 'win',
  tags: [],
};

describe('PuzzleOrigin before solving', () => {
  it('shows the game header and the win prompt', () => {
    render(<PuzzleOrigin origin={origin} finished={false} />);
    expect(screen.getByText('Your game vs alice · 9 Dec 2026 · move 12')).toBeInTheDocument();
    expect(screen.getByText('You played Ra2 here. Find the stronger move.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows the save prompt for a save puzzle', () => {
    render(<PuzzleOrigin origin={{ ...origin, kind: 'save' }} finished={false} />);
    expect(screen.getByText('You played Ra2 here and it cost you. Find the move that holds.')).toBeInTheDocument();
  });
});

describe('PuzzleOrigin after solving', () => {
  it('reveals the played move, the swing and the best move, with a link to the game', () => {
    render(<PuzzleOrigin origin={origin} finished />);
    expect(screen.getByText('You played Ra2 (+1.5 → −2.1). Best was Rd1.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See it in your game' })).toHaveAttribute('href', '/review/g9?ply=24');
  });
});
