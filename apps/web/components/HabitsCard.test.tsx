import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Habit } from '@/lib/types';
import { HABIT_LABELS, HabitsCard, habitSummary, habitTrend } from './HabitsCard';

const habit = (over: Partial<Habit> = {}): Habit => ({
  tag: 'hung_piece',
  games: 56,
  recent: 0.31,
  prior: 0.42,
  practice: '/drill',
  ...over,
});

describe('HabitsCard', () => {
  it('renders nothing when there are no habits', () => {
    const { container } = render(<HabitsCard items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the label, the game count, the trend and a practice link', () => {
    render(<HabitsCard items={[habit()]} />);
    expect(screen.getByText('Your top habits')).toBeInTheDocument();
    expect(screen.getByText('Hung a piece')).toBeInTheDocument();
    expect(screen.getByText('· 56 of your last 100 games')).toBeInTheDocument();
    expect(screen.getByText('Fewer lately')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Practise this' })).toHaveAttribute('href', '/drill');
  });
});

describe('habitTrend', () => {
  it.each([
    [{ recent: 0.31, prior: 0.42 }, 'Fewer lately'],
    [{ recent: 0.4, prior: 0.5 }, 'Fewer lately'],
    [{ recent: 0.57, prior: 0.5 }, 'More lately'],
    [{ recent: 0.5, prior: 0.5 }, 'Same'],
    [{ recent: 0.54, prior: 0.5 }, 'Same'],
  ])('%j reads as %s', (values, text) => {
    expect(habitTrend(values)).toBe(text);
  });
});

describe('habitSummary', () => {
  it('gives the Today trend line with whole percentages', () => {
    expect(habitSummary(habit())).toBe('Hung a piece: 31% of recent games, was 42%');
  });

  it('has a plain label for every habit tag', () => {
    expect(HABIT_LABELS.early_resign).toBe('Resigned too early');
    expect(Object.keys(HABIT_LABELS)).toHaveLength(8);
  });
});
