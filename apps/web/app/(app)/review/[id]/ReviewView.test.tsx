import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewView } from './ReviewView';
import { analysisWith } from './review-fixture';

vi.mock('@/components/Board', () => ({ Board: () => null }));
vi.mock('@/components/GameStoryCard', () => ({ GameStoryCard: () => null }));

describe('ReviewView summary and step flow', () => {
  it('opens on the summary with one primary "Start review" button', () => {
    render(<ReviewView analysis={analysisWith()} />);
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start review' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('offers the Assistant button on the summary', () => {
    render(<ReviewView analysis={analysisWith()} />);
    expect(screen.getByRole('button', { name: 'Assistant' })).toBeEnabled();
  });

  it('keeps the review clear of the open Assistant panel (one column, margin on the right)', () => {
    const { container } = render(<ReviewView analysis={analysisWith()} initialPly={2} />);
    const shell = container.firstElementChild as HTMLElement;
    expect(shell).not.toHaveClass('lg:mr-[24rem]');
    expect(shell.querySelector('.lg\\:grid')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(shell).toHaveClass('lg:mr-[24rem]');
    expect(shell.querySelector('.lg\\:grid')).toBeNull();
  });

  it('stacks the summary in one column while the Assistant is open', () => {
    const { container } = render(<ReviewView analysis={analysisWith()} />);
    const shell = container.firstElementChild as HTMLElement;
    expect(shell.querySelector('.lg\\:grid')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(shell.querySelector('.lg\\:grid')).toBeNull();
  });

  it('starts step mode at the first position, and Next steps forward', () => {
    render(<ReviewView analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    expect(screen.getByText('Position 0 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Position 1 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
  });

  it('"Next mistake" jumps to the next mistake or blunder and disappears after the last one', () => {
    render(<ReviewView analysis={analysisWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next mistake' }));
    expect(screen.getByText('Position 3 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next mistake' }));
    expect(screen.getByText('Position 5 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next mistake' })).not.toBeInTheDocument();
  });

  it('offers "Show why" on the user’s mistake and plays the line after it', () => {
    render(<ReviewView analysis={analysisWith()} initialPly={3} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show why' }));
    expect(screen.getByRole('heading', { name: 'Show why' })).toBeInTheDocument();
    expect(screen.getByText('Your opponent moves the pawn to d5.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.getByText('Position 3 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
  });

  it('offers "Show why" only on the user’s own mistakes', () => {
    render(<ReviewView analysis={analysisWith()} initialPly={2} />);
    expect(screen.queryByRole('button', { name: 'Show why' })).not.toBeInTheDocument();
  });

  it('opens straight in step mode at ?ply', () => {
    render(<ReviewView analysis={analysisWith()} initialPly={3} />);
    expect(screen.queryByRole('button', { name: 'Start review' })).not.toBeInTheDocument();
    expect(screen.getByText('Position 3 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
  });

  it('clamps a ?ply past the end of the game', () => {
    render(<ReviewView analysis={analysisWith()} initialPly={99} />);
    expect(screen.getByText('Position 6 of 6. Use the arrow keys on a keyboard.')).toBeInTheDocument();
  });

  it('marks a fast mistake with "played in N s" when the game has clocks', () => {
    // Clocks after each ply: the user's blunder (index 4) took 598 - 596 = 2 s.
    render(<ReviewView analysis={analysisWith([600, 600, 598, 580, 596, 570])} initialPly={5} />);
    expect(screen.getAllByText(/played in 2 s/i).length).toBeGreaterThan(0);
  });

  it('shows no time flag without clocks', () => {
    render(<ReviewView analysis={analysisWith()} initialPly={5} />);
    expect(screen.queryByText(/played in/i)).not.toBeInTheDocument();
  });
});
