import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NextStepHero } from './NextStepHero';
import type { LadderResponse, PlanItem } from '@/lib/types';

vi.mock('@/app/(app)/today/SyncNowButton', () => ({ SyncNowButton: () => null }));

const LADDER: LadderResponse = {
  time_class: 'rapid',
  rating: 467,
  target: 500,
  start_rating: 400,
  started_at: '2026-12-01T00:00:00Z',
  rungs: [],
};

function item(kind: PlanItem['kind'], title: string): PlanItem {
  return { kind, title, done: 0, target: 1, href: '/somewhere' };
}

describe('NextStepHero', () => {
  it('labels the puzzles item with a short verb phrase, not its plan title', () => {
    render(<NextStepHero ladder={LADDER} next={item('puzzles', 'From your games: 131 positions waiting')} welcomeBack={false} />);
    expect(screen.getByRole('link', { name: 'Start: Fix your mistakes' })).toBeInTheDocument();
    expect(screen.queryByText(/131 positions/)).toBeNull();
  });

  it('labels the review item and uses a generic label for other kinds', () => {
    const { unmount } = render(
      <NextStepHero ladder={LADDER} next={item('review', 'Review: game vs opp')} welcomeBack={false} />,
    );
    expect(screen.getByRole('link', { name: 'Start: Review your last game' })).toBeInTheDocument();
    unmount();
    render(<NextStepHero ladder={LADDER} next={item('lesson', 'Spotting tactics')} welcomeBack={false} />);
    expect(screen.getByRole('link', { name: 'Start your next step' })).toBeInTheDocument();
  });
});
