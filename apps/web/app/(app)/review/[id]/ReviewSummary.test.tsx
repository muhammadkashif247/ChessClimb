import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReviewSummary } from './ReviewSummary';
import type { Label } from '@/lib/engine/win';
import type { LiveGame, LiveMove } from '@/lib/review/types';

const game: LiveGame = {
  id: 'g1',
  url: 'https://example.test/g1',
  color: 'white',
  result: 'win',
  end_time: '2020-03-04T10:00:00Z',
  white: { username: 'abcdefghijklmnopqrstuvwxy', rating: 1500 },
  black: { username: 'rival', rating: 1520 },
  moves_uci: [],
  clocks: [],
};

// White's moves with the given labels, in order.
function movesWith(labels: Label[]): LiveMove[] {
  return labels.map((label, i) => ({
    ply: i * 2,
    side: 'white',
    played_san: 'e4',
    best_san: 'e4',
    pv_san: [],
    cp_before: null,
    mate_before: null,
    cp_after: null,
    mate_after: null,
    win_before: 50,
    win_after: 50,
    label,
    accuracy: 90,
  }));
}

describe('ReviewSummary label counts', () => {
  it('renders each label and count as its own nowrap pair with a glyph badge', () => {
    render(
      <ReviewSummary
        game={game}
        moves={movesWith(['best', 'best', 'inaccuracy', 'inaccuracy', 'mistake', 'blunder'])}
        series={[]}
        sans={[]}
        complete={false}
        onStart={() => {}}
        onJump={() => {}}
      />,
    );

    const list = screen.getByRole('list', { name: 'Your move labels' });
    expect(list).toHaveClass('flex', 'flex-wrap', 'gap-x-4', 'gap-y-2');
    expect(list).not.toHaveClass('grid');

    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(6);
    for (const item of items) {
      expect(item).toHaveClass('inline-flex', 'items-center', 'whitespace-nowrap');
    }

    const inaccuracy = items.find((item) => item.textContent?.includes('Inaccuracy'));
    expect(within(inaccuracy!).getByRole('img', { name: 'Inaccuracy' })).toHaveTextContent('?!');
    expect(inaccuracy).toHaveTextContent(/Inaccuracy2$/);
    expect(within(list).getByText('Blunder').closest('li')).toHaveTextContent(/Blunder1$/);
    expect(within(list).getByText('Brilliant').closest('li')).toHaveTextContent(/Brilliant0$/);
  });

  it('counts brilliant moves for the user only', () => {
    const marked = movesWith(['best', 'best']).map((m, i) => ({
      ...m,
      brilliant: i === 0,
    }));
    render(
      <ReviewSummary
        game={game}
        moves={marked}
        series={[]}
        sans={[]}
        complete={false}
        onStart={() => {}}
        onJump={() => {}}
      />,
    );
    expect(
      within(screen.getByRole('list', { name: 'Your move labels' }))
        .getByText('Brilliant')
        .closest('li'),
    ).toHaveTextContent(/Brilliant1$/);
  });

  it('truncates a long username in the accuracy stat label and keeps the full name as its title', () => {
    render(
      <ReviewSummary
        game={game}
        moves={movesWith(['best'])}
        series={[]}
        sans={[]}
        complete={false}
        onStart={() => {}}
        onJump={() => {}}
      />,
    );
    const label = screen.getByText('abcdefghijklmnopqrstuvwxy (you)');
    expect(label).toHaveClass('truncate');
    expect(label).toHaveAttribute('title', 'abcdefghijklmnopqrstuvwxy (you)');
  });
});
