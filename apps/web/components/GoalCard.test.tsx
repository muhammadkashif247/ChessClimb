import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Goal } from '@/lib/types';
import { GoalCard } from './GoalCard';

const base: Goal = {
  id: 'g1',
  kind: 'puzzles_solved',
  title: 'Solve 50 puzzles',
  progress: 12,
  target: 50,
  status: 'active',
};

describe('GoalCard', () => {
  it('shows progress as a share of the target', () => {
    render(<GoalCard goal={base} />);
    expect(screen.getByRole('progressbar', { name: 'Solve 50 puzzles progress' })).toHaveAttribute(
      'aria-valuenow',
      '24',
    );
    expect(screen.getByText('12 of 50')).toBeInTheDocument();
  });

  it('clamps progress above the target to full and never shows more than the target', () => {
    render(<GoalCard goal={{ ...base, progress: 7, target: 5, status: 'done' }} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    expect(screen.getByText('5 of 5')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('never shows more than the target, even when progress is over it', () => {
    render(<GoalCard goal={{ ...base, progress: 99, target: 10, status: 'active' }} />);
    expect(screen.getByText('10 of 10')).toBeInTheDocument();
  });
});
