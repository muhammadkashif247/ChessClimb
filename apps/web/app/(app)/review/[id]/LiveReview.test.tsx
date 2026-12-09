import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewState } from '@/lib/review/types';
import { analysisWith } from './review-fixture';
import { LiveReview } from './LiveReview';

const hook = vi.hoisted(() => ({ state: null as null | ReviewState }));

vi.mock('@/lib/review/useLiveReview', () => ({
  useLiveReview: () => ({ state: hook.state, retry: () => undefined }),
}));

describe('LiveReview first open', () => {
  it('shows the analysing skeleton with progress, and no summary or counts, until the review is complete', () => {
    const analysis = analysisWith();
    hook.state = { status: 'review', analysis: { ...analysis, evals: analysis.evals.slice(0, 2), complete: false } };
    render(<LiveReview gameId="g1" initialPly={null} />);
    expect(screen.getByText('Analysing this game on your device…')).toBeInTheDocument();
    expect(screen.getByText('2 of 7 positions')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Game analysis progress' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Summary' })).not.toBeInTheDocument();
  });

  it('opens the summary once the review is complete', () => {
    hook.state = { status: 'review', analysis: analysisWith() };
    render(<LiveReview gameId="g1" initialPly={null} />);
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
  });
});
