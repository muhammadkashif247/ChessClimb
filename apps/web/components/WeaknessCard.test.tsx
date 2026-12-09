import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Weakness } from '@/lib/types';
import type { Progress } from '@/lib/types/progress';
import { WeaknessCard } from './WeaknessCard';

const ITEM: Weakness['top'][number] = { key: 'piece_safety', score: 3, evidence: 'hung pieces in 3 games' };

function progressWith(previous: number | null, recent: number): Progress {
  return {
    analysed_games: 12,
    trends: { window: 10, metrics: [{ key: 'hung_pieces_per_game', recent, previous, better: 'lower' }] },
    streak: { weeks: 0, days_this_week: 0, target_days: 3, active_today: false },
    xp: { total: 0, level: 1, level_xp: 0, next_level_xp: 200 },
    since_start: { puzzles_solved: 0, lessons_done: 0, scenarios_passed: 0, games_analysed: 12 },
    mistakes_due: 0,
    last_active_at: null,
  };
}

describe('WeaknessCard', () => {
  it('shows the was → now line with the row formatter and an improving pill', () => {
    render(<WeaknessCard item={ITEM} progress={progressWith(2, 1)} />);
    expect(screen.getByText('was 2.0 → now 1.0')).toBeInTheDocument();
    expect(screen.getByText('Improving')).toBeInTheDocument();
  });

  it('shows a worse pill when a lower-is-better metric rises', () => {
    render(<WeaknessCard item={ITEM} progress={progressWith(1, 2)} />);
    expect(screen.getByText('Worse')).toBeInTheDocument();
  });

  it('shows holding without a was line when there is no previous value', () => {
    render(<WeaknessCard item={ITEM} progress={progressWith(null, 1.5)} />);
    expect(screen.getByText('Holding')).toBeInTheDocument();
    expect(screen.queryByText(/was /)).toBeNull();
  });

  it('shows the evidence once, without a repeated list of numbers', () => {
    const { container } = render(<WeaknessCard item={ITEM} progress={progressWith(2, 1)} />);
    expect(container.querySelector('dl')).toBeNull();
    expect(screen.getByText('Hung pieces in 3 games')).toBeInTheDocument();
  });

  it('shows no trend without progress', () => {
    render(<WeaknessCard item={ITEM} />);
    expect(screen.queryByText(/Improving|Holding|Worse/)).toBeNull();
  });
});
