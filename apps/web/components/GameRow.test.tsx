import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GameRow } from './GameRow';
import type { GameSummary } from '@/lib/types';

const base: GameSummary = {
  id: 'g1',
  url: 'https://example.test/g1',
  end_time: '2020-03-04T10:00:00Z',
  time_class: 'rapid',
  color: 'white',
  result: 'win',
  my_result_code: 'win',
  my_rating: 1500,
  opp_username: 'rival',
  opp_rating: 1520,
  opening: 'Kings Gambit Accepted',
  ply_count: 40,
  analysis_status: 'done',
  tags: [],
  accuracy: 72.4,
  mistakes: 2,
  blunders: 1,
  reviewed: true,
};

const renderRow = (game: Partial<GameSummary>) =>
  render(
    <ul>
      <GameRow game={{ ...base, ...game }} />
    </ul>,
  );

describe('GameRow analysed', () => {
  it('shows the opponent and rounded accuracy', () => {
    renderRow({});
    expect(screen.getByText('vs rival')).toBeInTheDocument();
    expect(screen.getByText('Accuracy 72')).toBeInTheDocument();
    expect(screen.queryByText('Review')).toBeNull();
  });

  it('shows New only when the game is not reviewed yet', () => {
    const { unmount } = renderRow({ reviewed: false });
    expect(screen.getByText('New')).toBeInTheDocument();
    unmount();
    renderRow({ reviewed: true });
    expect(screen.queryByText('New')).toBeNull();
  });

  it('links the whole row to the review page', () => {
    renderRow({});
    expect(screen.getByRole('link')).toHaveAttribute('href', '/review/g1');
  });

  it('leaves the opening and error counts off the row', () => {
    renderRow({});
    expect(screen.queryByText(/King's Gambit/)).toBeNull();
    expect(screen.queryByText(/mistake/)).toBeNull();
  });
});

describe('GameRow not analysed', () => {
  it('shows a Review badge instead of accuracy', () => {
    renderRow({ accuracy: null, mistakes: 0, blunders: 0, reviewed: false });
    expect(screen.getByText('Review')).toBeInTheDocument();
    expect(screen.queryByText(/Accuracy/)).toBeNull();
    expect(screen.queryByText('New')).toBeNull();
  });
});

describe('GameRow date', () => {
  it('shows the year for an earlier year', () => {
    renderRow({});
    expect(screen.getByText(/2020/)).toBeInTheDocument();
  });

  it('omits the year for a game from this year', () => {
    renderRow({ end_time: new Date().toISOString() });
    expect(screen.queryByText(new RegExp(String(new Date().getUTCFullYear())))).toBeNull();
  });
});
