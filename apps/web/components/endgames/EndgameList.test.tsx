import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Endgame } from '@/lib/types/endgames';
import { EndgameList } from './EndgameList';

const base: Endgame = {
  id: 'g1-30',
  game_id: 'g1',
  ply: 30,
  fen: '8/8/8/3k4/8/2K5/8/Q7 w - - 0 1',
  color: 'white',
  goal: 'win',
  played_san: 'Qh5',
  best_san: 'Qd4',
  end_time: '2026-11-02T10:00:00Z',
  opp_username: 'rival',
};
const drawItem: Endgame = { ...base, id: 'g2-44', game_id: 'g2', ply: 44, goal: 'draw', played_san: 'Ke4', opp_username: 'other', end_time: '2026-12-01T10:00:00Z' };
const secondInGame: Endgame = { ...base, id: 'g1-50', ply: 50, goal: 'draw', played_san: 'Kd4' };

describe('EndgameList', () => {
  beforeEach(() => window.localStorage.clear());

  it('groups by game under an opponent and date header, newest game first', () => {
    render(<EndgameList items={[base, drawItem, secondInGame]} />);
    const headers = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headers).toEqual(['vs other · 1 Dec 2026', 'vs rival · 2 Nov 2026']);
  });

  it('shows each row with its move number, goal and the move played', () => {
    render(<EndgameList items={[base, drawItem]} />);
    const first = screen.getByRole('link', { name: /Win this/ });
    expect(first).toHaveAttribute('href', '/endgames/g1-30');
    expect(within(first).getByText('Move 16: Win this')).toBeInTheDocument();
    expect(within(first).getByText('You played Qh5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hold the draw/ })).toHaveAttribute('href', '/endgames/g2-44');
  });

  it('shows the empty state when there are no items', () => {
    render(<EndgameList items={[]} />);
    expect(screen.getByText('No endgame mistakes in your last 100 games. Nice.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('marks only the endgames passed on this device with a check', async () => {
    window.localStorage.setItem('cc:endgames:done', JSON.stringify(['g2-44']));
    render(<EndgameList items={[base, drawItem]} />);
    expect(await screen.findByText('Done')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Hold the draw/ })).getByText('Done')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Win this/ })).queryByText('Done')).not.toBeInTheDocument();
  });
});
