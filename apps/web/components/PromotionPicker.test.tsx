import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PromotionPicker } from './PromotionPicker';

describe('PromotionPicker', () => {
  it('offers only the pieces the position allows, with text labels', () => {
    render(<PromotionPicker pieces={['q', 'n']} onPick={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Promote to Queen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Promote to Knight' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Promote to Rook' })).toBeNull();
    expect(screen.getByText('Knight')).toBeInTheDocument();
  });

  it('calls onPick with the chosen piece letter', () => {
    const onPick = vi.fn();
    render(<PromotionPicker pieces={['q', 'r', 'b', 'n']} onPick={onPick} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Promote to Knight' }));
    expect(onPick).toHaveBeenCalledWith('n');
  });

  it('cancels on the Cancel button and on Escape', () => {
    const onCancel = vi.fn();
    render(<PromotionPicker pieces={['q']} onPick={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(screen.getByRole('group'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
