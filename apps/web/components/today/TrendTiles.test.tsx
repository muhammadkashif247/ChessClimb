import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendTiles } from './TrendTiles';

describe('TrendTiles', () => {
  it('shows each tile with its direction word and the window caption', () => {
    render(
      <TrendTiles
        analysed={20}
        trends={{
          window: 10,
          metrics: [
            {
              key: 'blunders_per_game',
              recent: 1.2,
              previous: 2,
              better: 'lower',
            },
            {
              key: 'hung_pieces_per_game',
              recent: 3,
              previous: 2,
              better: 'lower',
            },
            {
              key: 'avg_seconds_per_move',
              recent: 20,
              previous: 20.5,
              better: 'higher',
            },
          ],
        }}
      />,
    );
    expect(screen.getByText('Big mistakes per game')).toBeInTheDocument();
    expect(screen.getByText('1.2')).toBeInTheDocument();
    expect(screen.getByText('better')).toBeInTheDocument();
    expect(screen.getByText('worse')).toBeInTheDocument();
    expect(screen.getByText('same')).toBeInTheDocument();
    expect(screen.getByText('vs previous 10 games')).toBeInTheDocument();
  });

  it('asks for more games when there are no trends yet', () => {
    render(<TrendTiles trends={null} analysed={4} />);
    expect(screen.getByText('Analyse 2 more games to see your trends')).toBeInTheDocument();
  });
});
