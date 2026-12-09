import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RatingChart } from './RatingChart';

const RAPID = [
  { t: '2024-01-01', r: 900 },
  { t: '2024-01-02', r: 950 },
  { t: '2024-01-05', r: 920 },
];

describe('RatingChart', () => {
  it('draws a path for several points of the default class', () => {
    const { container } = render(<RatingChart history={{ rapid: RAPID }} />);
    const d = container.querySelector('path')?.getAttribute('d') ?? '';
    expect(d.startsWith('M')).toBe(true);
    expect(screen.getByText('Low 900 · High 950')).toBeInTheDocument();
  });

  it('prints the range as readable dates, not ISO strings', () => {
    render(<RatingChart history={{ rapid: RAPID }} />);
    expect(screen.getByText('1 Jan 2024 to 5 Jan 2024')).toBeInTheDocument();
  });

  it('draws a dot for a single point', () => {
    const { container } = render(<RatingChart history={{ rapid: [RAPID[0]] }} />);
    expect(container.querySelector('path')).toBeNull();
    expect(container.querySelector('circle')).not.toBeNull();
  });

  it('says so when a class has no points', () => {
    render(<RatingChart history={{ rapid: [] }} />);
    expect(screen.getByText('No rapid games rated yet.')).toBeInTheDocument();
  });

  it('says so when there is no history at all', () => {
    render(<RatingChart history={{}} />);
    expect(screen.getByText('No rating history yet.')).toBeInTheDocument();
  });

  it('switches the time class with the buttons', () => {
    render(<RatingChart history={{ rapid: RAPID, blitz: [{ t: '2024-02-01', r: 700 }] }} />);
    const blitz = screen.getByRole('button', { name: 'Blitz' });
    expect(blitz).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(blitz);
    expect(blitz).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Low 700 · High 700')).toBeInTheDocument();
  });
});
