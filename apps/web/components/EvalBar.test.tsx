import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EvalBar } from './EvalBar';

describe('EvalBar', () => {
  it("names the evaluation for White and sizes white's share from the win chance", () => {
    render(<EvalBar whiteWin={70} label="+2.4" />);
    const bar = screen.getByRole('img', {
      name: "Evaluation +2.4, from White's side",
    });
    expect(bar.style.getPropertyValue('--share')).toBe('70%');
    expect(bar.textContent).toBe('+2.4');
  });

  it('clamps out-of-range win chances', () => {
    render(<EvalBar whiteWin={140} label="#3" />);
    expect(screen.getByRole('img').style.getPropertyValue('--share')).toBe('100%');
  });

  it("anchors white's fill on the left (strip) when the board is not flipped and on the right when flipped", () => {
    const { container, rerender } = render(<EvalBar whiteWin={60} label="+1.0" />);
    expect(container.querySelector('.bg-eval-white')).toHaveClass('left-0');
    rerender(<EvalBar whiteWin={60} label="+1.0" flipped />);
    expect(container.querySelector('.bg-eval-white')).toHaveClass('right-0');
  });
});
