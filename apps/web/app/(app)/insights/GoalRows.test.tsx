import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Goal } from '@/lib/types';
import { GoalRows } from './GoalRows';

const base: Goal = { id: 'g1', kind: 'puzzles_solved', title: 'Solve 50 puzzles', progress: 12, target: 50, status: 'active' };

describe('GoalRows', () => {
  it('shows progress as a count of the target', () => {
    render(<GoalRows goals={[base]} />);
    expect(screen.getByText('12 of 50')).toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });

  it('never shows more than the target, even when progress is over it', () => {
    render(<GoalRows goals={[{ ...base, progress: 99, target: 10, status: 'done' }]} />);
    expect(screen.getByText('10 of 10')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('says so when there are no goals', () => {
    render(<GoalRows goals={[]} />);
    expect(screen.getByText('No goals yet this week.')).toBeInTheDocument();
  });
});
