import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LadderResponse } from '@/lib/types';
import { RungList } from './RungList';

const LADDER: LadderResponse = {
  time_class: 'rapid',
  rating: 483,
  target: 500,
  start_rating: 420,
  started_at: '2026-11-01',
  rungs: [
    { rating: 400, state: 'passed' },
    { rating: 500, state: 'current' },
    { rating: 600, state: 'next' },
  ],
};

describe('RungList', () => {
  it('shows the current target progress the same way as the rating card (rung floor to target)', () => {
    render(<RungList ladder={LADDER} />);
    // (483 - 400) / (500 - 400) = 83%, the same as TargetLine.
    expect(screen.getByRole('progressbar', { name: 'Progress to 500' })).toHaveAttribute('aria-valuenow', '83');
  });
});
