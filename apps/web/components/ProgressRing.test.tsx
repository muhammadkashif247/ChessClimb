import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProgressRing } from './ProgressRing';

describe('ProgressRing', () => {
  it('is an image labelled for screen readers', () => {
    render(<ProgressRing value={3} max={6} label="3 of 6 done" />);
    expect(screen.getByRole('img', { name: '3 of 6 done' })).toBeInTheDocument();
  });

  it('leaves half the ring unfilled at half progress', () => {
    const { container } = render(<ProgressRing value={3} max={6} size={64} label="half" />);
    const fill = container.querySelectorAll('circle')[1];
    const circumference = 2 * Math.PI * ((64 - 6) / 2);
    expect(Number(fill.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference / 2, 5);
  });

  it('clamps overfull values and treats a zero max as empty', () => {
    const { container, rerender } = render(<ProgressRing value={9} max={6} label="full" />);
    const fill = container.querySelectorAll('circle')[1];
    expect(Number(fill.getAttribute('stroke-dashoffset'))).toBeCloseTo(0, 5);
    rerender(<ProgressRing value={1} max={0} label="none" />);
    const empty = container.querySelectorAll('circle')[1];
    expect(Number(empty.getAttribute('stroke-dashoffset'))).toBeCloseTo(2 * Math.PI * 29, 5);
  });
});
